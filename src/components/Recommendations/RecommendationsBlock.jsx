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
import { Figures, Detail, formatNumber } from './RecommendationParts';
import './RecommendationsBlock.css';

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
            {Number.isFinite(film.averageCombined) ? ` · ${formatNumber(film.averageCombined)}` : ''}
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
              ? 'Кадрик: популярное и разное — без ваших оценок'
              : 'прогноз Кадрика по вашим оценкам'}
          </span>
        </div>
        <div className="rec-head-actions">
          <Link to="/recommendations" className="rec-all-link">
            Все рекомендации
          </Link>
          <button
            type="button"
            className="rec-refresh"
            onClick={() => activeQuery.refetch()}
            disabled={activeQuery.isFetching}
          >
            {refreshLabel}
          </button>
        </div>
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

      {!isGuest && (
        <p className="rec-vibe-note">
          Оценивать можно одним вайбом — без 15 критериев. Кадрик учитывает и такие оценки,
          а полные критерии лишь уточняют прогноз.
        </p>
      )}
    </section>
  );
}

export default RecommendationsBlock;
