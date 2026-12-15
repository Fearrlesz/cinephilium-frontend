import React, { useCallback, useEffect, useRef, useState } from 'react';
import api from '../../../../api/client';
import WatchAction from '../WatchAction/WatchAction';
import AddToListModal from '../AddToListModal/AddToListModal';
import './FilmActions.css';

const ERROR_TIMEOUT = 4000;

async function findWatchlistItemId(filmId) {
  let page = 1;
  for (;;) {
    const response = await api.get('/watchlist/user', { params: { page, limit: 100 } });
    const items = response.data?.items || [];
    const found = items.find(item => {
      const id = item?.filmId?._id || item?.filmId || item?.film?._id;
      return String(id) === String(filmId);
    });
    if (found) return found._id;

    const pages = Number(response.data?.pagination?.pages) || 1;
    if (page >= pages) return null;
    page += 1;
  }
}

/**
 * F5+F6: два независимых действия на странице фильма.
 *
 * DECISION: F5+F6/1B — в FilmPage нет title-actions, поэтому блок добавлен
 * отдельным компонентом под RatingSection, рядом с панелью оценок.
 * DECISION: F5+F6/2A — «Просмотрено» оставлена видимой, но disabled с
 * title «Скоро»: это F4, функционально не подключаем.
 * DECISION: F5+F6/3A — ошибки inline под действиями, без новой toast-системы.
 * DECISION: F5+F6/4B — неавторизованный клик ведёт на /login; кнопки видны.
 * DECISION: F5+F6/7A — лайк идёт POST/DELETE /films/:id/like по `liked`,
 * а не одним toggle: B7 разделяет намерение на два идемпотентных запроса.
 * DECISION: F5+F6/9A — watchlist удаляется по `_id` записи, а не по filmId:
 * DELETE /watchlist/:id ищет WatchlistItem.findById. Для страницы фильма
 * находим запись через /watchlist/user (страницами, до 100 на страницу).
 *
 * DECISION (кэш): начальное состояние liked/inWatchlist приходит в бандле
 * GET /films/:id/page (bundle.user). Отдельный GET /watchlist/check/:id при
 * монтировании больше не нужен — экран остаётся «один запрос». После действия
 * локальное состояние обновляется оптимистично и зеркалится в кэш бандла
 * через onViewerChange, чтобы переход назад/вперёд не откатывал кнопки.
 */
