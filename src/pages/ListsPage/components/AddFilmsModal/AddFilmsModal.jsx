import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../../../../api/client';
import { queryKeys } from '../../../../api/queryKeys';
import { getErrorMessage } from '../../../../utils/apiError';
import { itemFilmId, listId, pluralFilms } from '../../../../utils/lists';
import useModal from '../../../../hooks/useModal';
import { useNotification } from '../../../../context/NotificationContext';
import FilmPicker from '../../../../components/FilmPicker/FilmPicker';
import './AddFilmsModal.css';

async function fetchListForAdd(id) {
  const { data } = await api.get(`/lists/${id}`);
  return data?.list || null;
}

function filmIdOf(film) {
  return String(film?._id || film?.id || '');
}

/**
 * Быстрое добавление фильмов в список из каталога «Списки».
 *
 * DECISION (UI): вместо перехода на страницу списка владелец открывает
 * модалку поверх каталога и добавляет несколько фильмов подряд. Пикер
 * остаётся открытым, только что выбранные фильмы сразу помечаются
 * добавленными (оптимистично), а сам список и его обложка обновляются
 * после закрытия — одним перезапросом каталога.
 */
function AddFilmsModal({ list, onClose }) {
  const { showNotification } = useNotification();
  const id = listId(list);

  const [pending, setPending] = useState([]);
  const [added, setAdded] = useState([]);
  const [conflictIds, setConflictIds] = useState([]);
  const addedRef = useRef([]);
  addedRef.current = added;

  // Итог сессии для родителя: нужно ли обновить каталог после закрытия.
  const finish = useCallback(() => {
    onClose?.(addedRef.current.length > 0);
  }, [onClose]);

  const modalRef = useModal(finish);

  // Полный состав списка нужен, чтобы пикер не предлагал уже добавленные
  // фильмы, а не только первые четыре из сводки.
  const detailQuery = useQuery({
    queryKey: queryKeys.list(id),
    queryFn: () => fetchListForAdd(id),
    enabled: Boolean(id),
    staleTime: 30_000,
    retry: false
  });

  const excludeIds = useMemo(() => {
    const ids = new Set();
    for (const preview of list.previewPosters || []) {
      const filmId = preview?.filmId || preview?.id;
      if (filmId) ids.add(String(filmId));
    }
    for (const item of detailQuery.data?.items || []) {
      const filmId = itemFilmId(item);
      if (filmId) ids.add(filmId);
    }
    for (const film of [...pending, ...added]) {
      const filmId = filmIdOf(film);
      if (filmId) ids.add(filmId);
    }
    for (const filmId of conflictIds) ids.add(String(filmId));
    return [...ids];
  }, [list.previewPosters, detailQuery.data, pending, added, conflictIds]);

  const addFilm = async film => {
    const filmId = filmIdOf(film);
    if (!filmId) return;

    // Оптимистично скрываем фильм из выдачи пикера, чтобы его нельзя было
    // выбрать повторно, пока запрос ещё летит.
    setPending(prev => (prev.some(item => filmIdOf(item) === filmId) ? prev : [...prev, film]));

    try {
      await api.post(`/lists/${id}/items`, { filmId });
      setAdded(prev => (prev.some(item => filmIdOf(item) === filmId) ? prev : [...prev, film]));
      showNotification({
        title: 'Фильм добавлен',
        message: `${film.title || 'Фильм'} — в списке «${list.title || ''}»`,
        type: 'success'
      });
    } catch (error) {
      if (error?.response?.status === 409) {
        // Список успели пополнить в другой вкладке: не считаем ошибкой.
        setConflictIds(prev => (prev.includes(filmId) ? prev : [...prev, filmId]));
        showNotification({
          title: 'Уже в списке',
          message: `«${film.title || 'Фильм'}» уже есть в этом списке`,
          type: 'info'
        });
      } else {
        showNotification({
          title: 'Ошибка',
          message: getErrorMessage(error, 'Не удалось добавить фильм'),
          type: 'error'
        });
      }
    } finally {
      setPending(prev => prev.filter(item => filmIdOf(item) !== filmId));
    }
  };

  const total = (Number(list.itemsCount) || 0) + added.length;

  return (
    <div
      className="modal-overlay add-films-overlay"
      onClick={event => {
        if (event.target === event.currentTarget) finish();
      }}
    >
      <div
        className="add-films-modal"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="addFilmsTitle"
      >
        <button type="button" className="modal-close" onClick={finish} aria-label="Закрыть">
          ×
        </button>

        <header className="add-films-head">
          <p className="add-films-kicker">Быстрое добавление</p>
          <h2 className="add-films-title" id="addFilmsTitle">
            Добавить фильмы в «{list.title || 'Список'}»
          </h2>
          <p className="add-films-sub">
            {total} {pluralFilms(total)} в списке. Ищите по названию или фильтрам —
            можно добавить несколько фильмов подряд, не закрывая окно.
          </p>
        </header>

        <div className="add-films-picker">
          <FilmPicker
            placeholder="Название фильма…"
            buttonLabel={pending.length > 0 ? 'Добавляем…' : 'Найти'}
            onSelect={addFilm}
            excludeIds={excludeIds}
            keepOpenAfterSelect
            autoFocus
          />
        </div>

        {added.length > 0 && (
          <section className="add-films-added" aria-label="Добавленные фильмы">
            <h3 className="add-films-added-title">
              Добавлено сейчас · {added.length}
            </h3>
            <ul className="add-films-added-list">
              {added.map(film => {
                const filmId = filmIdOf(film);
                return (
                  <li key={filmId} className="add-films-added-item">
                    <span className="add-films-added-mark" aria-hidden="true">✓</span>
                    <span className="add-films-added-name">{film.title || 'Фильм'}</span>
                    {film.year && <span className="add-films-added-year">{film.year}</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <footer className="add-films-foot">
          <Link to={`/list/${id}`} className="add-films-open" onClick={finish}>
            Открыть список <span aria-hidden="true">→</span>
          </Link>
          <button type="button" className="add-films-done" onClick={finish}>
            {added.length > 0 ? 'Готово' : 'Закрыть'}
          </button>
        </footer>
      </div>
    </div>
  );
}

export default AddFilmsModal;
