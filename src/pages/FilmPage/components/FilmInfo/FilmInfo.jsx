import React from 'react';
import { Link } from 'react-router-dom';
import { catalogYearHref } from '../../../../utils/catalogLinks';
import './FilmInfo.css';

function formatRuntime(value) {
  const minutes = Number(value);
  if (!Number.isFinite(minutes) || minutes <= 0) return '';

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${minutes} мин`;
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`;
}

/**
 * Информационный блок героя: название, режиссёр, синопсис и короткая мета.
 *
 * Жанры здесь больше не дублируются: они живут один раз — в сайдбаре,
 * кликабельными чипами. Под названием сразу идёт имя режиссёра без
 * служебной подписи — эта строка заменила прежнюю строку с годом.
 * Год и длительность перенесены ниже синопсиса, чтобы верх блока не
 * выглядел перегруженным.
 */
function FilmInfo({ film, directors = [], children }) {
  const runtime = formatRuntime(film.runtime);
  const metaItems = [];

  if (film.year) {
    metaItems.push(
      <Link className="hero-meta__link" to={catalogYearHref(film.year)}>
        {film.year}
      </Link>
    );
  }
  if (runtime) metaItems.push(<span>{runtime}</span>);

  return (
    <div className="hero-info">
      <h1 className="h1 hero-title">{film.title}</h1>

      {directors.length > 0 && (
        <p className="hero-director">
          {directors.map((person, index) => (
            <React.Fragment key={`${person.id || person.name}-${index}`}>
              {index > 0 && ', '}
              {person.id ? (
                <Link className="hero-director__link" to={`/person/${person.id}`}>
                  {person.name}
                </Link>
              ) : person.name}
            </React.Fragment>
          ))}
        </p>
      )}

      {film.description && (
        <p className="synopsis hero-synopsis">{film.description}</p>
      )}

      {metaItems.length > 0 && (
        <p className="hero-meta">
          {metaItems.map((item, index) => (
            <React.Fragment key={index}>
              {index > 0 && <span className="hero-meta__sep">·</span>}
              {item}
            </React.Fragment>
          ))}
        </p>
      )}

      {children}
    </div>
  );
}

export default FilmInfo;
