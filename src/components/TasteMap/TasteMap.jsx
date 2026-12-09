import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchProfileSummary } from '../../api/recommendations';
import { queryKeys } from '../../api/queryKeys';
import './TasteMap.css';

const ROLE_WORDS = { director: 'режиссёр', actor: 'актёр' };

/**
 * «Карта вкуса» — агрегаты собственных оценок, без графиков и библиотек.
 *
 * Показывается только владельцу профиля (эндпоинт авторизованный) и только
 * когда набралось достаточно оценок: на трёх фильмах «топ жанров» врёт сильнее,
 * чем молчит. До порога — честный прогресс.
 */
function TasteMap({ enabled = true }) {
  const summaryQuery = useQuery({
    queryKey: queryKeys.profileSummary,
    queryFn: fetchProfileSummary,
    enabled,
    staleTime: 5 * 60_000,
    retry: false
  });

  const summary = summaryQuery.data;

  // Ошибку карты не показываем: профиль важнее, а карта — украшение.
  if (summaryQuery.isError) return null;

  if (summaryQuery.isPending) {
    return (
      <section className="taste-block" aria-label="Карта вкуса">
        <div className="taste-head">
          <h2 className="taste-title">Карта вкуса</h2>
          <span className="taste-sub">считаем по вашим оценкам</span>
        </div>
        <div className="taste-skeleton">
          <span /><span /><span />
        </div>
      </section>
    );
  }

  if (!summary) return null;

  const count = summary.ratingsCount || 0;
  const threshold = summary.minRatings || 10;

  if (count < threshold) {
    const left = summary.remainingForPersonal ?? Math.max(threshold - count, 0);
    const percent = Math.min(Math.round((count / threshold) * 100), 100);
    return (
      <section className="taste-block" aria-label="Карта вкуса">
        <div className="taste-head">
          <h2 className="taste-title">Карта вкуса</h2>
          <span className="taste-sub">персональные рекомендации — с {threshold} оценок</span>
        </div>
        <p className="taste-progress-text">
          Осталось <strong>{left}</strong>{' '}
          {left === 1 ? 'оценка' : left >= 2 && left <= 4 ? 'оценки' : 'оценок'} до персональных
          рекомендаций.
        </p>
        <div
          className="taste-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={threshold}
          aria-valuenow={count}
          aria-label={`Оценено ${count} из ${threshold}`}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
      </section>
    );
  }

  const genres = summary.genres || [];
  const people = summary.people || [];
  const decades = summary.decades || [];
  const maxGenre = Math.max(...genres.map((entry) => entry.count), 1);
  const maxPerson = Math.max(...people.map((entry) => entry.count), 1);
  const maxDecade = Math.max(...decades.map((entry) => entry.count), 1);

  return (
    <section className="taste-block" aria-label="Карта вкуса">
      <div className="taste-head">
        <h2 className="taste-title">Карта вкуса</h2>
        <span className="taste-sub">
          {summary.ratingsCount} {summary.ratingsCount === 1 ? 'оценка' : 'оценок'}
          {Number.isFinite(summary.averageScore) ? ` · средний балл ${summary.averageScore.toFixed(1)}` : ''}
        </span>
      </div>

      <div className="taste-columns">
        <div className="taste-column">
          <h3 className="taste-column-title">Жанры</h3>
          <ul className="taste-bars">
            {genres.map((entry) => (
              <li key={`genre-${entry.genre}`} className="taste-bar-row">
                <span className="taste-bar-label">{entry.genre}</span>
                <span className="taste-bar-track">
                  <span style={{ width: `${Math.round((entry.count / maxGenre) * 100)}%` }} />
                </span>
                <span className="taste-bar-value">{entry.count}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="taste-column">
          <h3 className="taste-column-title">Люди</h3>
          <ul className="taste-bars">
            {people.map((entry) => (
              <li key={`person-${entry.name}`} className="taste-bar-row">
                <span className="taste-bar-label">
                  {entry.name}
                  <span className="taste-bar-role">{ROLE_WORDS[entry.role] || entry.role}</span>
                </span>
                <span className="taste-bar-track">
                  <span style={{ width: `${Math.round((entry.count / maxPerson) * 100)}%` }} />
                </span>
                <span className="taste-bar-value">{entry.count}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="taste-column">
          <h3 className="taste-column-title">Десятилетия</h3>
          <ul className="taste-bars">
            {decades.map((entry) => (
              <li key={`decade-${entry.decade}`} className="taste-bar-row">
                <span className="taste-bar-label">{entry.label}</span>
                <span className="taste-bar-track">
                  <span style={{ width: `${Math.round((entry.count / maxDecade) * 100)}%` }} />
                </span>
                <span className="taste-bar-value">{entry.count}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {(summary.generousGenre || summary.strictGenre) && (
        <p className="taste-footnote">
          {summary.generousGenre && (
            <>Щедрее всего — <strong>{summary.generousGenre.genre}</strong>{' '}
            (средняя {summary.generousGenre.averageVibe?.toFixed(1)}).</>
          )}{' '}
          {summary.strictGenre && (
            <>Строже всего — <strong>{summary.strictGenre.genre}</strong>{' '}
            (средняя {summary.strictGenre.averageVibe?.toFixed(1)}).</>
          )}
        </p>
      )}
    </section>
  );
}

export default TasteMap;
