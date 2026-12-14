import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchRecommendations } from '../../api/recommendations';
import { queryKeys } from '../../api/queryKeys';
import useCurrentUser from '../../hooks/useCurrentUser';
import PosterImage from '../PosterImage/PosterImage';
import './CatalogForYou.css';

/**
 * Строка «Для вас» в каталоге: первые 6 персональных рекомендаций отдельным
 * горизонтальным рядом над сеткой.
 *
 * Не мешает фильтрам: это отдельный блок, который исчезает целиком, если
 * рекомендаций нет, — пустого заголовка над каталогом не остаётся.
 */
function CatalogForYou() {
  const { isAuthenticated, isLoading: authLoading } = useCurrentUser();

  const recQuery = useQuery({
    queryKey: queryKeys.recommendations,
    queryFn: () => fetchRecommendations({ limit: 6 }),
    // Пока /auth/me не ответил — не гадаем: гость не должен увидеть 401-ошибку.
    enabled: isAuthenticated,
    staleTime: 5 * 60_000,
    retry: false
  });

  if (authLoading || !isAuthenticated || recQuery.isError) return null;

  const items = recQuery.data?.items ?? [];

  if (recQuery.isSuccess && items.length === 0) return null;

  return (
    <section className="foryou-block" aria-label="Рекомендации для вас">
      <div className="foryou-head">
        <h2 className="foryou-title">Для вас</h2>
        <Link to="/recommendations" className="foryou-more">вся подборка</Link>
      </div>

      <ul className="foryou-row">
        {recQuery.isPending
          ? Array.from({ length: 6 }).map((_, index) => (
            <li key={`skeleton-${index}`} className="foryou-item">
              <span className="foryou-skeleton" />
            </li>
          ))
          : items.map((item) => (
            <li key={item.filmId} className="foryou-item">
              <Link to={`/film/${item.filmId}`} className="foryou-card">
                <span className="foryou-poster">
                  <PosterImage
                    poster={item.posterPath}
                    posterColor={item.posterColor}
                    alt={item.title}
                    size="w185"
                    sizes="(max-width: 720px) 38vw, 150px"
                  />
                </span>
                <span className="foryou-body">
                  <span className="foryou-name">{item.title}</span>
                  <span className="foryou-year">{item.year || '—'}</span>
                </span>
              </Link>
            </li>
          ))}
      </ul>
    </section>
  );
}

export default CatalogForYou;
