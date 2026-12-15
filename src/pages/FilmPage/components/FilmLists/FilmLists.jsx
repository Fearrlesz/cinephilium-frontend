import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../../../../api/client';
import { queryKeys } from '../../../../api/queryKeys';
import ListBadge from '../../../../components/ListBadge/ListBadge';
import './FilmLists.css';

/**
 * Списки на странице фильма.
 *
 * DECISION (UI): блок больше не исчезает, когда фильм никуда не входит.
 * Иначе единственный вход в раздел со страницы фильма пропадал, и списки
 * приходилось искать через меню. Теперь здесь всегда есть ссылка «Все списки»,
 * а блок называется по смыслу: состав списков или точка входа в них.
 *
 * Показываем только видимые зрителю списки: бэкенд уже отфильтровал чужие
 * приватные, поэтому гостю и владельцу не нужны разные запросы.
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
  const isEmpty = !listsQuery.isPending && !listsQuery.isError && lists.length === 0;

  return (
    <div className="side-block film-lists">
      <h3 className="sec-title">
        {lists.length > 0 ? 'Входит в списки' : 'Списки фильмов'}
      </h3>

      {listsQuery.isPending && <p className="film-lists-note">Загружаем…</p>}

      {isEmpty && (
        <p className="film-lists-note">
          Фильм пока не входит ни в один список. Его можно добавить кнопкой «В список».
        </p>
      )}

      {lists.length > 0 && (
        <ul className="film-lists-list">
          {lists.map(list => (
            <li key={list._id || list.id}>
              <Link to={`/list/${list._id || list.id}`} className="film-lists-link">
                <span className="film-lists-title">{list.title}</span>
                <span className="film-lists-badge-wrap">
                  {list.isOfficial && <ListBadge kind="official" />}
                  {list.isFeatured && <ListBadge kind="featured" />}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Link to="/lists" className="film-lists-all">
        Все списки <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}

export default FilmLists;
