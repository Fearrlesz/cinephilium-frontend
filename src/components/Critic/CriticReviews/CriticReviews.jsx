import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getPosterUrl, handleImgError, PLACEHOLDER } from '../../../utils/posterUrl';
import './CriticReviews.css';

export default function CriticReviews({ reviews, posters = {} }) {
  const [openId, setOpenId] = useState(null);

  return (
    <section className="critic-reviews">
      <h2>Рецензии</h2>

      {reviews.length === 0 ? (
        <p className="critic-reviews__empty">Пока пусто</p>
      ) : (
        <div className="critic-reviews__list">
          {reviews.map((rev) => {
            const open = openId === rev.id;
            const poster = posters[rev.filmId]
              ? getPosterUrl(posters[rev.filmId])
              : PLACEHOLDER;

            return (
              <article
                key={rev.id}
                className={`critic-reviews__item ${open ? 'open' : ''}`}
              >
                <div className="critic-reviews__header">
                  <Link
                    to={`/film/${rev.filmId}`}
                    className="critic-reviews__poster"
                    title={`Открыть «${rev.title}»`}
                  >
                    <img
                      src={poster}
                      alt={rev.title}
                      onError={handleImgError}
                      loading="lazy"
                    />
                  </Link>

                  <button
                    type="button"
                    id={`critic-review-toggle-${rev.id}`}
                    className="critic-reviews__headline-btn"
                    aria-expanded={open}
                    aria-controls={`critic-review-text-${rev.id}`}
                    onClick={() => setOpenId(open ? null : rev.id)}
                  >
                    <div className="critic-reviews__headline">
                      <h3>{rev.title}</h3>
                      {rev.meta && <p className="critic-reviews__meta">{rev.meta}</p>}
                    </div>
                    <span className="critic-reviews__toggle">{open ? '−' : '+'}</span>
                  </button>
                </div>

                {open && (
                  <div
                    className="critic-reviews__text"
                    id={`critic-review-text-${rev.id}`}
                    role="region"
                    aria-labelledby={`critic-review-toggle-${rev.id}`}
                  >
                    {rev.text.split('\n\n').map((p, i) => (
                      <p key={i}>{p}</p>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
