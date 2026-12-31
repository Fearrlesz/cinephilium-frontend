import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Seo from '../../components/Seo/Seo';
import { absoluteUrl, truncateDescription } from '../../utils/seo';
import { getAvatarUrl } from '../../utils/posterUrl';
import { fetchPublicYearReview } from '../../api/yearReviews';
import { queryKeys } from '../../api/queryKeys';
import YearReviewReport from './YearReviewReport';
import {
  displayWord,
  formatReviewDate,
  resolveOgImage,
  resolveShareUrl
} from './yearReviewUtils';
import './YearReviewPage.css';

function apiError(error, fallback) {
  const data = error?.response?.data;
  if (typeof data?.error === 'string' && data.error) return data.error;
  if (typeof data?.error?.message === 'string' && data.error.message) return data.error.message;
  return fallback;
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  throw new Error('Clipboard unavailable');
}

function YearReviewPublicPage() {
  const { id } = useParams();
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  const reviewQuery = useQuery({
    queryKey: queryKeys.yearReviewPublic(id),
    queryFn: () => fetchPublicYearReview(id),
    enabled: Boolean(id),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: (failureCount, error) => (
      error?.response?.status !== 404 && failureCount < 1
    )
  });

  const data = reviewQuery.data;
  const shareUrl = resolveShareUrl(data?.share);
  const ogImage = resolveOgImage(data?.share);

  if (reviewQuery.isLoading) {
    return (
      <div className="yr-page">
        <Seo title="Итоги года" noindex canonical={`/year-review/${id || ''}`} />
        <div className="loading">Открываем итоги года...</div>
      </div>
    );
  }

  if (reviewQuery.isError || !data) {
    const notFound = reviewQuery.error?.response?.status === 404;
    return (
      <div className="yr-page">
        <Seo title="Итоги года не найдены" noindex canonical={`/year-review/${id || ''}`} />
        <div className="yr-state">
          <p className="yr-kicker">Итоги года</p>
          <h1 className="yr-title">{notFound ? 'Итоги не найдены' : 'Не удалось открыть итоги'}</h1>
          <p className="yr-state-text" role="alert">
            {notFound
              ? 'Возможно, итоги ещё не опубликованы, профиль скрыт или ссылка устарела.'
              : apiError(reviewQuery.error, 'Попробуйте обновить страницу чуть позже.')}
          </p>
          <div className="yr-state-actions">
            {!notFound && (
              <button type="button" className="yr-btn yr-btn--primary" onClick={() => reviewQuery.refetch()}>
                Повторить
              </button>
            )}
            <Link className="yr-btn" to="/">На главную</Link>
          </div>
        </div>
      </div>
    );
  }

  const author = data.author || {};
  const nickname = author.nickname || 'Участник';
  const year = data.year;
  const word = displayWord(data.word);
  const filmTitle = data.snapshot?.filmOfYear?.title;
  const descriptionSource = (data.noteVisible && data.noteQuote)
    || `Слово года — ${word}${filmTitle ? `. Фильм года — ${filmTitle}` : ''}.`;
  const description = truncateDescription(
    `${nickname}: итоги ${year} года в кино. ${descriptionSource}`,
    160
  );
  const title = `${nickname}: итоги ${year} года в кино`;
  const avatarUrl = author.avatar ? getAvatarUrl(author.avatar) : '';
  const initial = nickname.charAt(0).toUpperCase();

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await copyText(shareUrl);
      setCopied(true);
      setCopyError('');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError('Не получилось скопировать — выделите ссылку вручную.');
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share || !shareUrl) return;
    try {
      await navigator.share({ title, text: descriptionSource, url: shareUrl });
    } catch {
      /* пользователь закрыл системное окно */
    }
  };

  const handleShare = async () => {
    if (!shareUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await handleNativeShare();
      return;
    }
    await handleCopy();
  };

  return (
    <div className="yr-page">
      <Seo
        title={title}
        description={description}
        image={ogImage}
        type="article"
        canonical={`/year-review/${data.id}`}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: title,
          description,
          datePublished: data.publishedAt || undefined,
          url: absoluteUrl(`/year-review/${data.id}`),
          ...(ogImage ? { image: ogImage } : {}),
          author: {
            '@type': 'Person',
            name: nickname,
            ...(author.id ? { url: absoluteUrl(`/user/${author.id}`) } : {})
          }
        }}
      />

      <header className="yr-hero yr-hero--public">
        <Link className="yr-back" to="/">← На главную</Link>
        <div className="yr-public-author">
          <span className="yr-author-avatar" aria-hidden="true">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" onError={event => { event.currentTarget.style.display = 'none'; }} />
            ) : null}
            <span>{initial}</span>
          </span>
          <div>
            <p className="yr-kicker">Итоги года · {year}</p>
            <h1 className="yr-title">{nickname}: год в кино</h1>
          </div>
        </div>

        <div className="yr-word-hero">
          <span className="yr-word-label">Слово года</span>
          <span className="yr-word-value">{word}</span>
        </div>

        <p className="yr-hero-note">
          Опубликовано {formatReviewDate(data.publishedAt)} · Автор —{' '}
          <Link className="yr-inline-link" to={`/user/${author.id}`}>{nickname}</Link>.
        </p>

        {shareUrl && (
          <div className="yr-public-share">
            <button type="button" className="yr-btn yr-btn--share" onClick={handleShare}>
              {copied ? 'Ссылка скопирована' : 'Поделиться'}
            </button>
            <input
              className="yr-input yr-input--url"
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Ссылка на итоги года"
              onFocus={event => event.target.select()}
            />
            <button type="button" className="yr-btn yr-btn--primary" onClick={handleCopy}>
              {copied ? 'Скопировано' : 'Скопировать ссылку'}
            </button>
            {ogImage && (
              <a
                className="yr-btn yr-btn--link"
                href={ogImage}
                target="_blank"
                rel="noopener noreferrer"
              >
                Открыть обложку
              </a>
            )}
          </div>
        )}
        {copyError && <p className="yr-share-error">{copyError}</p>}
      </header>

      <YearReviewReport
        snapshot={data.snapshot}
        word={data.word}
        note={data.note}
        noteQuote={data.noteQuote}
        noteVisible={Boolean(data.noteVisible)}
        closing={data.closing}
      />
    </div>
  );
}

export default YearReviewPublicPage;