export default function FilmActions({ film, currentUser, onRequireAuth, viewer, onViewerChange }) {
  const [liked, setLiked] = useState(() => Boolean(viewer?.liked ?? film?.liked));
  const [likesCount, setLikesCount] = useState(Number(film?.likesCount) || 0);
  const [inWatchlist, setInWatchlist] = useState(() => Boolean(viewer?.inWatchlist ?? film?.inWatchlist));
  const [isLiking, setIsLiking] = useState(false);
  const [isWatchlistSaving, setIsWatchlistSaving] = useState(false);
  const [listPickerOpen, setListPickerOpen] = useState(false);
  const [error, setError] = useState('');
  const errorTimer = useRef(null);

  // Синхронизация с серверным состоянием: пришёл другой фильм или бандл
  // обновился фоном — кнопки показывают авторитетные значения.
  useEffect(() => {
    setLiked(Boolean(viewer?.liked ?? film?.liked));
    setLikesCount(Number(film?.likesCount) || 0);
    setInWatchlist(Boolean(viewer?.inWatchlist ?? film?.inWatchlist));
  }, [film?._id, film?.liked, film?.likesCount, film?.inWatchlist, viewer?.liked, viewer?.inWatchlist]);

  useEffect(() => {
    if (!error) return undefined;
    errorTimer.current = setTimeout(() => setError(''), ERROR_TIMEOUT);
    return () => {
      if (errorTimer.current) clearTimeout(errorTimer.current);
    };
  }, [error]);

  const toggleLike = useCallback(async () => {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    if (isLiking) return;

    const previousLiked = liked;
    const previousCount = likesCount;
    const nextLiked = !previousLiked;
    const nextCount = Math.max(0, previousCount + (nextLiked ? 1 : -1));

    setLiked(nextLiked);
    setLikesCount(nextCount);
    setError('');
    setIsLiking(true);
    // Оптимистично: сердечко и счётчик уже изменились, кэш бандла тоже.
    onViewerChange?.({ liked: nextLiked, likesCount: nextCount });

    try {
      const response = nextLiked
        ? await api.post(`/films/${film._id}/like`)
        : await api.delete(`/films/${film._id}/like`);
      const serverLiked = Boolean(response.data?.liked);
      const serverCount = Number(response.data?.likesCount) || 0;
      setLiked(serverLiked);
      setLikesCount(serverCount);
      onViewerChange?.({ liked: serverLiked, likesCount: serverCount });
    } catch (err) {
      setLiked(previousLiked);
      setLikesCount(previousCount);
      onViewerChange?.({ liked: previousLiked, likesCount: previousCount });
      setError(err.response?.data?.error || 'Не удалось изменить сердечко');
    } finally {
      setIsLiking(false);
    }
  }, [currentUser, film?._id, isLiking, liked, likesCount, onRequireAuth, onViewerChange]);

  const toggleWatchlist = useCallback(async () => {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    if (isWatchlistSaving) return;

    const previous = inWatchlist;
    const next = !previous;

    setInWatchlist(next);
    setError('');
    setIsWatchlistSaving(true);
    onViewerChange?.({ inWatchlist: next });

    try {
      if (next) {
        const response = await api.post('/watchlist', { filmId: film._id });
        const serverValue = Boolean(response.data?.inWatchlist);
        setInWatchlist(serverValue);
        onViewerChange?.({ inWatchlist: serverValue });
      } else {
        const itemId = await findWatchlistItemId(film._id);
        if (!itemId) {
          setInWatchlist(false);
          onViewerChange?.({ inWatchlist: false });
        } else {
          const response = await api.delete(`/watchlist/${itemId}`);
          const serverValue = Boolean(response.data?.inWatchlist);
          setInWatchlist(serverValue);
          onViewerChange?.({ inWatchlist: serverValue });
        }
      }
    } catch (err) {
      setInWatchlist(previous);
      onViewerChange?.({ inWatchlist: previous });
      setError(err.response?.data?.error || 'Не удалось изменить список «Хочу посмотреть»');
    } finally {
      setIsWatchlistSaving(false);
    }
  }, [currentUser, film?._id, inWatchlist, isWatchlistSaving, onRequireAuth, onViewerChange]);

  // «В список» открывает модалку со своими подборками. Гостю показываем то
  // же окно входа, что и остальным действиям: уводить со страницы не нужно.
  const openListPicker = () => {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    setListPickerOpen(true);
  };

  const authHint = !currentUser ? 'Войдите, чтобы сохранить фильм' : undefined;

  return (
    <div className="film-actions">
      <div className="film-actions-row">
        <button
          type="button"
          className={`film-action ${liked ? 'is-on' : ''}`}
          onClick={toggleLike}
          disabled={isLiking}
          title={authHint || (liked ? 'Убрать из понравившихся' : 'Нравится')}
          aria-pressed={liked}
        >
          <svg className="film-action-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 20.5 4.7 13.3a4.8 4.8 0 0 1 0-6.8 4.8 4.8 0 0 1 6.8 0l.5.5.5-.5a4.8 4.8 0 0 1 6.8 0 4.8 4.8 0 0 1 0 6.8Z"
              fill={liked ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
          <span>Нравится</span>
          <span className="film-action-count">{likesCount}</span>
        </button>

        <button
          type="button"
          className={`film-action ${inWatchlist ? 'is-on' : ''}`}
          onClick={toggleWatchlist}
          disabled={isWatchlistSaving}
          title={authHint || (inWatchlist ? 'Убрать из списка' : 'Хочу посмотреть')}
          aria-pressed={inWatchlist}
        >
          <svg className="film-action-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M6 4.5h12v16l-6-4.2-6 4.2Z"
              fill={inWatchlist ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
          <span>{inWatchlist ? 'В списке' : 'Хочу посмотреть'}</span>
        </button>

        <WatchAction
          film={film}
          currentUser={currentUser}
          onRequireAuth={onRequireAuth}
          watched={viewer ? Boolean(viewer.watched) : undefined}
          onWatchedChange={next => onViewerChange?.({ watched: next })}
        />

        <button
          type="button"
          className="film-action film-action--lists"
          onClick={openListPicker}
          title={authHint || 'Добавить фильм в свой список'}
        >
          <svg className="film-action-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M4 6.5h10M4 12h10M4 17.5h6M17.5 12.5v6M14.5 15.5h6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <span>В список</span>
        </button>
      </div>

      {error && <p className="film-action-error" role="alert">{error}</p>}

      {listPickerOpen && currentUser && (
        <AddToListModal
          film={film}
          currentUser={currentUser}
          onClose={() => setListPickerOpen(false)}
        />
      )}
    </div>
  );
}
