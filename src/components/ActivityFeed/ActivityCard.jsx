import { useState } from 'react';
import { Link } from 'react-router-dom';

import { getAvatarUrl, getPosterUrl, handleImgError } from '../../utils/posterUrl';

/**
 * Одна карточка ленты. Компонент намеренно ничего не знает о типах событий:
 * весь текст, метрика и ссылки приходят из activityModel.buildActivity(),
 * поэтому новый шаблон — это правка модели, а не ветка в JSX.
 */
function ActivityCard({ card, motionClass = '', isLeaving = false }) {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const showAvatar = Boolean(card.actor.avatar) && !avatarFailed;

  const actorInner = (
    <>
      <span className="af-avatar">
        <span className="af-avatar__initial" aria-hidden="true">{card.actor.initial}</span>
        {showAvatar && (
          <img
            src={getAvatarUrl(card.actor.avatar)}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setAvatarFailed(true)}
          />
        )}
      </span>
      <span className="af-card__nick">{card.actor.nickname}</span>
    </>
  );

  const filmTitle = card.filmTitle ? (
    <>
      {card.filmTitle}
      {card.year && <span className="af-card__year"> · {card.year}</span>}
    </>
  ) : null;

  return (
    <article
      className={`af-card${motionClass ? ` ${motionClass}` : ''}`}
      data-type={card.type}
      role="group"
      aria-roledescription="слайд"
      aria-label={card.slideLabel}
      aria-hidden={isLeaving ? 'true' : undefined}
      {...(isLeaving ? { inert: '' } : {})}
    >
      {/* Мышиный клик по пустому месту карточки ведёт туда же, куда CTA.
          Ссылка не входит в tab-порядок: клавиатурный путь — обычные ссылки. */}
      {card.href && (
        <Link className="af-card__cover" to={card.href} tabIndex={-1} aria-hidden="true" />
      )}

      <div className={`af-card__poster${card.posterKind === 'seal' ? ' af-card__poster--seal' : ''}`}>
        {card.posterKind === 'seal' ? (
          <>
            <span className="af-card__seal" aria-hidden="true">✦</span>
            <span className="af-card__seal-label">Достижение</span>
          </>
        ) : (
          <img
            src={getPosterUrl(card.posterPath, 'w342')}
            alt={card.filmTitle ? `Постер фильма «${card.filmTitle}»` : ''}
            loading="lazy"
            decoding="async"
            onError={handleImgError}
          />
        )}
      </div>

      <div className="af-card__body">
        <div className="af-card__top">
          {card.actor.profileHref ? (
            <Link className="af-card__actor af-card__link" to={card.actor.profileHref}>
              {actorInner}
            </Link>
          ) : (
            <span className="af-card__actor">{actorInner}</span>
          )}
          <time className="af-card__time" dateTime={card.createdAt || undefined}>
            {card.time}
          </time>
        </div>

        <p className="af-card__kicker">{card.kicker}</p>
        <h3 className="af-card__title">{card.title}</h3>

        {filmTitle && (
          card.filmHref ? (
            <Link className="af-card__film af-card__link" to={card.filmHref}>{filmTitle}</Link>
          ) : (
            <p className="af-card__film">{filmTitle}</p>
          )
        )}

        {card.note && <p className="af-card__note">{card.note}</p>}

        <div className="af-card__bottom">
          {card.metric && (
            <div className={`af-card__metric af-card__metric--${card.metric.kind}`}>
              <span
                className="af-card__metric-value"
                style={card.metric.kind === 'rating' ? { color: card.metric.grade.color } : undefined}
              >
                {card.metric.value}
              </span>
              {card.metric.unit && <span className="af-card__metric-unit">{card.metric.unit}</span>}
              {card.metric.grade && (
                <span
                  className="af-card__grade"
                  style={{ color: card.metric.grade.color, borderColor: card.metric.grade.color }}
                  title={card.metric.grade.label}
                >
                  {card.metric.grade.letter}
                </span>
              )}
            </div>
          )}

          {card.flag && <span className="af-card__flag">{card.flag}</span>}

          {card.ctaHref && (
            <Link className="af-card__cta af-card__link" to={card.ctaHref}>
              {card.cta}<span aria-hidden="true"> →</span>
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

export default ActivityCard;
