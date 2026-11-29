import React from 'react';
import { Link } from 'react-router-dom';
import { getPosterUrl, handleImgError } from '../../utils/posterUrl';
import './Filmography.css';

// Общая сетка фильмографии для страниц персоны и студии: карточки в том же
// ритме, что каталог, но без фильтров и сортировок — здесь только список.
function Filmography({
  title = 'Фильмография',
  films,
  pagination,
  loading,
  error,
  loadingMore,
  onLoadMore,
  onRetry,
  emptyText = 'Фильмов пока нет'
}) {
  return (
    <section className="filmography" aria-busy={loading || loadingMore}>
      <div className="filmography-head">
        <h2 className="h-section">{title}</h2>
        {pagination && pagination.total > 0 && (
          <span className="filmography-count">{pagination.total}</span>
        )}
      </div>

      {loading && <p className="filmography-note">Загрузка фильмографии…</p>}

      {!loading && error && (
        <div className="filmography-note filmography-note--error">
          <p>{error}</p>
          {onRetry && (
            <button type="button" className="filmography-more" onClick={onRetry}>
              Повторить
            </button>
          )}
        </div>
      )}

      {!loading && !error && films.length === 0 && (
        <p className="filmography-note">{emptyText}</p>
      )}

      {films.length > 0 && (
        <div className="filmography-grid">
          {films.map(film => (
            <Link
              to={`/film/${film._id}`}
              className="filmography-card"
              key={film._id}
            >
              <div className="filmography-poster">
                <img
                  src={getPosterUrl(film.poster)}
                  alt={film.title}
                  loading="lazy"
                  onError={handleImgError}
                />
              </div>
              <p className="filmography-title">{film.title}</p>
              {film.year && <p className="filmography-meta">{film.year}</p>}
            </Link>
          ))}
        </div>
      )}

      {pagination && pagination.page < pagination.pages && (
        <button
          type="button"
          className="filmography-more"
          onClick={onLoadMore}
          disabled={loadingMore}
        >
          {loadingMore ? 'Загрузка…' : 'Показать ещё'}
        </button>
      )}
    </section>
  );
}

export default Filmography;
