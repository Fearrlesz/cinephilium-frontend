import React from 'react';
import { Link } from 'react-router-dom';
import PersonAvatar from '../../../../components/PersonAvatar/PersonAvatar';
import { splitCredits, groupCrewByDepartment, jobLabel } from '../../../../utils/credits';
import './Credits.css';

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

  const crewGroups = groupCrewByDepartment(crew);

  return (
    <div className="film-credits">
      {cast.length > 0 && (
        <section className="credits-block" aria-labelledby="credits-cast-title">
          <h2 className="h-section credits-title" id="credits-cast-title">В ролях</h2>
          <div className="cast-strip">
            {cast.map((credit, index) => (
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
                  <div className="crew-person" key={`${credit.id || credit.name}-${credit.job}-${index}`}>
                    <PersonAvatar path={credit.profilePath} name={credit.name} size={34} />
                    <span className="crew-text">
                      <PersonName credit={credit} className="crew-name" />
                      {credit.job && <span className="crew-job">{jobLabel(credit.job)}</span>}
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
