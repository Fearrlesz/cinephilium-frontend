import React from 'react';
import { Link } from 'react-router-dom';
import PersonAvatar from '../../../../components/PersonAvatar/PersonAvatar';
import { splitCredits, groupCrewByDepartment, jobLabel } from '../../../../utils/credits';
import './Credits.css';

// Порядок отделов в «Съёмочной группе»: сначала режиссёры и продюсеры,
// затем остальные. Композитор и прочие не должны оказываться выше ключевых
// участников только потому, что так пришёл порядок из TMDB.
const DEPARTMENT_PRIORITY = {
  Directing: 0,
  Production: 1,
  Writing: 2,
  Camera: 3,
  Editing: 4,
  Art: 5,
  Sound: 6,
  'Visual Effects': 7,
  Lighting: 8,
  'Costume & Make-Up': 9,
  Crew: 10
};

function departmentRank(group) {
  const rank = DEPARTMENT_PRIORITY[group.key];
  return rank === undefined ? 50 : rank;
}

// «В ролях» и «Съёмочная группа». Секции появляются только при наличии
// credits: у старых фильмов их нет, и страница должна выглядеть как раньше.
// Ссылка строится по id (personId после P8, tmdbPersonId до него); если id
// нет — имя остаётся текстом, а не битой ссылкой.
function PersonName({ credit, className }) {
  if (!credit.id) return <span className={className}>{credit.name}</span>;
  return (
    <Link className={className} to={`/person/${credit.id}`}>
      {credit.name}
    </Link>
  );
}

/**
 * Один человек может прийти несколькими credit-записями (разные должности
 * в одном отделе, повторы из TMDB). Склеиваем их по personId/имени, чтобы
 * в списке не было одинаковых строк, а должности показывались одной записью.
 */
function dedupeCredits(credits) {
  const order = [];
  const byPerson = new Map();

  credits.forEach(credit => {
    const key = credit.id || `name:${credit.name}`;
    const existing = byPerson.get(key);

    if (!existing) {
      const entry = { ...credit, jobs: credit.job ? [credit.job] : [] };
      byPerson.set(key, entry);
      order.push(entry);
      return;
    }

    if (credit.job && !existing.jobs.includes(credit.job)) {
      existing.jobs.push(credit.job);
    }
    if (!existing.profilePath && credit.profilePath) {
      existing.profilePath = credit.profilePath;
    }
  });

  return order;
}

function CastCard({ credit }) {
  const body = (
    <>
      <PersonAvatar path={credit.profilePath} name={credit.name} size={76} />
      <span className="cast-name">{credit.name}</span>
      {credit.character && (
        <span className="cast-role" title={credit.character}>{credit.character}</span>
      )}
    </>
  );

  if (!credit.id) return <div className="cast-card">{body}</div>;

  return (
    <Link className="cast-card" to={`/person/${credit.id}`}>
      {body}
    </Link>
  );
}

function Credits({ film }) {
  const { cast, crew } = splitCredits(film.credits);

  if (cast.length === 0 && crew.length === 0) return null;

  const castList = dedupeCredits(cast);
  const crewGroups = groupCrewByDepartment(crew)
    .map(group => ({ ...group, credits: dedupeCredits(group.credits) }))
    .filter(group => group.credits.length > 0)
    .sort((a, b) => departmentRank(a) - departmentRank(b));

  return (
    <div className="film-credits">
      {castList.length > 0 && (
        <section className="credits-block" aria-labelledby="credits-cast-title">
          <h2 className="h-section credits-title" id="credits-cast-title">В ролях</h2>
          <div className="cast-strip">
            {castList.map((credit, index) => (
              <CastCard credit={credit} key={`${credit.id || credit.name}-${index}`} />
            ))}
          </div>
        </section>
      )}

      {crewGroups.length > 0 && (
        <section className="credits-block" aria-labelledby="credits-crew-title">
          <h2 className="h-section credits-title" id="credits-crew-title">Съёмочная группа</h2>
          {crewGroups.map(group => (
            <div className="crew-group" key={group.key || 'unknown'}>
              <h3 className="crew-dept">{group.label}</h3>
              <div className="crew-list">
                {group.credits.map((credit, index) => (
                  <div className="crew-person" key={`${credit.id || credit.name}-${index}`}>
                    <PersonAvatar path={credit.profilePath} name={credit.name} size={40} />
                    <span className="crew-text">
                      <PersonName credit={credit} className="crew-name" />
                      {credit.jobs.length > 0 && (
                        <span className="crew-job">
                          {credit.jobs.map(jobLabel).join(' · ')}
                        </span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

export default Credits;
