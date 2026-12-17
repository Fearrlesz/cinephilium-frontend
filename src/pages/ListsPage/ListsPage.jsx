import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import { getErrorMessage } from '../../utils/apiError';
import { openLoginPrompt } from '../../utils/authPrompt';
import { filterAndSortLists, listId } from '../../utils/lists';
import useCurrentUser from '../../hooks/useCurrentUser';
import { useNotification } from '../../context/NotificationContext';
import Seo from '../../components/Seo/Seo';
import ListCard from '../../components/ListCard/ListCard';
import CustomSelect from '../../components/CustomSelect/CustomSelect';
import AddFilmsModal from './components/AddFilmsModal/AddFilmsModal';
import './ListsPage.css';

const TABS = [
  { key: 'all', label: 'Все списки' },
  { key: 'mine', label: 'Мои списки' },
  { key: 'featured', label: 'Выбор редакции' }
];

const SORT_OPTIONS = [
  { value: 'default', label: 'По умолчанию' },
  { value: 'title', label: 'По названию' },
  { value: 'films-desc', label: 'Больше фильмов' },
  { value: 'films-asc', label: 'Меньше фильмов' },
  { value: 'new', label: 'Сначала новые' }
];

const VISIBILITY_OPTIONS = [
  { value: 'all', label: 'Все' },
  { value: 'public', label: 'Публичные' },
  { value: 'private', label: 'Приватные' }
];

async function fetchLists(tab, userId) {
  const params = { limit: 50 };
  if (tab === 'mine' && userId) params.ownerId = String(userId);

  const { data } = tab === 'featured'
    ? await api.get('/lists/featured', { params })
    : await api.get('/lists', { params });

  return {
    lists: Array.isArray(data?.lists) ? data.lists : [],
    pagination: data?.pagination || null
  };
}

/**
 * Каталог списков. Публичные подборки видят все, свои приватные — владелец.
 *
 * DECISION (UI): «Мои списки» — отдельная вкладка. Раньше свои подборки были
 * перемешаны с чужими в общем списке, и найти их можно было только глазами.
 * Вкладка живёт в URL (?tab=mine), поэтому на неё можно вести ссылки из меню
 * и со страницы фильма.
 */
function ListsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isLoading: userLoading } = useCurrentUser();
  const { showNotification } = useNotification();
  const [searchParams, setSearchParams] = useSearchParams();

  const requestedTab = searchParams.get('tab');
  const tab = TABS.some(item => item.key === requestedTab) ? requestedTab : 'all';

  const [query, setQuery] = useState('');
  const [visibility, setVisibility] = useState('all');
  const [sort, setSort] = useState('default');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [isOfficial, setIsOfficial] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  // Список, в который добавляем фильмы из каталога (только свои, canEdit).
  const [addTarget, setAddTarget] = useState(null);

  const mineLocked = tab === 'mine' && !user && !userLoading;

  const listsQuery = useQuery({
    queryKey: tab === 'featured'
      ? queryKeys.listsFeatured
      : tab === 'mine'
        ? queryKeys.lists({ ownerId: user?._id || 'guest', limit: 50 })
        : queryKeys.lists(),
    queryFn: () => fetchLists(tab, user?._id),
    enabled: tab !== 'mine' || Boolean(user),
    staleTime: 60_000
  });

  const lists = listsQuery.data?.lists || [];
  const visibleLists = useMemo(
    () => filterAndSortLists(lists, { query, visibility, sort }),
    [lists, query, visibility, sort]
  );
  const hasNarrowing = Boolean(query.trim()) || visibility !== 'all';
  const resetNarrowing = () => {
    setQuery('');
    setVisibility('all');
  };

  const selectTab = key => {
    if (key === 'mine' && !user) {
      openLoginPrompt('lists');
      return;
    }
    setQuery('');
    setVisibility('all');
    const next = new URLSearchParams(searchParams);
    if (key === 'all') next.delete('tab');
    else next.set('tab', key);
    setSearchParams(next);
  };

  const openCreate = () => {
    if (!user) {
      openLoginPrompt('lists');
      return;
    }
    setCreating(true);
    setFormError('');
  };

  // Закрытие быстрого добавления: если что-то добавили, обновляем каталог
  // и кэш самого списка, чтобы обложка и счётчик сразу показали изменения.
  const closeAdd = (list, didAdd) => {
    setAddTarget(null);
    if (!didAdd) return;
    const id = listId(list);
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['lists'] }),
      queryClient.invalidateQueries({ queryKey: ['listsFeatured'] }),
      queryClient.invalidateQueries({ queryKey: ['listsOfficial'] }),
      queryClient.invalidateQueries({ queryKey: ['filmLists'] }),
      id ? queryClient.invalidateQueries({ queryKey: queryKeys.list(id) }) : Promise.resolve()
    ]);
  };

  const submit = async event => {
    event.preventDefault();
    if (saving) return;

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Название не должно быть пустым');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const { data } = await api.post('/lists', {
        title: cleanTitle,
        description: description.trim(),
        isPublic,
        ...(user?.isAdmin ? { isOfficial } : {})
      });
      const created = data?.list;
      const createdId = created?._id || created?.id;
      if (!createdId) throw new Error('Сервер не вернул созданный список');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['lists'] }),
        queryClient.invalidateQueries({ queryKey: ['listsOfficial'] })
      ]);
      showNotification({
        title: 'Список создан',
        message: 'Добавьте фильмы на странице списка',
        type: 'success'
      });
      navigate(`/list/${createdId}`);
    } catch (error) {
      const message = getErrorMessage(error, 'Не удалось создать список');
      setFormError(message);
      showNotification({ title: 'Ошибка', message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const renderEmpty = () => {
    if (tab === 'featured') {
      return (
        <div className="lists-status lists-status--empty">
          <p>Выбор редакции пока пуст.</p>
          <button type="button" className="lists-retry" onClick={() => selectTab('all')}>
            Смотреть все списки
          </button>
        </div>
      );
    }

    const isMine = tab === 'mine';
    return (
      <div className="lists-status lists-status--empty">
        <p>
          {isMine
            ? 'У вас пока нет списков. Соберите первый — потом фильмы можно будет добавлять прямо с его карточки.'
            : 'Списков пока нет. Создайте первый.'}
        </p>
        <button type="button" className="lists-create-btn" onClick={openCreate}>
          Создать список
        </button>
      </div>
    );
  };

  return (
    <div className="lists-page">
      <Seo
        title="Списки фильмов"
        description="Подборки фильмов от участников Cinephilium: кураторские списки, тематические коллекции и любимые фильмы."
        canonical="/lists"
      />

      <header className="lists-head">
        <div className="lists-head-main">
          <p className="lists-kicker">Подборки</p>
          <h1 className="lists-title">Списки фильмов</h1>
          <p className="lists-lead">
            Списки — это подборки фильмов. Свои подборки живут во вкладке
            «Мои списки»: фильмы в них удобно добавлять прямо из каталога —
            кнопкой «+ Фильм» на карточке. Официальные подборки команды — в
            разделе{' '}
            <Link to="/editorial" className="lists-lead-link">«От редакции»</Link>.
          </p>
        </div>
        <button type="button" className="lists-create-btn" onClick={openCreate}>
          Создать список
        </button>
      </header>

      {creating && (
        <form className="lists-form" onSubmit={submit} aria-label="Новый список">
          <div className="lists-form-head">
            <h2 className="lists-form-title">Новый список</h2>
            <p className="lists-form-note">После создания откроется страница списка.</p>
          </div>
          <div className="lists-form-field">
            <label htmlFor="list-create-title">Название</label>
            <input
              id="list-create-title"
              value={title}
              onChange={event => setTitle(event.target.value)}
              maxLength={120}
              autoFocus
              required
            />
          </div>
          <div className="lists-form-field">
            <label htmlFor="list-create-desc">Описание</label>
            <textarea
              id="list-create-desc"
              value={description}
              onChange={event => setDescription(event.target.value)}
              rows={3}
              maxLength={2000}
            />
          </div>
          <label className="lists-check">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={event => {
                const checked = event.target.checked;
                setIsPublic(checked);
                // Официальный список по определению публичный.
                if (!checked) setIsOfficial(false);
              }}
            />
            <span>Публичный список</span>
          </label>
          {user?.isAdmin && (
            <label className="lists-check">
              <input
                type="checkbox"
                checked={isOfficial}
                onChange={event => {
                  const checked = event.target.checked;
                  setIsOfficial(checked);
                  if (checked) setIsPublic(true);
                }}
              />
              <span>Официальный список редакции (публичный)</span>
            </label>
          )}

          {formError && <p className="lists-error" role="alert">{formError}</p>}

          <div className="lists-form-actions">
            <button type="submit" className="lists-submit" disabled={saving}>
              {saving ? 'Создаём…' : 'Создать'}
            </button>
            <button
              type="button"
              className="lists-cancel"
              onClick={() => setCreating(false)}
              disabled={saving}
            >
              Отмена
            </button>
          </div>
        </form>
      )}

      <div className="lists-toolbar">
        <div className="lists-filters" role="tablist" aria-label="Фильтр списков">
          {TABS.map(item => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              className={`lists-filter${tab === item.key ? ' is-active' : ''}`}
              onClick={() => selectTab(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {lists.length > 0 && (
          <div className="lists-toolbar-tools">
            <div className="lists-search">
              <input
                type="search"
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder="Найти список"
                aria-label="Поиск по спискам"
              />
              {query && (
                <button
                  type="button"
                  className="lists-search-clear"
                  onClick={() => setQuery('')}
                  aria-label="Очистить поиск"
                >
                  ×
                </button>
              )}
            </div>
            {tab === 'mine' && (
              <div className="lists-tool lists-tool--visibility">
                <span className="lists-tool-label">Видимость</span>
                <CustomSelect
                  size="sm"
                  value={visibility}
                  onChange={setVisibility}
                  options={VISIBILITY_OPTIONS}
                  ariaLabel="Видимость списков"
                />
              </div>
            )}
            <div className="lists-tool lists-tool--sort">
              <span className="lists-tool-label">Сортировка</span>
              <CustomSelect
                size="sm"
                value={sort}
                onChange={setSort}
                options={SORT_OPTIONS}
                ariaLabel="Сортировка списков"
              />
            </div>
          </div>
        )}
      </div>

      {mineLocked && (
        <div className="lists-status lists-status--empty">
          <p>Свои списки видны после входа. Чужие публичные подборки открыты всем.</p>
          <button type="button" className="lists-retry" onClick={() => openLoginPrompt('lists')}>
            Войти в аккаунт
          </button>
        </div>
      )}

      {!mineLocked && listsQuery.isPending && (
        <div className="lists-grid lists-grid--skeleton" aria-hidden="true">
          {[0, 1, 2].map(item => (
            <div className="lists-skeleton" key={item}>
              <span className="lists-skeleton-gallery" />
              <span className="lists-skeleton-body">
                <span className="lists-skeleton-line lists-skeleton-line--title" />
                <span className="lists-skeleton-line" />
                <span className="lists-skeleton-line lists-skeleton-line--short" />
              </span>
            </div>
          ))}
        </div>
      )}

      {!mineLocked && listsQuery.isError && (
        <div className="lists-status lists-status--error" role="alert">
          {getErrorMessage(listsQuery.error, 'Не удалось загрузить списки')}
          <button type="button" className="lists-retry" onClick={() => listsQuery.refetch()}>
            Повторить
          </button>
        </div>
      )}

      {!mineLocked && !listsQuery.isPending && !listsQuery.isError && lists.length === 0 && (
        renderEmpty()
      )}

      {!mineLocked && !listsQuery.isError && lists.length > 0 && visibleLists.length === 0 && (
        <div className="lists-status lists-status--empty">
          <p>
            {query.trim()
              ? `По запросу «${query.trim()}» ничего не найдено.`
              : 'Среди списков с такой видимостью ничего не нашлось.'}
          </p>
          <button type="button" className="lists-retry" onClick={resetNarrowing}>
            Сбросить фильтры
          </button>
        </div>
      )}

      {!mineLocked && visibleLists.length > 0 && (
        <>
          <p className="lists-count" aria-live="polite">
            {hasNarrowing
              ? `Показано: ${visibleLists.length} из ${lists.length}`
              : `${lists.length} ${lists.length === 1 ? 'список' : lists.length >= 2 && lists.length <= 4 ? 'списка' : 'списков'}`}
          </p>
          <div className="lists-grid">
            {visibleLists.map(list => (
              <ListCard
                key={list._id || list.id}
                list={list}
                onAdd={list.canEdit ? setAddTarget : undefined}
              />
            ))}
          </div>
        </>
      )}

      {addTarget && (
        <AddFilmsModal list={addTarget} onClose={didAdd => closeAdd(addTarget, didAdd)} />
      )}
    </div>
  );
}

export default ListsPage;
