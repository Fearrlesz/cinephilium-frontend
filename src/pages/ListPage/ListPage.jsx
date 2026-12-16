import React, { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import { getErrorMessage } from '../../utils/apiError';
import { openLoginPrompt } from '../../utils/authPrompt';
import useCurrentUser from '../../hooks/useCurrentUser';
import { useNotification } from '../../context/NotificationContext';
import Seo from '../../components/Seo/Seo';
import PosterImage from '../../components/PosterImage/PosterImage';
import ListBadge from '../../components/ListBadge/ListBadge';
import FilmPicker from '../../components/FilmPicker/FilmPicker';
import ListImportModal from '../../components/ListImportModal/ListImportModal';
import usePreloadImage from '../../hooks/usePreloadImage';
import { getPosterUrl } from '../../utils/posterUrl';
import { itemFilmId, listItemMatchesQuery } from '../../utils/lists';
import './ListPage.css';

// Бэкдроп шапки — LCP-элемент страницы списка, поэтому подсказываем браузеру
// картинку до того, как React отрисует фон.
function ListBackdropPreload({ href }) {
  usePreloadImage({ href });
  return null;
}

async function fetchList(id) {
  const { data } = await api.get(`/lists/${id}`);
  return data?.list || null;
}

function filenameFromDisposition(header, fallback) {
  if (!header) return fallback;
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match ? match[1] : fallback;
}

function ListPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const { showNotification } = useNotification();

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPublic, setEditPublic] = useState(false);
  const [editOfficial, setEditOfficial] = useState(false);
  const [editCurator, setEditCurator] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyKey, setBusyKey] = useState('');
  const [noteDrafts, setNoteDrafts] = useState({});
  const [positionDrafts, setPositionDrafts] = useState({});
  const [importOpen, setImportOpen] = useState(false);
  // Владелец видит две ипостаси одного списка: «Постеры» — как его читают
  // зрители, «Порядок и заметки» — рабочий режим с перемещением и заметками.
  const [manageMode, setManageMode] = useState(false);
  const [manageQuery, setManageQuery] = useState('');

  const listQuery = useQuery({
    queryKey: queryKeys.list(id),
    queryFn: () => fetchList(id),
    enabled: Boolean(id),
    retry: false
  });

  const list = listQuery.data;

  // Все хуки должны вызываться до ранних return'ов: иначе при переходе
  // «загрузка → данные» React падает с «Rendered more hooks than during the
  // previous render», и только что открытый список не отображается.
  const items = useMemo(
    () => (Array.isArray(list?.items) ? list.items : []),
    [list]
  );
  const existingFilmIds = useMemo(
    () => items.map(itemFilmId).filter(Boolean),
    [items]
  );

  const refreshList = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.list(id) }),
      queryClient.invalidateQueries({ queryKey: ['lists'] }),
      queryClient.invalidateQueries({ queryKey: ['listsFeatured'] }),
      queryClient.invalidateQueries({ queryKey: ['listsOfficial'] }),
      queryClient.invalidateQueries({ queryKey: ['filmLists'] })
    ]);
  }, [queryClient, id]);

  const notifyError = useCallback((error, fallback) => {
    showNotification({
      title: 'Ошибка',
      message: getErrorMessage(error, fallback),
      type: 'error'
    });
  }, [showNotification]);

  // Импорт уже показал свой отчёт; здесь только подтягиваем новый состав списка.
  const handleImported = useCallback(async () => {
    await refreshList();
  }, [refreshList]);

  const startEdit = () => {
    setEditTitle(list.title || '');
    setEditDescription(list.description || '');
    setEditPublic(Boolean(list.isPublic));
    setEditOfficial(Boolean(list.isOfficial));
    setEditCurator(list.curator?.id || '');
    setEditing(true);
  };

  const saveEdit = async event => {
    event.preventDefault();
    if (saving) return;
    const title = editTitle.trim();
    if (!title) {
      showNotification({ title: 'Ошибка', message: 'Название не должно быть пустым', type: 'error' });
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.patch(`/lists/${id}`, {
        title,
        description: editDescription.trim(),
        isPublic: editPublic,
        curatorId: editCurator.trim() || null,
        ...(user?.isAdmin ? { isOfficial: editOfficial } : {})
      });
      queryClient.setQueryData(queryKeys.list(id), data?.list || null);
      await refreshList();
      setEditing(false);
      showNotification({ title: 'Сохранено', message: 'Список обновлён', type: 'success' });
    } catch (error) {
      notifyError(error, 'Не удалось сохранить список');
    } finally {
      setSaving(false);
    }
  };

  const removeList = async () => {
    if (!window.confirm(`Удалить список «${list.title}»? Это действие нельзя отменить.`)) {
      return;
    }
    setBusyKey('delete-list');
    try {
      await api.delete(`/lists/${id}`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['lists'] }),
        queryClient.invalidateQueries({ queryKey: ['listsOfficial'] })
      ]);
      showNotification({ title: 'Список удалён', message: list.title, type: 'success' });
      navigate('/lists');
    } catch (error) {
      notifyError(error, 'Не удалось удалить список');
    } finally {
      setBusyKey('');
    }
  };

  const cloneList = async () => {
    if (!user) {
      openLoginPrompt('clone-list');
      return;
    }
    setBusyKey('clone');
    try {
      const { data } = await api.post(`/lists/${id}/clone`);
      const copy = data?.list;
      await queryClient.invalidateQueries({ queryKey: ['lists'] });
      showNotification({
        title: 'Копия создана',
        message: 'Список склонирован в ваш аккаунт',
        type: 'success'
      });
      if (copy?._id || copy?.id) navigate(`/list/${copy._id || copy.id}`);
    } catch (error) {
      notifyError(error, 'Не удалось клонировать список');
    } finally {
      setBusyKey('');
    }
  };

  const exportCsv = async () => {
    setBusyKey('export');
    try {
      const response = await api.get(`/lists/${id}/export`, { responseType: 'blob' });
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filenameFromDisposition(
        response.headers?.['content-disposition'],
        `cinephilium-list-${id}.csv`
      );
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      notifyError(error, 'Не удалось экспортировать список');
    } finally {
      setBusyKey('');
    }
  };

  const addFilm = async film => {
    setBusyKey('add-item');
    try {
      await api.post(`/lists/${id}/items`, { filmId: String(film._id) });
      await refreshList();
      showNotification({
        title: 'Фильм добавлен',
        message: film.title || '',
        type: 'success'
      });
    } catch (error) {
      notifyError(error, 'Не удалось добавить фильм');
    } finally {
      setBusyKey('');
    }
  };

  const saveNote = async (item, note) => {
    setBusyKey(`note-${item._id}`);
    try {
      await api.patch(`/lists/${id}/items/${item._id}`, { note });
      await refreshList();
      showNotification({ title: 'Заметка сохранена', message: '', type: 'success' });
    } catch (error) {
      notifyError(error, 'Не удалось сохранить заметку');
    } finally {
      setBusyKey('');
    }
  };

  const moveItem = async (item, position) => {
    const target = Number(position);
    if (!Number.isInteger(target) || target < 1) {
      showNotification({ title: 'Ошибка', message: 'Позиция должна быть целым числом от 1', type: 'error' });
      return;
    }
    setBusyKey(`move-${item._id}`);
    try {
      await api.patch(`/lists/${id}/items/${item._id}`, { position: target });
      setPositionDrafts(prev => ({ ...prev, [item._id]: '' }));
      await refreshList();
    } catch (error) {
      notifyError(error, 'Не удалось переместить фильм');
    } finally {
      setBusyKey('');
    }
  };

  const removeItem = async item => {
    if (!window.confirm(`Убрать «${item.film?.title || 'фильм'}» из списка?`)) return;
    setBusyKey(`remove-${item._id}`);
    try {
      await api.delete(`/lists/${id}/items/${item._id}`);
      await refreshList();
    } catch (error) {
      notifyError(error, 'Не удалось убрать фильм');
    } finally {
      setBusyKey('');
    }
  };

  if (listQuery.isPending) {
    return <div className="list-page"><div className="list-status">Загружаем список…</div></div>;
  }

  if (listQuery.isError || !list) {
    const notFound = listQuery.error?.response?.status === 404;
    return (
      <div className="list-page">
        <div className="list-status list-status--error" role="alert">
          {notFound
            ? 'Список не найден или скрыт настройками приватности.'
            : getErrorMessage(listQuery.error, 'Не удалось загрузить список')}
          <Link to="/lists" className="list-btn">К спискам</Link>
        </div>
      </div>
    );
  }

  const manageFilterActive = Boolean(manageQuery.trim()) && items.length > 4;
  const manageItems = manageFilterActive
    ? items.filter(item => listItemMatchesQuery(item, manageQuery))
    : items;
  const displayPerson = list.displayCurator || list.curator || list.owner;
  const canEdit = Boolean(list.canEdit);
  // Заглавный кадр шапки — первый фильм списка: постер как на странице
  // фильма и его широкий бэкдроп. Если список пуст, шапка остаётся текстовой.
  const heroFilm = items[0]?.film || null;
  const heroFilmId = heroFilm?._id || items[0]?.filmId;
  const backdropSource = heroFilm?.backdropUrl || heroFilm?.backdropPath || '';
  // Прогоняем через getPosterUrl, чтобы ссылка прокси получила актуальный
  // origin, размер w1280 и формат webp — как в шапке страницы фильма.
  const backdropUrl = backdropSource ? getPosterUrl(backdropSource, 'w1280') : '';

  return (
    <div className="list-page">
      <Seo
        title={list.title}
        description={list.description || `Список фильмов «${list.title}» на Cinephilium`}
        canonical={`/list/${list._id || list.id}`}
      />

      <section className={`list-hero${backdropUrl ? ' has-image' : ''}${heroFilm ? '' : ' no-poster'}`}>
        {backdropUrl && <ListBackdropPreload href={backdropUrl} />}
        <div
          className="list-hero-bd"
          style={backdropUrl ? { backgroundImage: `url("${backdropUrl}")` } : undefined}
          aria-hidden="true"
        >
          {backdropUrl && <div className="list-hero-bd__blur" />}
        </div>

        <div className="list-hero-in">
          {heroFilm && (
            <Link
              to={`/film/${heroFilmId}`}
              className="list-hero-poster"
              aria-label={`Первый фильм списка: ${heroFilm.title || 'Фильм'}`}
            >
              <PosterImage
                poster={heroFilm.poster || heroFilm.posterPath}
                posterColor={heroFilm.posterColor}
                alt={heroFilm.title || 'Фильм'}
                size="w500"
                sizes="(max-width: 720px) 38vw, 210px"
                priority
              />
            </Link>
          )}

          <div className="list-hero-main">
            <div className="list-badges">
              {list.isOfficial && <ListBadge kind="official" />}
              {list.isFeatured && <ListBadge kind="featured" />}
              {!list.isPublic && <span className="list-badge">Приватный</span>}
            </div>
            <h1 className="list-title">{list.title}</h1>
            {list.description && <p className="list-desc">{list.description}</p>}
            <p className="list-meta">
              {list.curator ? 'Куратор' : 'Автор'}:
              {' '}
              {displayPerson?.id ? (
                <Link to={`/user/${displayPerson.id}`} className="list-author">
                  {displayPerson.nickname || 'Участник'}
                </Link>
              ) : (
                'Участник'
              )}
              <span className="list-meta-sep">·</span>
              {items.length} {items.length === 1 ? 'фильм' : items.length >= 2 && items.length <= 4 ? 'фильма' : 'фильмов'}
            </p>

            <div className="list-actions">
              <button type="button" className="list-btn" onClick={cloneList} disabled={busyKey === 'clone'}>
                {busyKey === 'clone' ? 'Клонируем…' : 'Клонировать себе'}
              </button>
              <button type="button" className="list-btn" onClick={exportCsv} disabled={busyKey === 'export'}>
                {busyKey === 'export' ? 'Готовим CSV…' : 'Экспорт CSV'}
              </button>
              {canEdit && (
                <>
                  <button type="button" className="list-btn" onClick={() => setImportOpen(true)}>
                    Импорт из Letterboxd
                  </button>
                  <button type="button" className="list-btn" onClick={startEdit}>Редактировать</button>
                  <button
                    type="button"
                    className="list-btn list-btn--danger"
                    onClick={removeList}
                    disabled={busyKey === 'delete-list'}
                  >
                    Удалить
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="list-body">

      {editing && (
        <form className="list-edit-form" onSubmit={saveEdit} aria-label="Редактирование списка">
          <div className="list-field">
            <label htmlFor="list-edit-title">Название</label>
            <input
              id="list-edit-title"
              value={editTitle}
              onChange={event => setEditTitle(event.target.value)}
              maxLength={120}
              required
            />
          </div>
          <div className="list-field">
            <label htmlFor="list-edit-desc">Описание</label>
            <textarea
              id="list-edit-desc"
              value={editDescription}
              onChange={event => setEditDescription(event.target.value)}
              rows={3}
              maxLength={2000}
            />
          </div>
          <div className="list-field">
            <label htmlFor="list-edit-curator">Куратор (ID пользователя, необязательно)</label>
            <input
              id="list-edit-curator"
              value={editCurator}
              onChange={event => setEditCurator(event.target.value)}
              placeholder="Оставьте пустым, если куратора нет"
            />
          </div>
          <label className="list-check">
            <input
              type="checkbox"
              checked={editPublic}
              onChange={event => {
                const checked = event.target.checked;
                setEditPublic(checked);
                // Официальный список по определению публичный.
                if (!checked) setEditOfficial(false);
              }}
            />
            <span>Публичный список</span>
          </label>
          {user?.isAdmin && (
            <label className="list-check">
              <input
                type="checkbox"
                checked={editOfficial}
                onChange={event => {
                  const checked = event.target.checked;
                  setEditOfficial(checked);
                  if (checked) setEditPublic(true);
                }}
              />
              <span>Официальный список редакции (публичный)</span>
            </label>
          )}
          <div className="list-form-actions">
            <button type="submit" className="list-btn list-btn--primary" disabled={saving}>
              {saving ? 'Сохраняем…' : 'Сохранить'}
            </button>
            <button type="button" className="list-btn" onClick={() => setEditing(false)} disabled={saving}>
              Отмена
            </button>
          </div>
        </form>
      )}

      {canEdit && (
        <section className="list-add" aria-label="Добавить фильм">
          <h2 className="list-section-title">Добавить фильм</h2>
          <FilmPicker
            onSelect={addFilm}
            disabled={busyKey === 'add-item'}
            excludeIds={existingFilmIds}
            keepOpenAfterSelect
            placeholder="Название фильма…"
            buttonLabel={busyKey === 'add-item' ? 'Добавляем…' : 'Найти'}
          />
        </section>
      )}

      {items.length === 0 ? (
        <div className="list-status">
          В списке пока нет фильмов.
          {canEdit ? ' Найдите фильм выше и добавьте его.' : ''}
        </div>
      ) : (
        <>
          {canEdit && (
            <div className="list-view-switch" role="group" aria-label="Вид списка">
              <button
                type="button"
                className={`list-view-tab${manageMode ? '' : ' is-active'}`}
                onClick={() => setManageMode(false)}
              >
                Постеры
              </button>
              <button
                type="button"
                className={`list-view-tab${manageMode ? ' is-active' : ''}`}
                onClick={() => setManageMode(true)}
              >
                Порядок и заметки
              </button>
            </div>
          )}

          {manageMode && canEdit ? (
            <>
              {items.length > 4 && (
                <div className="list-manage-search">
                  <input
                    type="search"
                    value={manageQuery}
                    onChange={event => setManageQuery(event.target.value)}
                    placeholder="Найти фильм или заметку в списке"
                    aria-label="Поиск по фильмам и заметкам списка"
                  />
                  {manageQuery && (
                    <button
                      type="button"
                      className="list-manage-search-clear"
                      onClick={() => setManageQuery('')}
                      aria-label="Очистить поиск по списку"
                    >
                      ×
                    </button>
                  )}
                  {manageFilterActive && (
                    <span className="list-manage-count">
                      Найдено: {manageItems.length} из {items.length}
                    </span>
                  )}
                </div>
              )}
              {manageItems.length === 0 ? (
                <div className="list-status">
                  По запросу «{manageQuery.trim()}» в списке ничего не найдено.
                </div>
              ) : (
                <ol className="list-items">
                  {manageItems.map(item => {
                const film = item.film || {};
                const filmId = film._id || item.filmId;
                const noteValue = noteDrafts[item._id] ?? item.note ?? '';
                const positionValue = positionDrafts[item._id] ?? String(item.position);
                return (
                  <li key={item._id} className="list-item">
                    <span className="list-item-position" aria-label={`Позиция ${item.position}`}>
                      {item.position}
                    </span>
                    <Link to={`/film/${filmId}`} className="list-item-poster">
                      <PosterImage
                        poster={film.posterPath}
                        posterColor={film.posterColor}
                        alt={film.title || 'Фильм'}
                        size="w185"
                        sizes="92px"
                        width={92}
                        height={138}
                      />
                    </Link>
                    <div className="list-item-body">
                      <Link to={`/film/${filmId}`} className="list-item-title">
                        {film.title || 'Фильм'}
                      </Link>
                      {film.year && <span className="list-item-year">{film.year}</span>}
                      {item.note && <p className="list-item-note">{item.note}</p>}

                      <div className="list-item-controls">
                        <div className="list-item-note-row">
                          <input
                            value={noteValue}
                            onChange={event => setNoteDrafts(prev => ({
                              ...prev,
                              [item._id]: event.target.value
                            }))}
                            placeholder="Заметка к фильму"
                            maxLength={1000}
                            aria-label={`Заметка к фильму ${film.title || ''}`}
                          />
                          <button
                            type="button"
                            className="list-mini-btn"
                            onClick={() => saveNote(item, noteValue)}
                            disabled={busyKey === `note-${item._id}`}
                          >
                            Сохранить заметку
                          </button>
                        </div>

                        <div className="list-item-move-row">
                          <label htmlFor={`pos-${item._id}`}>Переместить на позицию</label>
                          <input
                            id={`pos-${item._id}`}
                            type="number"
                            min="1"
                            max={items.length}
                            value={positionValue}
                            onChange={event => setPositionDrafts(prev => ({
                              ...prev,
                              [item._id]: event.target.value
                            }))}
                          />
                          <button
                            type="button"
                            className="list-mini-btn"
                            onClick={() => moveItem(item, positionValue)}
                            disabled={busyKey === `move-${item._id}`}
                          >
                            Переместить
                          </button>
                          <button
                            type="button"
                            className="list-mini-btn list-mini-btn--danger"
                            onClick={() => removeItem(item)}
                            disabled={busyKey === `remove-${item._id}`}
                          >
                            Убрать
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                    );
                  })}
                </ol>
              )}
            </>
          ) : (
            <ol className="list-grid">
              {items.map(item => {
                const film = item.film || {};
                const filmId = film._id || item.filmId;
                return (
                  <li key={item._id} className="list-tile">
                    <Link to={`/film/${filmId}`} className="list-tile-link">
                      <span className="list-tile-poster">
                        <span className="list-tile-rank">{item.position}</span>
                        <PosterImage
                          poster={film.posterPath || film.poster}
                          posterColor={film.posterColor}
                          alt={film.title || 'Фильм'}
                          size="w342"
                          sizes="(max-width: 640px) 44vw, 200px"
                          width={300}
                          height={450}
                        />
                      </span>
                      <span className="list-tile-title">{film.title || 'Фильм'}</span>
                      {film.year && <span className="list-tile-year">{film.year}</span>}
                    </Link>
                    {item.note && <p className="list-tile-note">{item.note}</p>}
                    {canEdit && (
                      <button
                        type="button"
                        className="list-tile-remove"
                        onClick={() => removeItem(item)}
                        disabled={busyKey === `remove-${item._id}`}
                        aria-label={`Убрать «${film.title || 'фильм'}» из списка`}
                        title="Убрать из списка"
                      >
                        ×
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}

      {importOpen && (
        <ListImportModal
          isOpen
          listId={list._id || list.id || id}
          listTitle={list.title}
          onClose={() => setImportOpen(false)}
          onApplied={handleImported}
        />
      )}
      </div>
    </div>
  );
}

export default ListPage;
