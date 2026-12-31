import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Seo from '../../components/Seo/Seo';
import useCurrentUser from '../../hooks/useCurrentUser';
import {
  fetchYearReview,
  publishYearReview,
  updateYearReview
} from '../../api/yearReviews';
import { queryKeys } from '../../api/queryKeys';
import YearReviewControls from './YearReviewControls';
import YearReviewReport from './YearReviewReport';
import {
  buildTextPatch,
  currentYear,
  DEFAULT_WORD,
  displayWord,
  formatCount,
  isIntegerYear,
  pluralRu,
  resolveShareUrl
} from './yearReviewUtils';
import './YearReviewPage.css';

function apiError(error, fallback) {
  const data = error?.response?.data;
  if (typeof data?.error === 'string' && data.error) return data.error;
  if (typeof data?.error?.message === 'string' && data.error.message) return data.error.message;
  if (typeof data?.message === 'string' && data.message) return data.message;
  return fallback;
}

function parseYear(rawYear) {
  if (rawYear === undefined || rawYear === null || rawYear === '') return currentYear();
  return Number(rawYear);
}

function YearReviewPage() {
  const { year: rawYear } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isLoading: userLoading } = useCurrentUser();

  const year = parseYear(rawYear);
  const validYear = isIntegerYear(year);

  useEffect(() => {
    if (!userLoading && !user) navigate('/login', { replace: true });
  }, [userLoading, user, navigate]);

  const reviewQuery = useQuery({
    queryKey: queryKeys.yearReview(validYear ? year : 'invalid'),
    queryFn: () => fetchYearReview(year),
    enabled: Boolean(user) && validYear,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: (failureCount, error) => (
      error?.response?.status !== 404 && failureCount < 1
    )
  });

  const data = reviewQuery.data;
  const savedText = useMemo(() => (
    data?.eligible
      ? {
          word: data.word ?? DEFAULT_WORD,
          note: data.note ?? '',
          noteQuote: data.noteQuote ?? ''
        }
      : null
  ), [data]);

  const [draft, setDraft] = useState({ word: DEFAULT_WORD, note: '', noteQuote: '' });
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [actionError, setActionError] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [shareFeedback, setShareFeedback] = useState('');
  const drawerRef = useRef(null);

  useEffect(() => {
    if (!savedText) return;
    setDraft(savedText);
  }, [savedText]);

  const dirty = useMemo(() => {
    if (!savedText) return false;
    return Object.keys(buildTextPatch(savedText, draft)).length > 0;
  }, [savedText, draft]);

  const handleDraftChange = next => {
    setDraft(next);
    setFeedback('');
    setActionError('');
  };

  const applyUpdated = updated => {
    queryClient.setQueryData(queryKeys.yearReview(year), updated);
  };

  const handleSave = async () => {
    if (!dirty || saving || !savedText) return;
    const patch = buildTextPatch(savedText, draft);
    if (Object.keys(patch).length === 0) return;
    setSaving(true);
    setActionError('');
    setFeedback('');
    try {
      const updated = await updateYearReview(year, patch);
      applyUpdated(updated);
      setFeedback(
        updated.noteStatus === 'pending' && (patch.note !== undefined || patch.noteQuote !== undefined)
          ? 'Текст сохранён и отправлен на проверку.'
          : 'Текст сохранён.'
      );
    } catch (error) {
      setActionError(apiError(error, 'Не удалось сохранить текст'));
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (publishing || saving || !savedText) return false;
    setPublishing(true);
    setActionError('');
    setFeedback('');
    try {
      if (dirty) {
        const patch = buildTextPatch(savedText, draft);
        if (Object.keys(patch).length > 0) {
          const updatedText = await updateYearReview(year, patch);
          applyUpdated(updatedText);
        }
      }
      const updated = await publishYearReview(year);
      applyUpdated(updated);
      setFeedback('Итоги опубликованы — снимок зафиксирован.');
      return true;
    } catch (error) {
      setActionError(apiError(error, 'Не удалось опубликовать итоги'));
      return false;
    } finally {
      setPublishing(false);
    }
  };

  const handleShare = async () => {
    const shareUrl = resolveShareUrl(data?.share);
    if (!shareUrl) return;
    const payload = {
      title: `Мои итоги ${year} года в кино`,
      text: `Мой год в кино — ${displayWord(data?.word)}`,
      url: shareUrl
    };
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share(payload);
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setShareFeedback('Ссылка скопирована');
        window.setTimeout(() => setShareFeedback(''), 2500);
        return;
      }
      throw new Error('Clipboard unavailable');
    } catch (error) {
      if (error?.name === 'AbortError') return;
      setShareFeedback('Не удалось скопировать — ссылка в редакторе');
    }
  };

  const handleOpenPublish = () => {
    setEditorOpen(true);
    window.requestAnimationFrame(() => {
      const reduce = Boolean(
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
      drawerRef.current?.scrollIntoView({
        behavior: reduce ? 'auto' : 'smooth',
        block: 'start'
      });
    });
  };

  if (!validYear) {
    return (
      <div className="yr-page">
        <Seo title="Итоги года" noindex canonical="/profile" />
        <div className="yr-state">
          <p className="yr-kicker">Итоги года</p>
          <h1 className="yr-title">Такого года нет</h1>
          <p className="yr-state-text">Проверьте адрес — год должен быть от 1900 до 2200.</p>
          <Link className="yr-btn yr-btn--primary" to="/profile">В профиль</Link>
        </div>
      </div>
    );
  }

  if (userLoading || !user) {
    return <div className="yr-page"><div className="loading">Загрузка...</div></div>;
  }

  if (reviewQuery.isLoading) {
    return (
      <div className="yr-page">
        <Seo title={`Итоги ${year} года`} noindex canonical={`/me/year/${year}`} />
        <div className="loading">Считаем итоги года...</div>
      </div>
    );
  }

  if (reviewQuery.isError) {
    const notFound = reviewQuery.error?.response?.status === 404;
    return (
      <div className="yr-page">
        <Seo title={`Итоги ${year} года`} noindex canonical={`/me/year/${year}`} />
        <div className="yr-state">
          <p className="yr-kicker">Итоги года · {year}</p>
          <h1 className="yr-title">Не удалось открыть итоги</h1>
          <p className="yr-state-text" role="alert">
            {notFound
              ? 'Итоги за этот год не найдены.'
              : apiError(reviewQuery.error, 'Попробуйте обновить страницу чуть позже.')}
          </p>
          <div className="yr-state-actions">
            {!notFound && (
              <button type="button" className="yr-btn yr-btn--primary" onClick={() => reviewQuery.refetch()}>
                Повторить
              </button>
            )}
            <Link className="yr-btn" to="/profile">В профиль</Link>
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return <div className="yr-page"><div className="loading">Загрузка...</div></div>;
  }

  if (!data.eligible) {
    const threshold = Number(data.required ?? data.threshold ?? 10);
    const count = Number(data.fullRatingsCount) || 0;
    const left = Math.max(threshold - count, 0);
    const percent = Math.min(100, Math.round((count / Math.max(threshold, 1)) * 100));
    return (
      <div className="yr-page">
        <Seo
          title={`Итоги ${year} года`}
          description={`Личные итоги ${year} года в кино на Cinephilium.`}
          canonical={`/me/year/${year}`}
          noindex
        />
        <header className="yr-hero">
          <Link className="yr-back" to="/profile">← В профиль</Link>
          <p className="yr-kicker">Итоги года · {year}</p>
          <h1 className="yr-title">Мой год в кино</h1>
          <p className="yr-hero-lead">
            Итоги собираются только по полным оценкам — вайб-оценки не считаются.
          </p>
        </header>

        <section className="yr-ineligible" aria-labelledby="yr-ineligible-title">
          <p className="yr-kicker">Порог итогов</p>
          <h2 className="yr-section-title" id="yr-ineligible-title">
            Пока рано подводить итоги
          </h2>
          <p className="yr-ineligible-text">
            Нужно {threshold} полных {pluralRu(threshold, 'оценка', 'оценки', 'оценок')} за{' '}
            {year} год. Сейчас — {formatCount(count)}.
          </p>
          <div
            className="yr-progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={threshold}
            aria-valuenow={count}
            aria-label={`Полных оценок: ${count} из ${threshold}`}
          >
            <span style={{ width: `${percent}%` }} />
          </div>
          <p className="yr-ineligible-meta">
            Осталось {formatCount(left)} {pluralRu(left, 'полная оценка', 'полные оценки', 'полных оценок')}.
            Черновик итогов и публикация откроются сразу после порога.
          </p>
          <Link className="yr-btn yr-btn--primary" to="/profile?tab=ratings">
            К моим оценкам
          </Link>
        </section>
      </div>
    );
  }

  const word = displayWord(data.word);

  return (
    <div className="yr-page">
      <Seo
        title={`Итоги ${year} года`}
        description={`Мои итоги ${year} года в кино на Cinephilium: цифры, фильм года, жанр, люди, эпоха и письмо после титров.`}
        canonical={`/me/year/${year}`}
        noindex
      />

      <header className="yr-hero">
        <Link className="yr-back" to="/profile">← В профиль</Link>
        <div className="yr-hero-top">
          <div>
            <p className="yr-kicker">Итоги года · {year}</p>
            <h1 className="yr-title">Мой год в кино</h1>
            <div className="yr-word-hero">
              <span className="yr-word-label">Слово года</span>
              <span className="yr-word-value">{word}</span>
            </div>
          </div>
          <p className="yr-hero-note">
            {data.published
              ? 'Публичная страница открыта. Снимок заморожен, тексты можно править.'
              : 'Личный черновик. Пока вы не опубликуете итоги, их никто не увидит.'}
          </p>
        </div>
        <div className="yr-hero-actions">
          {data.published && resolveShareUrl(data.share) ? (
            <>
              <button
                type="button"
                className="yr-btn yr-btn--share"
                onClick={handleShare}
              >
                Поделиться
              </button>
              <Link
                className="yr-btn yr-btn--link"
                to={`/year-review/${data.id}`}
              >
                Открыть публичную страницу
              </Link>
              {shareFeedback && (
                <span className="yr-share-feedback" role="status">{shareFeedback}</span>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                className="yr-btn yr-btn--share"
                onClick={handleOpenPublish}
              >
                Опубликовать и поделиться
              </button>
              {shareFeedback && (
                <span className="yr-share-feedback" role="status">{shareFeedback}</span>
              )}
            </>
          )}
        </div>
      </header>

      {actionError && (
        <div className="yr-error" role="alert">{actionError}</div>
      )}
      {feedback && (
        <div className="yr-feedback" role="status">{feedback}</div>
      )}

      <details
        className="yr-drawer"
        ref={drawerRef}
        open={editorOpen}
        onToggle={event => setEditorOpen(event.currentTarget.open)}
      >
        <summary className="yr-drawer-summary">
          <span className="yr-drawer-summary-title">Редактор итогов</span>
          <span className="yr-drawer-summary-meta">
            {data.published ? 'Опубликовано' : 'Черновик'} · слово, письмо, цитата и шаринг
          </span>
        </summary>
        <YearReviewControls
          data={data}
          draft={draft}
          dirty={dirty}
          saving={saving}
          publishing={publishing}
          onDraftChange={handleDraftChange}
          onSave={handleSave}
          onPublish={handlePublish}
        />
      </details>

      <YearReviewReport
        snapshot={data.snapshot}
        word={data.word}
        note={data.note}
        noteQuote={data.noteQuote}
        noteVisible
        closing={data.closing}
      />
    </div>
  );
}

export default YearReviewPage;
