import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../../../../api/client';
import { queryKeys } from '../../../../api/queryKeys';
import './FilmLists.css';

/**
 * «Входит в списки» на странице фильма.
 *
 * Показываем только видимые зрителю списки: бэкенд уже отфильтровал чужие
 * приватные, поэтому гостю и владельцу не нужны разные запросы. Если фильм
 * никуда не входит — блока нет вовсе.
 */
function FilmLists({ filmId }) {
  const listsQuery = useQuery({
    queryKey: queryKeys.filmLists(filmId),
    queryFn: async () => {
      const { data } = await api.get('/lists', {
        params: { filmId: String(filmId), limit: 8 }
      });
      return Array.isArray(data?.lists) ? data.lists : [];
    },
    enabled: Boolean(filmId),
    staleTime: 60_000,
    retry: false
  });

  const lists = listsQuery.data || [];
  if (listsQuery.isError) return null;
  if (listsQuery.isSuccess && lists.length === 0) return null;

  return (
    <div className="side-block film-lists">
      <h3 className="sec-title">Входит в списки</h3>
      {listsQuery.isPending ? (
        <p className="film-lists-note">Загружаем…</p>
      ) : (
        <ul className="film-lists-list">
          {lists.map(list => (
            <li key={list._id || list.id}>
              <Link to={`/list/${list._id || list.id}`} className="film-lists-link">
                <span className="film-lists-title">{list.title}</span>
                {list.isFeatured && <span className="film-lists-badge">Выбор редакции</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default FilmLists;
