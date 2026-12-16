import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import { getErrorMessage } from '../../utils/apiError';
import { useNotification } from '../../context/NotificationContext';
import PosterImage from '../../components/PosterImage/PosterImage';
import FilmPicker from '../../components/FilmPicker/FilmPicker';
import './ProfileFavorites.css';

const SLOT_COUNT = 5;

async function fetchFavorites(userId) {
  const { data } = await api.get(`/users/${userId}/favorites`);
  return data;
}

function EmptySlot({ index }) {
  return (
    <span className="profile-fav-empty" aria-label={`Слот ${index + 1} пуст`}>
      <span className="profile-fav-empty-num">{String(index + 1).padStart(2, '0')}</span>
      <span className="profile-fav-empty-label">Пусто</span>
    </span>
  );
}

function SlotFilm({ film }) {
  if (!film) return null;
  return (
    <Link to={`/film/${film._id}`} className="profile-fav-film" title={film.title}>
      <span className="profile-fav-poster">
        <PosterImage
          poster={film.posterPath}
          posterColor={film.posterColor}
          alt={film.title || 'Фильм'}
          size="w185"
          sizes="(max-width: 640px) 30vw, 120px"
        />
      </span>
      <span className="profile-fav-name">{film.title}</span>
    </Link>
  );
}

/**
 * Пять любимых фильмов в карточке профиля.
 *
 * DECISION: порядок слотов — часть смысла (первый — главный), поэтому в режиме
 * редактирования есть стрелки влево/вправо, а сохранение отправляет весь
 * массив из пяти элементов. Отдельного «перетащить» нет: стрелки работают на
 * клавиатуре и не требуют библиотеки.
 */
function ProfileFavorites({ userId, enabled = true }) {
  const queryClient = useQueryClient();
  const { showNotification } = useNotification();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState([]);
  const [saving, setSaving] = useState(false);

  const favoritesQuery = useQuery({
    queryKey: queryKeys.userFavorites(userId),
    queryFn: () => fetchFavorites(userId),
    enabled: Boolean(userId) && enabled,
    retry: false
  });

  const data = favoritesQuery.data;
  const slots = data?.slots || [];

  useEffect(() => {
    if (!editing) return;
    setDraft(slots.map(slot => slot.film || null));
  }, [editing, slots]);

  // Скрытый профиль и 404 — блока нет. Ошибку сети тоже не раздуваем: это
  // необязательная витрина, а не основной контент.
  if (!enabled || favoritesQuery.isError) return null;
  if (favoritesQuery.isPending) {
    return (
      <section className="profile-fav" aria-label="Любимые фильмы">
        <h2 className="profile-fav-title">Любимые фильмы</h2>
        <div className="profile-fav-grid" aria-hidden="true">
          {Array.from({ length: SLOT_COUNT }).map((_, index) => (
            <span key={index} className="profile-fav-skeleton" />
          ))}
        </div>
      </section>
    );
  }
  if (!data) return null;

  const canEdit = Boolean(data.canEdit);

  const startEdit = () => {
    setDraft(slots.map(slot => slot.film || null));
    setEditing(true);
  };

  const clearSlot = index => {
    setDraft(prev => prev.map((film, i) => (i === index ? null : film)));
  };

  const moveSlot = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= SLOT_COUNT) return;
    setDraft(prev => {
      const next = [...prev];
      const current = next[index];
      next[index] = next[target];
      next[target] = current;
      return next;
    });
  };

  const addFilm = film => {
    const emptyIndex = draft.findIndex(item => !item);
    if (emptyIndex === -1) {
      showNotification({
        title: 'Все слоты заняты',
        message: 'Сначала освободите один из пяти слотов',
        type: 'error'
      });
      return;
    }
    setDraft(prev => {
      const next = [...prev];
      next[emptyIndex] = film;
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      const { data: fresh } = await api.put(`/users/${userId}/favorites`, {
        slots: draft.map(film => (film?._id ? String(film._id) : null))
      });
      queryClient.setQueryData(queryKeys.userFavorites(userId), fresh);
      setEditing(false);
      showNotification({ title: 'Сохранено', message: 'Любимые фильмы обновлены', type: 'success' });
    } catch (error) {
      showNotification({
        title: 'Ошибка',
        message: getErrorMessage(error, 'Не удалось сохранить любимые фильмы'),
        type: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="profile-fav" aria-label="Любимые фильмы">
      <div className="profile-fav-head">
        <h2 className="profile-fav-title">Любимые фильмы</h2>
        {canEdit && !editing && (
          <button type="button" className="profile-fav-edit" onClick={startEdit}>
            Изменить
          </button>
        )}
        {canEdit && editing && (
          <div className="profile-fav-edit-actions">
            <button type="button" className="profile-fav-save" onClick={save} disabled={saving}>
              {saving ? 'Сохраняем…' : 'Сохранить'}
            </button>
            <button
              type="button"
              className="profile-fav-cancel"
              onClick={() => setEditing(false)}
              disabled={saving}
            >
              Отмена
            </button>
          </div>
        )}
      </div>

      {editing ? (
        <>
          <div className="profile-fav-editor">
            {draft.map((film, index) => (
              <div className="profile-fav-slot profile-fav-slot--editing" key={`slot-${index}`}>
                {film ? <SlotFilm film={film} /> : <EmptySlot index={index} />}
                <div className="profile-fav-slot-actions">
                  <button
                    type="button"
                    className="profile-fav-arrow"
                    onClick={() => moveSlot(index, -1)}
                    disabled={index === 0}
                    aria-label="Переместить слот влево"
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    className="profile-fav-arrow"
                    onClick={() => moveSlot(index, 1)}
                    disabled={index === SLOT_COUNT - 1}
                    aria-label="Переместить слот вправо"
                  >
                    →
                  </button>
                  {film && (
                    <button
                      type="button"
                      className="profile-fav-remove"
                      onClick={() => clearSlot(index)}
                      aria-label="Освободить слот"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="profile-fav-picker">
            <FilmPicker
              onSelect={addFilm}
              excludeIds={draft.filter(Boolean).map(film => film._id || film.id)}
              placeholder="Добавить фильм в свободный слот…"
              buttonLabel="Найти"
            />
          </div>
        </>
      ) : (
        <div className="profile-fav-grid">
          {Array.from({ length: SLOT_COUNT }).map((_, index) => {
            const film = slots[index]?.film || null;
            return (
              <div className="profile-fav-slot" key={`view-${index}`}>
                {film ? <SlotFilm film={film} /> : <EmptySlot index={index} />}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default ProfileFavorites;
