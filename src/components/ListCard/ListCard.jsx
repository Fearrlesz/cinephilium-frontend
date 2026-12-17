import React from 'react';
import { Link } from 'react-router-dom';
import { listAuthor, listId, pluralFilms } from '../../utils/lists';
import { posterColorStyle } from '../../utils/posterUrl';
import PosterImage from '../PosterImage/PosterImage';
import ListBadge from '../ListBadge/ListBadge';
import './ListCard.css';

// Галерея карточки: всегда четыре слота, даже если в списке меньше фильмов.
// Пустые слоты держат сетку ровной, а первые постеры постепенно темнеют.
const GALLERY_SLOTS = 4;

function PersonMark({ person }) {
  if (!person) return null;
  const name = person.nickname || 'Участник';
  return (
    <span className="list-card-person">
      <span className="list-card-person-avatar" aria-hidden="true">
        {person.avatar
          ? <img src={person.avatar} alt="" loading="lazy" />
          : (name[0] || '?').toUpperCase()}
      </span>
      <span className="list-card-person-name">{name}</span>
    </span>
  );
}

/**
 * Карточка списка для каталога, главной, редакции и вкладки профиля.
 *
 * displayCurator приходит с бэкенда готовым (куратор, если задан, иначе
 * владелец), поэтому здесь нет второй копии правила. Подпись показывает, кто
 * именно это: «Куратор» или «Автор».
 *
 * previewPosters — первые четыре фильма списка по порядку позиций. Они
 * рисуются лентой постеров с нарастающим затемнением; для старого кэша без
 * поля остаются четыре пустых слота.
 *
 * onAdd — необязательное действие «добавить фильм» (каталог своих списков):
 * кнопка живёт в подвале карточки рядом с «Открыть».
 */
function ListCard({ list, onAdd }) {
  if (!list) return null;

  const person = listAuthor(list);
  const personRole = list.curator ? 'Куратор' : 'Автор';
  const count = Number(list.itemsCount) || 0;
  const href = `/list/${listId(list)}`;
  const previews = (Array.isArray(list.previewPosters) ? list.previewPosters : [])
    .filter(item => item && (item.posterPath || item.title))
    .slice(0, GALLERY_SLOTS);
  const hasBadges = Boolean(list.isOfficial || list.isFeatured || !list.isPublic);

  return (
    <article className="list-card">
      <Link
        to={href}
        className="list-card-gallery"
        aria-label={`Открыть список «${list.title || ''}»`}
      >
        <span className="list-card-gallery-track" aria-hidden="true">
          {Array.from({ length: GALLERY_SLOTS }, (_, index) => {
            const film = previews[index] || null;
            return (
              <span
                key={film?.filmId || `empty-${index}`}
                className={`list-card-poster${film ? '' : ' is-empty'}`}
                data-slot={index}
                style={film?.posterColor ? posterColorStyle(film.posterColor) : undefined}
              >
                {film?.posterPath ? (
                  <PosterImage
                    poster={film.posterPath}
                    posterColor={film.posterColor}
                    alt=""
                    size="w342"
                    sizes="(max-width: 640px) 46vw, 240px"
                    width={300}
                    height={450}
                  />
                ) : film ? (
                  <span className="list-card-poster-title">{film.title || 'Фильм'}</span>
                ) : null}
                <span className="list-card-poster-shade" />
              </span>
            );
          })}
        </span>

        <span className="list-card-gallery-fade" aria-hidden="true" />

        {hasBadges && (
          <span className="list-card-badges">
            {list.isOfficial && <ListBadge kind="official" />}
            {list.isFeatured && <ListBadge kind="featured" />}
            {!list.isPublic && <span className="list-card-badge">Приватный</span>}
          </span>
        )}

        <span className="list-card-gallery-count">
          {count} {pluralFilms(count)}
        </span>
      </Link>

      <div className="list-card-body">
        <div className="list-card-head">
          <Link className="list-card-title" to={href}>
            {list.title}
          </Link>
        </div>

        {list.description && <p className="list-card-desc">{list.description}</p>}

        <div className="list-card-foot">
          <div className="list-card-meta">
            <span className={`list-card-role${list.canEdit ? ' is-own' : ''}`}>
              {list.canEdit ? 'Мой список' : personRole}
            </span>
            <PersonMark person={person} />
          </div>
          <div className="list-card-actions">
            {onAdd && (
              <button
                type="button"
                className="list-card-add"
                onClick={() => onAdd(list)}
                aria-label={`Добавить фильмы в список «${list.title || ''}»`}
              >
                <span aria-hidden="true">+</span> Фильм
              </button>
            )}
            <Link
              className="list-card-open"
              to={href}
              aria-label={`Открыть список «${list.title || ''}»`}
            >
              Открыть <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

export default ListCard;
