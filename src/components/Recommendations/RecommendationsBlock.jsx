import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchRecommendations,
  fetchGuestRecommendations,
  fetchRecommendationDetail,
  sendRecommendationFeedback,
  undoRecommendationFeedback
} from '../../api/recommendations';
import { queryKeys } from '../../api/queryKeys';
import useCurrentUser from '../../hooks/useCurrentUser';
import PosterImage from '../PosterImage/PosterImage';
import './RecommendationsBlock.css';

const CONFIDENCE_WORDS = {
  low: 'Кадрик сомневается',
  medium: 'Кадрик почти уверен',
  high: 'Кадрик уверен'
};

const SHARED_WORDS = {
  director: 'режиссёр',
  writer: 'сценарист',
  composer: 'композитор',
  actor: 'актёр',
  genre: 'жанр'
};

const number = (value, digits = 1) => (Number.isFinite(value) ? value.toFixed(digits) : '—');
const percent = (value) => (Number.isFinite(value) ? `${Math.round(value * 100)}%` : '—');

function Figures({ item }) {
  return (
    <div className="rec-figures">
      <div className="rec-figure">
        <span className="rec-figure-label">вайб</span>
        <span className="rec-figure-value">{number(item.predictedVibe)}</span>
      </div>
      <div className="rec-figure">
        <span className="rec-figure-label">тех</span>
        <span className={`rec-figure-value${Number.isFinite(item.predictedTech) ? '' : ' is-empty'}`}>
          {number(item.predictedTech)}
        </span>
      </div>
      <div className="rec-figure">
        <span className="rec-figure-label">общий</span>
        <span className={`rec-figure-value${Number.isFinite(item.predictedCombined) ? '' : ' is-empty'}`}>
          {number(item.predictedCombined)}
        </span>
      </div>
      <div className="rec-confidence">
        <span className="rec-confidence-word">
          {CONFIDENCE_WORDS[item.confidenceLabel] || 'Кадрик сомневается'}
        </span>
        <span className="rec-confidence-num">{percent(item.confidence)}</span>
        <span className="rec-confidence-bar" aria-hidden="true">
          <span style={{ width: percent(item.confidence) }} />
        </span>
      </div>
    </div>
  );
}

