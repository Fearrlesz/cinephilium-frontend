import React from 'react';
import { Link } from 'react-router-dom';
import { listAuthor, listId, pluralFilms } from '../../utils/lists';
import ListBadge from '../ListBadge/ListBadge';
import './ListCard.css';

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
 * Карточка списка для каталога и вкладки профиля.
 *
 * displayCurator приходит с бэкенда готовым (куратор, если задан, иначе
 * владелец), поэтому здесь нет второй копии правила. Подпись показывает, кто
 * именно это: «Куратор» или «Автор».
 */
function ListCard({ list }) {
  if (!list) return null;

  const person = listAuthor(list);
  const personRole = list.curator ? 'Куратор' : 'Автор';
  const count = Number(list.itemsCount) || 0;
  const href = `/list/${listId(list)}`;

  return (
    <article className="list-card">
      <div className="list-card-head">
        <Link className="list-card-title" to={href}>
          {list.title}
        </Link>
        <div className="list-card-badges">
          {list.isOfficial && <ListBadge kind="official" />}
          {list.isFeatured && <ListBadge kind="featured" />}
          {!list.isPublic && <span className="list-card-badge">Приватный</span>}
        </div>
      </div>

      {list.description && <p className="list-card-desc">{list.description}</p>}

      <div className="list-card-foot">
        <div className="list-card-meta">
          <span className={`list-card-role${list.canEdit ? ' is-own' : ''}`}>
            {list.canEdit ? 'Мой список' : personRole}
          </span>
          <PersonMark person={person} />
          <span className="list-card-count">
            {count} {pluralFilms(count)}
          </span>
        </div>
        <Link className="list-card-open" to={href} aria-label={`Открыть список «${list.title || ''}»`}>
          Открыть <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}

export default ListCard;
