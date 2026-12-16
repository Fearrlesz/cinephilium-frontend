import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../../../api/client';
import { queryKeys } from '../../../../api/queryKeys';
import { getErrorMessage } from '../../../../utils/apiError';
import { itemFilmId, listId, listMatchesQuery, pluralFilms } from '../../../../utils/lists';
import useModal from '../../../../hooks/useModal';
import { useNotification } from '../../../../context/NotificationContext';
import './AddToListModal.css';

const PICKER_LIMIT = 50;

async function fetchLists(params) {
  const { data } = await api.get('/lists', { params: { ...params, limit: PICKER_LIMIT } });
  return Array.isArray(data?.lists) ? data.lists : [];
}

/**
 * «Добавить в список» со страницы фильма.
 *
 * DECISION (UI): добавление живёт в модалке рядом с «Хочу посмотреть», а не на
 * отдельной странице списка. Раньше, чтобы положить фильм в подборку, нужно
 * было уйти в /lists, найти свой список и искать фильм через FilmPicker —
 * со страницы фильма этот путь вообще не был виден.
 *
 * Членство определяется пересечением двух запросов: «мои списки» (ownerId) и
 * «списки с этим фильмом» (filmId). Отдельный GET /lists/:id на каждый список
 * не нужен; детальный запрос уходит только при удалении, потому что DELETE
 * принимает id записи, а не фильма (как и в watchlist).
 */