function Detail({ data, loading, error }) {
  if (loading) return <div className="rec-detail rec-detail-muted">Кадрик считает вклады…</div>;
  if (error) return <div className="rec-detail rec-detail-muted">{error}</div>;
  if (!data) return null;

  const contributions = data.contributions || {};
  const anchors = Array.isArray(data.anchors) ? data.anchors : [];
  const boosts = contributions.boosts || [];
  const penalties = contributions.penalties || [];

  return (
    <div className="rec-detail">
      <p className="rec-detail-lead">{data.explanation}</p>

      <dl className="rec-detail-grid">
        <div>
          <dt>ваша средняя</dt>
          <dd>{number(contributions.personalMean)}</dd>
        </div>
        <div>
          <dt>отклонение</dt>
          <dd>{number(contributions.residual, 2)}</dd>
        </div>
        <div>
          <dt>сжатие</dt>
          <dd>{number(contributions.shrinkage, 2)}</dd>
        </div>
        <div>
          <dt>прогноз Кадрика</dt>
          <dd>{number(contributions.predictedFromResidual)}</dd>
        </div>
      </dl>

      {anchors.length > 0 ? (
        <div className="rec-detail-block">
          <span className="rec-detail-title">На чём Кадрик построил прогноз</span>
          <ul className="rec-anchors">
            {anchors.map((anchor) => (
              <li key={anchor.filmId} className="rec-anchor">
                <Link to={`/film/${anchor.filmId}`}>{anchor.title}</Link>
                <span className="rec-anchor-year">{anchor.year || '—'}</span>
                <span className="rec-anchor-vibe">вайб {anchor.vibe}</span>
                <span className="rec-anchor-shared">
                  {(anchor.shared || [])
                    .filter((shared) => shared.kind !== 'genre')
                    .map((shared) => `${SHARED_WORDS[shared.kind] || shared.kind}: ${shared.label}`)
                    .join('; ') || 'общий жанр'}
                </span>
                <span className="rec-anchor-sim">похожесть {number(anchor.similarity, 2)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="rec-detail-muted">
          Кадрик не нашёл похожих оценок: это исследовательская позиция, а не прогноз вкуса.
        </p>
      )}

      {boosts.length > 0 && (
        <p className="rec-detail-line">
          <span className="rec-detail-title">Бусты</span>{' '}
          {boosts.map((boost) => `${boost.label} +${number(boost.value, 2)}`).join('; ')}
        </p>
      )}

      {penalties.length > 0 && (
        <p className="rec-detail-line">
          <span className="rec-detail-title">Штрафы «не моё»</span>{' '}
          {penalties
            .map((penalty) => `${penalty.title || 'скрытый фильм'} −${number(penalty.value, 2)}`)
            .join('; ')}
        </p>
      )}

      {data.weights && (
        <p className="rec-detail-line rec-detail-muted">
          Веса блоков: {Array.isArray(data.weights.values) ? data.weights.values.join(' / ') : '—'} ·
          схема «{data.weights.scheme}» · уверенность весов {percent(data.weights.confidence)}
        </p>
      )}
    </div>
  );
}

/**
 * Карточка гостевой подборки. Ответ гостевого эндпоинта — плоский
 * `{ film, score, reasons }`, поэтому рисуем компактный постер с одной
 * причиной, без прогнозов Кадрика: персональных данных тут нет.
 */
function GuestCard({ item }) {
  const film = item.film || {};
  const reason = Array.isArray(item.reasons) ? item.reasons[0] : '';
  return (
    <li className="rec-guest-item">
      <Link to={`/film/${film._id}`} className="rec-guest-card">
        <span className="rec-guest-poster">
          <PosterImage
            poster={film.posterPath}
            posterColor={film.posterColor}
            alt={film.title}
            size="w185"
            sizes="(max-width: 720px) 40vw, 150px"
          />
        </span>
        <span className="rec-guest-body">
          <span className="rec-guest-title">{film.title}</span>
          <span className="rec-guest-meta">
            {film.year || '—'}
            {Number.isFinite(film.averageCombined) ? ` · ${number(film.averageCombined)}` : ''}
          </span>
          {reason && <span className="rec-guest-reason" title={reason}>{reason}</span>}
        </span>
      </Link>
    </li>
  );
}

/**
 * Скелетоны вместо текста «загружаем…»: блок не прыгает по высоте и не мигает
 * пустотой, пока считается подборка.
 */
function SkeletonList({ count = 4 }) {
  return (
    <ul className="rec-skeleton-list" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <li key={index} className="rec-skeleton-item">
          <span className="rec-skeleton-poster" />
          <span className="rec-skeleton-lines">
            <span className="rec-skeleton-line" />
            <span className="rec-skeleton-line is-short" />
            <span className="rec-skeleton-line" />
          </span>
        </li>
      ))}
    </ul>
  );
}

function RecommendationsBlock() {
  const queryClient = useQueryClient();
  const { isAuthenticated, isLoading: authLoading } = useCurrentUser();
  const [expandedId, setExpandedId] = useState(null);
  const [details, setDetails] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [undo, setUndo] = useState(null);
  const [actionError, setActionError] = useState('');

  // DECISION: рекомендации — персональный, но дорогой серверный расчёт. Держим
  // их в общем кэше 5 минут: возврат на главную не пересчитывает «Кадрика».
  // Кэш чистится authSync при смене пользователя, поэтому чужие рекомендации
  // не показываются.
  const authQuery = useQuery({
    queryKey: queryKeys.recommendations,
    queryFn: () => fetchRecommendations({ limit: 8 }),
    enabled: isAuthenticated,
    staleTime: 5 * 60_000,
    retry: false
  });

  // Гость получает публичную подборку (популярность × разнообразие). Кэш на
  // 10 минут — столько же живёт Cache-Control серверного ответа. Запрос
  // выключён, пока /auth/me не ответил: иначе авторизованный пользователь на
  // мгновение увидит гостевую подборку.
  const guestQuery = useQuery({
    queryKey: queryKeys.recommendationsGuest,
    queryFn: () => fetchGuestRecommendations({ limit: 8 }),
    enabled: !authLoading && !isAuthenticated,
    staleTime: 10 * 60_000,
    retry: false
  });

  const recQuery = authQuery;
  const items = recQuery.data?.items ?? [];
  const guestItems = guestQuery.data?.items ?? [];
  const meta = (isAuthenticated ? recQuery.data : guestQuery.data)?.meta ?? null;
  const isGuest = !isAuthenticated;
  const activeQuery = isAuthenticated ? recQuery : guestQuery;
  const state = activeQuery.isPending
    ? 'loading'
    : activeQuery.isError
      ? 'error'
      : 'ready';
  const error = actionError
    || (activeQuery.isError
      ? activeQuery.error?.response?.data?.error || 'Не удалось загрузить рекомендации'
      : '');

  const toggleExplain = async (filmId) => {
    if (expandedId === filmId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(filmId);
    if (details[filmId]) return;
    setDetails((current) => ({ ...current, [filmId]: { loading: true } }));
    try {
      const data = await fetchRecommendationDetail(filmId);
      setDetails((current) => ({ ...current, [filmId]: { data } }));
    } catch (err) {
      setDetails((current) => ({
        ...current,
        [filmId]: { error: err?.response?.data?.error || 'Не удалось получить объяснение' }
      }));
    }
  };

  const react = async (item, action) => {
    if (busyId) return;
    setBusyId(item.filmId);
    try {
      await sendRecommendationFeedback(item.filmId, action);
      setActionError('');
      // Оптимистично убираем карточку из кэша: сервер уже принял реакцию.
      queryClient.setQueryData(queryKeys.recommendations, (current) => (current ? {
        ...current,
        items: (current.items || []).filter((entry) => entry.filmId !== item.filmId)
      } : current));
      setUndo({ filmId: item.filmId, title: item.title });
      if (expandedId === item.filmId) setExpandedId(null);
    } catch (err) {
      setActionError(err?.response?.data?.error || 'Не удалось сохранить реакцию');
    } finally {
      setBusyId(null);
    }
  };

  const undoLast = async () => {
    if (!undo) return;
    try {
      await undoRecommendationFeedback(undo.filmId);
      setUndo(null);
      await recQuery.refetch();
    } catch (err) {
      setActionError(err?.response?.data?.error || 'Не удалось вернуть фильм');
    }
  };

  const refreshLabel = activeQuery.isFetching ? 'Обновляем…' : 'Обновить подборку';

  return (
    <section className="rec-block" aria-labelledby="rec-title">
      <div className="rec-head">
        <div className="rec-head-text">
          <h2 className="rec-title" id="rec-title">
            {isGuest ? 'Сейчас в кино' : 'Для вас'}
          </h2>
          <span className="rec-sub">
            {isGuest
              ? 'подборка по популярности и разнообразию жанров — без ваших оценок'
              : 'по вашим оценкам, а не по популярности'}
          </span>
          {!isGuest && (
            <span className="rec-head-note">
              ниже — прогноз Кадрика, а не рейтинг фильма на сайте
            </span>
          )}
        </div>
        <button
          type="button"
          className="rec-refresh"
          onClick={() => activeQuery.refetch()}
          disabled={activeQuery.isFetching}
        >
          {refreshLabel}
        </button>
      </div>

      {state === 'loading' && <SkeletonList count={isGuest ? 5 : 3} />}

      {state === 'error' && (
        <div className="rec-placeholder">
          {error} <button type="button" className="rec-link-button" onClick={() => activeQuery.refetch()}>
            Повторить
          </button>
        </div>
      )}

      {state === 'ready' && error && (
        <p className="rec-note rec-note-error">{error}</p>
      )}

      {state === 'ready' && !isGuest && meta?.lowData && (
        <p className="rec-note">
          {meta.lowDataReasons && meta.lowDataReasons.length > 0
            ? meta.lowDataReasons.join('; ')
            : 'Кадрик осторожничает: данных мало, прогнозы сильно сжаты к вашей средней.'}
        </p>
      )}

      {state === 'ready' && isGuest && guestItems.length === 0 && (
        <div className="rec-placeholder">
          Подборка готовится: как только у фильмов появятся оценки сообщества, они окажутся здесь.
        </div>
      )}

      {state === 'ready' && !isGuest && items.length === 0 && (
        <div className="rec-placeholder">
          {meta?.profile?.ratings > 0
            ? 'Кадрик развёл руками: всё подходящее вы уже оценили или скрыли.'
            : 'Оцените несколько фильмов — Кадрик начнёт подбирать после первых оценок.'}
        </div>
      )}

      {state === 'ready' && isGuest && guestItems.length > 0 && (
        <ul className="rec-guest-grid">
          {guestItems.map((item) => (
            <GuestCard key={item.film?._id} item={item} />
          ))}
        </ul>
      )}

      {state === 'ready' && !isGuest && items.length > 0 && (
        <ul className="rec-list">
          {items.map((item) => {
            const expanded = expandedId === item.filmId;
            const detail = details[item.filmId];
            return (
              <li key={item.filmId} className="rec-item">
                <Link to={`/film/${item.filmId}`} className="rec-poster">
                  <PosterImage
                    poster={item.posterPath}
                    posterColor={item.posterColor}
                    alt={item.title}
                    size="w185"
                    sizes="(max-width: 620px) 25vw, 120px"
                  />
                </Link>

                <div className="rec-main">
                  <div className="rec-item-head">
                    <Link to={`/film/${item.filmId}`} className="rec-item-title">{item.title}</Link>
                    <span className="rec-item-year">{item.year || '—'}</span>
                    {item.kind === 'explore' && <span className="rec-badge">исследование</span>}
                  </div>
                  {(item.genres || []).length > 0 && (
                    <span className="rec-item-genres">{(item.genres || []).slice(0, 4).join(' · ')}</span>
                  )}

                  <p className="rec-item-explain">{item.explanation}</p>

                  <div className="rec-actions">
                    <button
                      type="button"
                      className="rec-action"
                      onClick={() => toggleExplain(item.filmId)}
                      aria-expanded={expanded}
                    >
                      {expanded ? 'Свернуть' : 'Почему'}
                    </button>
                    <button
                      type="button"
                      className="rec-action"
                      disabled={busyId === item.filmId}
                      onClick={() => react(item, 'dismiss')}
                    >
                      Скрыть
                    </button>
                    <button
                      type="button"
                      className="rec-action rec-action-strong"
                      disabled={busyId === item.filmId}
                      onClick={() => react(item, 'not_my_taste')}
                    >
                      Не моё
                    </button>
                  </div>

                  {expanded && (
                    <Detail
                      data={detail?.data}
                      loading={Boolean(detail?.loading)}
                      error={detail?.error}
                    />
                  )}
                </div>

                <Figures item={item} />
              </li>
            );
          })}
        </ul>
      )}

      {undo && (
        <p className="rec-undo">
          «{undo.title}» скрыт до решения.
          <button type="button" className="rec-link-button" onClick={undoLast}>Вернуть</button>
        </p>
      )}
    </section>
  );
}

export default RecommendationsBlock;
