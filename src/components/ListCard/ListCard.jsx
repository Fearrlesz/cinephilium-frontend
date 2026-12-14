import React from 'react';
import { Link } from 'react-router-dom';
import './ListCard.css';

function plural(count, one, few, many) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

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

  const person = list.displayCurator || list.curator || list.owner;
  const personRole = list.curator ? 'Куратор' : 'Автор';
  const count = Number(list.itemsCount) || 0;

  return (
    <article className="list-card">
      <div className="list-card-head">
        <Link className="list-card-title" to={`/list/${list._id || list.id}`}>
          {list.title}
        </Link>
        <div className="list-card-badges">
          {list.isFeatured && <span className="list-card-badge list-card-badge--featured">Выбор редакции</span>}
          {!list.isPublic && <span className="list-card-badge">Приватный</span>}
        </div>
      </div>

      {list.description && <p className="list-card-desc">{list.description}</p>}

      <div className="list-card-meta">
        <span className="list-card-role">{personRole}</span>
        <PersonMark person={person} />
        <span className="list-card-count">
          {count} {plural(count, 'фильм', 'фильма', 'фильмов')}
        </span>
        {list.canEdit && <span className="list-card-edit">Можно редактировать</span>}
      </div>
    </article>
  );
}

export default ListCard;
