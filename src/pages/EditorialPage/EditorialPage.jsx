import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import { getErrorMessage } from '../../utils/apiError';
import Seo from '../../components/Seo/Seo';
import ListCard from '../../components/ListCard/ListCard';
import './EditorialPage.css';

/**
 * Официальные списки редакции.
 *
 * DECISION (UI): это отдельная витрина, а не вкладка «Выбор редакции».
 * «Выбор редакции» — отметка лучших списков сообщества, а «От редакции» —
 * списки, которые ведёт команда. Отдельная страница делает разницу явной
 * и даёт постоянную ссылку, на которую можно вести с главной и из меню.
 */
function EditorialPage() {
  const listsQuery = useQuery({
    queryKey: queryKeys.listsOfficial(50),
    queryFn: async () => {
      const { data } = await api.get('/lists/official', { params: { limit: 50 } });
      return Array.isArray(data?.lists) ? data.lists : [];
    },
    staleTime: 60_000
  });

  const lists = listsQuery.data || [];

  return (
    <div className="editorial-page">
      <Seo
        title="Списки редакции"
        description="Официальные подборки фильмов от команды Cinephilium: тематические коллекции, гид по жанрам и важные фильмы."
        canonical="/editorial"
      />

      <header className="editorial-head">
        <div className="editorial-head-main">
          <p className="editorial-kicker">Cinephilium</p>
          <h1 className="editorial-title">Списки редакции</h1>
          <p className="editorial-lead">
            Официальные подборки команды Cinephilium: тематические коллекции,
            гиды по жанрам и фильмы, которые мы считаем важными.
          </p>
          <p className="editorial-note">
            «От редакции» — это списки, которые ведёт команда. Они не равны
            «Выбору редакции»: тот раздел отмечает лучшие подборки участников.
          </p>
        </div>
        <Link to="/lists" className="editorial-all-link">
          Все списки <span aria-hidden="true">→</span>
        </Link>
      </header>

      {listsQuery.isPending && (
        <div className="editorial-grid" aria-hidden="true">
          {[0, 1, 2].map(item => (
            <div className="editorial-skeleton" key={item}>
              <span className="editorial-skeleton-line editorial-skeleton-line--title" />
              <span className="editorial-skeleton-line" />
              <span className="editorial-skeleton-line editorial-skeleton-line--short" />
            </div>
          ))}
        </div>
      )}

      {listsQuery.isError && (
        <div className="editorial-status editorial-status--error" role="alert">
          {getErrorMessage(listsQuery.error, 'Не удалось загрузить списки редакции')}
          <button type="button" className="editorial-retry" onClick={() => listsQuery.refetch()}>
            Повторить
          </button>
        </div>
      )}

      {!listsQuery.isPending && !listsQuery.isError && lists.length === 0 && (
        <div className="editorial-status">
          <p>Официальных списков пока нет. Загляните в общий каталог подборок.</p>
          <Link to="/lists" className="editorial-retry">Перейти к спискам</Link>
        </div>
      )}

      {lists.length > 0 && (
        <>
          <p className="editorial-count" aria-live="polite">
            {lists.length} {lists.length === 1 ? 'список' : lists.length >= 2 && lists.length <= 4 ? 'списка' : 'списков'}
          </p>
          <div className="editorial-grid">
            {lists.map(list => <ListCard key={list._id || list.id} list={list} />)}
          </div>
        </>
      )}
    </div>
  );
}

export default EditorialPage;
