import React from 'react';
import './ListBadge.css';

const LABELS = {
  official: 'От редакции',
  featured: 'Выбор редакции'
};

const MARKS = {
  official: '✦',
  featured: '★'
};

/**
 * Статусная плашка списка.
 *
 * «От редакции» и «Выбор редакции» — разные вещи, поэтому у них разный
 * акцент: тёплое золото у официального списка команды и холодная лазурь
 * у отметки лучших подборок сообщества. Плашка общая для каталога,
 * страницы списка, главной и сайдбара фильма, чтобы один и тот же статус
 * не выглядел по-разному в разных местах.
 */
function ListBadge({ kind = 'official', className = '' }) {
  const label = LABELS[kind] || LABELS.official;

  return (
    <span className={`list-flag list-flag--${kind}${className ? ` ${className}` : ''}`}>
      <span className="list-flag-mark" aria-hidden="true">
        {MARKS[kind] || MARKS.official}
      </span>
      {label}
    </span>
  );
}

export default ListBadge;