function AddToListModal({ film, currentUser, onClose }) {
  const queryClient = useQueryClient();
  const { showNotification } = useNotification();
  const modalRef = useModal(onClose);

  const userId = String(currentUser?._id || currentUser?.id || '');
  const filmId = String(film?._id || film?.id || '');

  const [query, setQuery] = useState('');
  const [overrides, setOverrides] = useState({});
  const [pendingId, setPendingId] = useState('');
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [creatingBusy, setCreatingBusy] = useState(false);

  const myListsQuery = useQuery({
    queryKey: queryKeys.lists({ ownerId: userId, scope: 'picker' }),
    queryFn: () => fetchLists({ ownerId: userId }),
    enabled: Boolean(userId),
    staleTime: 30_000
  });

  const membershipQuery = useQuery({
    queryKey: queryKeys.lists({ filmId, scope: 'membership' }),
    queryFn: () => fetchLists({ filmId }),
    enabled: Boolean(filmId),
    staleTime: 30_000
  });

  const myLists = myListsQuery.data || [];

  const myIds = useMemo(
    () => new Set(myLists.map(listId)),
    [myLists]
  );

  const serverMembership = useMemo(
    () => new Set(
      (membershipQuery.data || [])
        .map(listId)
        .filter(id => myIds.has(id))
    ),
    [membershipQuery.data, myIds]
  );

  const isMember = list => {
    const id = listId(list);
    if (Object.prototype.hasOwnProperty.call(overrides, id)) return overrides[id];
    return serverMembership.has(id);
  };

  const effectiveCount = list => {
    const id = listId(list);
    const base = Number(list.itemsCount) || 0;
    const member = isMember(list);
    if (member && !serverMembership.has(id)) return base + 1;
    if (!member && serverMembership.has(id)) return Math.max(0, base - 1);
    return base;
  };

  const visibleLists = useMemo(
    () => myLists.filter(list => listMatchesQuery(list, query)),
    [myLists, query]
  );

  const refreshLists = async listIdValue => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['lists'] }),
      queryClient.invalidateQueries({ queryKey: ['listsOfficial'] }),
      queryClient.invalidateQueries({ queryKey: ['filmLists'] }),
      listIdValue
        ? queryClient.invalidateQueries({ queryKey: queryKeys.list(listIdValue) })
        : Promise.resolve()
    ]);
  };

  const toggle = async list => {
    const id = listId(list);
    if (!id || pendingId) return;

    const member = isMember(list);
    setPendingId(id);
    setError('');

    try {
      if (member) {
        const { data } = await api.get(`/lists/${id}`);
        const item = (data?.list?.items || []).find(entry => itemFilmId(entry) === filmId);
        if (!item?._id) throw new Error('Фильм не найден в этом списке');
        await api.delete(`/lists/${id}/items/${item._id}`);
        setOverrides(prev => ({ ...prev, [id]: false }));
        showNotification({
          title: 'Убрано из списка',
          message: list.title || '',
          type: 'success'
        });
      } else {
        await api.post(`/lists/${id}/items`, { filmId });
        setOverrides(prev => ({ ...prev, [id]: true }));
        showNotification({
          title: 'Добавлено в список',
          message: list.title || '',
          type: 'success'
        });
      }
      await refreshLists(id);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Не удалось изменить список'));
    } finally {
      setPendingId('');
    }
  };

  const createAndAdd = async event => {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || creatingBusy) return;

    setCreatingBusy(true);
    setError('');
    try {
      const { data } = await api.post('/lists', {
        title: cleanTitle,
        description: description.trim(),
        isPublic
      });
      const created = data?.list;
      const createdId = listId(created);
      if (!createdId) throw new Error('Сервер не вернул созданный список');

      await api.post(`/lists/${createdId}/items`, { filmId });
      setOverrides(prev => ({ ...prev, [createdId]: true }));
      setTitle('');
      setDescription('');
      setIsPublic(true);
      setCreating(false);
      await refreshLists(createdId);
      showNotification({
        title: 'Список создан',
        message: `«${cleanTitle}» — фильм уже внутри`,
        type: 'success'
      });
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Не удалось создать список'));
    } finally {
      setCreatingBusy(false);
    }
  };

  const isLoading = myListsQuery.isPending || membershipQuery.isPending;
  const isError = myListsQuery.isError || membershipQuery.isError;
  const showForm = creating || (!isLoading && !isError && myLists.length === 0);

  return (
    <div
      className="modal-overlay add-to-list-overlay"
      onClick={event => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        className="add-to-list-modal"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="addToListTitle"
      >
        <button type="button" className="modal-close" onClick={onClose} aria-label="Закрыть">
          ×
        </button>

        <header className="add-to-list-head">
          <p className="add-to-list-kicker">Подборки</p>
          <h2 className="add-to-list-title" id="addToListTitle">Добавить в список</h2>
          <p className="add-to-list-sub">
            {film?.title || 'Фильм'}
            {film?.year ? `, ${film.year}` : ''}
          </p>
        </header>

        {error && <p className="add-to-list-error" role="alert">{error}</p>}

        {isLoading && <p className="add-to-list-note">Загружаем списки…</p>}

        {isError && (
          <div className="add-to-list-note">
            <p>Не удалось загрузить ваши списки.</p>
            <button
              type="button"
              className="add-to-list-link"
              onClick={() => {
                myListsQuery.refetch();
                membershipQuery.refetch();
              }}
            >
              Повторить
            </button>
          </div>
        )}

        {!isLoading && !isError && myLists.length === 0 && (
          <p className="add-to-list-note">
            У вас пока нет списков. Создайте первый — фильм добавится сразу.
          </p>
        )}

        {!isLoading && !isError && myLists.length > 3 && (
          <div className="add-to-list-search">
            <input
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Найти свой список"
              aria-label="Поиск по моим спискам"
            />
          </div>
        )}

        {!isLoading && !isError && myLists.length > 0 && (
          <>
            {visibleLists.length === 0 ? (
              <p className="add-to-list-note">
                По запросу «{query.trim()}» ничего не найдено.
              </p>
            ) : (
              <ul className="add-to-list-items">
                {visibleLists.map(list => {
                  const id = listId(list);
                  const member = isMember(list);
                  const count = effectiveCount(list);
                  const busy = pendingId === id;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        className={`add-to-list-item${member ? ' is-on' : ''}`}
                        onClick={() => toggle(list)}
                        disabled={Boolean(pendingId)}
                        aria-pressed={member}
                      >
                        <span className="add-to-list-mark" aria-hidden="true">
                          {busy ? '…' : member ? '✓' : '+'}
                        </span>
                        <span className="add-to-list-item-body">
                          <span className="add-to-list-item-title">{list.title}</span>
                          <span className="add-to-list-item-meta">
                            {count} {pluralFilms(count)}
                            {!list.isPublic && ' · Приватный'}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        {showForm && (
          <form className="add-to-list-form" onSubmit={createAndAdd}>
            <input
              value={title}
              onChange={event => setTitle(event.target.value)}
              placeholder="Название нового списка"
              aria-label="Название нового списка"
              maxLength={120}
              autoFocus={myLists.length === 0}
            />
            <textarea
              value={description}
              onChange={event => setDescription(event.target.value)}
              placeholder="Описание (необязательно)"
              aria-label="Описание нового списка"
              rows={2}
              maxLength={2000}
            />
            <div className="add-to-list-form-row">
              <label className="add-to-list-check">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={event => setIsPublic(event.target.checked)}
                />
                <span>Публичный список</span>
              </label>
              <button type="submit" disabled={!title.trim() || creatingBusy}>
                {creatingBusy ? 'Создаём…' : 'Создать и добавить'}
              </button>
            </div>
          </form>
        )}

        <footer className="add-to-list-foot">
          <Link to="/lists?tab=mine" className="add-to-list-all" onClick={onClose}>
            Мои списки <span aria-hidden="true">→</span>
          </Link>
          {myLists.length > 0 && !creating && (
            <button type="button" className="add-to-list-link" onClick={() => setCreating(true)}>
              + Новый список
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

export default AddToListModal;
