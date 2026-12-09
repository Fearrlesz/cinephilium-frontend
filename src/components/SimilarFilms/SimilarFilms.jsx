import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchSimilarFilms } from '../../api/recommendations';
import { queryKeys } from '../../api/queryKeys';
import PosterImage from '../PosterImage/PosterImage';
import './SimilarFilms.css';

/**
 * «Похожее» на странице фильма.
 *
 * item-to-item подбор: бэкенд считает косинус по жанрам/людям/ключевым словам
 * и объясняет каждую карточку одной строкой («тот же режиссёр», «1990-е»).
 * Гость видит то же самое; авторизованному бэкенд вычитает уже оценённое и
 * просмотренное, поэтому блок не предлагает то, что вы только что посмотрели.
 *
 * Кэш 30 минут: похожесть фильма меняется только вместе с каталогом.
 */
function SimilarFilms({ filmId, limit = 12 }) {
  const similarQuery = useQuery({
    queryKey: queryKeys.filmSimilar(filmId),
    queryFn: () => fetchSimilarFilms(filmId, { limit }),
    staleTime: 30 * 60_000,
    retry: false,
    enabled: Boolean(filmId)
  });

  const items = similarQuery.data?.items ?? [];

  // Пусто или ошибка — блока нет вовсе. Пустая секция с заголовком хуже, чем
  // её отсутствие: страница фильма не должна выглядеть недостроенной.
  if (similarQuery.isError) return null;
  if (similarQuery.isSuccess && items.length === 0) return null;

  return (
    <section className="similar-block" aria-labelledby="similar-title">
      <div className="similar-head">
        <h2 className="similar-title" id="similar-title">Похожее</h2>
        <span className="similar-sub">по жанрам, людям и времени</span>
      </div>

      {similarQuery.isPending ? (
        <ul className="similar-grid" aria-hidden="true">
          {Array.from({ length: Math.min(limit, 6) }).map((_, index) => (
            <li key={index} className="similar-item">
              <span className="similar-skeleton" />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="similar-grid">
          {items.map((item) => {
            const film = item.film || {};
            const reason = Array.isArray(item.reasons) ? item.reasons[0] : '';
            return (
              <li key={film._id} className="similar-item">
                <Link to={`/film/${film._id}`} className="similar-card">
                  <span className="similar-poster">
                    <PosterImage
                      poster={film.posterPath}
                      posterColor={film.posterColor}
                      alt={film.title}
                      size="w342"
                      sizes="(max-width: 640px) 33vw, (max-width: 1100px) 22vw, 150px"
                    />
                  </span>
                  <span className="similar-body">
                    <span className="similar-name">{film.title}</span>
                    <span className="similar-year">
                      {film.year || '—'}
                      {Number.isFinite(film.averageCombined) ? ` · ${film.averageCombined.toFixed(1)}` : ''}
                    </span>
                    {reason && <span className="similar-reason" title={reason}>{reason}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default SimilarFilms;
