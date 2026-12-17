import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../../../../api/client';
import { queryKeys } from '../../../../api/queryKeys';
import ListCard from '../../../../components/ListCard/ListCard';
import './FilmLists.css';

/**
 * Списки на странице фильма.
 *
 * DECISION (UI): блок больше не исчезает, когда фильм никуда не входит.
 * Иначе единственный вход в раздел со страницы фильма пропадал, и списки
 * приходилось искать через меню. Теперь здесь всегда есть ссылка «Все списки»,
 * а блок называется по смыслу: состав списков или точка входа в них.
 *
 * Карточки те же, что в каталоге: с лентой из первых четырёх постеров,
 * статусными плашками и счётчиком фильмов. В узкой колонке сайдбара они
 * идут в столбик и чуть компактнее (см. FilmLists.css).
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
  const isPending = listsQuery.isPending && lists.length === 0;

  return (
    <div className="side-block film-lists" aria-busy={isPending}>
      <h3 className="sec-title">
        {lists.length > 0 ? 'Входит в списки' : 'Списки фильмов'}
      </h3>

      {isPending && (
        <>
          <span className="film-lists-sr">Загружаем списки…</span>
          <div className="film-lists-skeleton" aria-hidden="true">
            {[0, 1].map(index => (
              <div className="film-lists-skeleton-card" key={index}>
                <span className="film-lists-skeleton-gallery" />
                <span className="film-lists-skeleton-body">
                  <span className="film-lists-skeleton-line film-lists-skeleton-line--title" />
                  <span className="film-lists-skeleton-line" />
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      {isEmpty && (
        <p className="film-lists-note">
          Фильм пока не входит ни в один список. Его можно добавить кнопкой «В список».
        </p>
      )}

      {lists.length > 0 && (
        <ul className="film-lists-list">
          {lists.map(list => (
            <li key={list._id || list.id} className="film-lists-item">
              <ListCard list={list} />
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
