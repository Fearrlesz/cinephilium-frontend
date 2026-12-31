import React from 'react';
import { Link } from 'react-router-dom';
import PosterImage from '../../components/PosterImage/PosterImage';
import { getGrade } from '../../utils/scoring';
import {
  displayWord,
  formatCount,
  formatHours,
  formatReviewDate,
  formatScore,
  formatShare,
  formatSigned,
  pluralRu
} from './yearReviewUtils';

const ROLE_LABELS = {
  director: 'режиссёр',
  actor: 'актёр'
};

function pluralRatings(count) {
  return `${formatCount(count)} ${pluralRu(count, 'оценка', 'оценки', 'оценок')}`;
}

function pluralFilms(count) {
  return `${formatCount(count)} ${pluralRu(count, 'фильм', 'фильма', 'фильмов')}`;
}

function pluralViews(count) {
  return `${formatCount(count)} ${pluralRu(count, 'просмотр', 'просмотра', 'просмотров')}`;
}

function FilmLink({ film, className = '' }) {
  if (!film?.filmId) return <span className={className}>{film?.title || 'Без названия'}</span>;
  return (
    <Link to={`/film/${film.filmId}`} className={`yr-film-link${className ? ` ${className}` : ''}`}>
      {film.title || 'Без названия'}
    </Link>
  );
}

function FilmPoster({ film, size = 'md' }) {
  if (!film) return null;
  const inner = (
    <PosterImage
      poster={film.posterPath}
      alt={film.title ? `Постер фильма «${film.title}»` : 'Постер фильма'}
      size="w342"
      sizes="(max-width: 620px) 34vw, 180px"
    />
  );
  const className = `yr-poster yr-poster--${size}`;
  if (!film.filmId) return <span className={className}>{inner}</span>;
  return (
    <Link to={`/film/${film.filmId}`} className={className} aria-label={film.title || 'Фильм'}>
      {inner}
    </Link>
  );
}

function FilmMeta({ film }) {
  const parts = [];
  if (film?.year) parts.push(film.year);
  const genres = Array.isArray(film?.genres) ? film.genres.filter(Boolean) : [];
  if (genres.length) parts.push(genres.slice(0, 3).join(' · '));
  if (!parts.length) return null;
  return <p className="yr-film-meta">{parts.join(' · ')}</p>;
}

function isNumber(value) {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
}

function FilmScores({ film, compact = false }) {
  if (!film) return null;
  const hasCombined = isNumber(film.combinedScore);
  const hasTechnical = isNumber(film.technicalScore);
  const hasVibe = isNumber(film.vibe);
  if (!hasCombined && !hasTechnical && !hasVibe) return null;
  return (
    <dl className={`yr-film-scores${compact ? ' yr-film-scores--compact' : ''}`}>
      {hasCombined && (
        <div className="yr-film-score yr-film-score--main">
          <dt>балл</dt>
          <dd>{formatScore(film.combinedScore)}</dd>
        </div>
      )}
      {hasTechnical && (
        <div className="yr-film-score">
          <dt>техника</dt>
          <dd>{formatScore(film.technicalScore)}</dd>
        </div>
      )}
      {hasVibe && (
        <div className="yr-film-score">
          <dt>вайб</dt>
          <dd>{formatScore(film.vibe)}</dd>
        </div>
      )}
    </dl>
  );
}

function FilmRow({ film, rank, highlight = false }) {
  if (!film) return null;
  const grade = getGrade(film.combinedScore);
  return (
    <li className={`yr-top-row${highlight ? ' yr-top-row--podium' : ''}`}>
      {rank != null && (
        <span className="yr-top-rank" aria-label={`Место ${rank}`}>
          {String(rank).padStart(2, '0')}
        </span>
      )}
      <FilmPoster film={film} size="sm" />
      <div className="yr-top-main">
        <FilmLink film={film} className="yr-top-title" />
        <FilmMeta film={film} />
        <p className="yr-top-sub">
          техника {formatScore(film.technicalScore)} · вайб {formatScore(film.vibe)}
        </p>
      </div>
      <div className="yr-top-score">
        <span className="yr-top-value">{formatScore(film.combinedScore)}</span>
        {grade && (
          <span className="yr-grade" style={{ color: grade.color }} title={grade.label}>
            {grade.letter}
          </span>
        )}
      </div>
    </li>
  );
}

function NumbersSection({ snapshot }) {
  const numbers = snapshot.numbers || {};
  const percentile = snapshot.activity?.percentile;
  const usersCount = Number(snapshot.activity?.usersCount) || 0;
  const coverage = Number(numbers.runtimeCoveragePercent);
  const hasCoverage = Number.isFinite(coverage);
  const viewsNoteParts = [];
  if (Number(numbers.watches) > 0) {
    viewsNoteParts.push(`${formatCount(numbers.watches)} в дневнике`);
  }
  if (Number(numbers.impliedViews) > 0) {
    viewsNoteParts.push(`${formatCount(numbers.impliedViews)} по оценкам`);
  }

  const cards = [
    {
      key: 'films',
      label: 'фильмов',
      value: formatCount(numbers.films),
      note: pluralFilms(numbers.films)
    },
    {
      key: 'ratings',
      label: 'полных оценок',
      value: formatCount(numbers.fullRatings),
      note: 'за календарный год'
    },
    {
      key: 'views',
      label: 'просмотров',
      value: formatCount(numbers.views),
      note: viewsNoteParts.join(' · ') || 'с учётом повторных'
    },
    {
      key: 'hours',
      label: 'времени в кино',
      value: formatHours(numbers.hours),
      note: numbers.hours == null
        ? 'хронометраж неизвестен'
        : `≈ по ${pluralViews(numbers.runtimeKnownViews)}`
    }
  ];

  return (
    <section className="yr-section" aria-labelledby="yr-numbers-title">
      <div className="yr-section-head">
        <p className="yr-kicker">Год в цифрах</p>
        <h2 className="yr-section-title" id="yr-numbers-title">
          {snapshot.year} год
        </h2>
      </div>

      <dl className="yr-numbers">
        {cards.map(card => (
          <div className="yr-number" key={card.key}>
            <dt className="yr-number-label">{card.label}</dt>
            <dd className="yr-number-value">{card.value}</dd>
            <dd className="yr-number-note">{card.note}</dd>
          </div>
        ))}
      </dl>

      <div className="yr-numbers-foot">
        {numbers.hours != null ? (
          <p className="yr-coverage">
            Часы всегда приблизительные: хронометраж известен для{' '}
            <strong>{hasCoverage ? `${coverage}%` : 'части'}</strong> просмотров.
            {Number(numbers.runtimeUnknownViews) > 0 && (
              <> Без длительности осталось {pluralViews(numbers.runtimeUnknownViews)}.</>
            )}
          </p>
        ) : (
          <p className="yr-coverage">
            Ни у одного просмотра не известна длительность — часы не считаем,
            но фильмы и просмотры в цифрах остаются.
          </p>
        )}

        {percentile?.shown ? (
          <p className="yr-activity">
            Вы в верхних <strong>{percentile.topPercent}%</strong> по числу полных
            оценок среди {formatCount(usersCount || percentile.users)} участников года.
          </p>
        ) : usersCount > 0 && usersCount < 100 ? (
          <p className="yr-activity yr-activity--muted">
            Пока {formatCount(usersCount)} {pluralRu(usersCount, 'участник', 'участника', 'участников')} с
            полными оценками за год — персентиль появится, когда наберётся 100.
          </p>
        ) : null}
      </div>
    </section>
  );
}

function FilmOfYearSection({ snapshot }) {
  const film = snapshot.filmOfYear;
  if (!film) return null;
  const grade = getGrade(film.combinedScore);

  return (
    <section className="yr-section" aria-labelledby="yr-film-title">
      <div className="yr-section-head">
        <p className="yr-kicker">Фильм года</p>
        <h2 className="yr-section-title" id="yr-film-title">
          Главная вершина
        </h2>
      </div>

      <article className="yr-film-hero">
        <FilmPoster film={film} size="lg" />
        <div className="yr-film-hero-body">
          <FilmLink film={film} className="yr-film-hero-title" />
          <FilmMeta film={film} />
          <div className="yr-film-hero-score">
            <span className="yr-film-hero-value">{formatScore(film.combinedScore)}</span>
            <span className="yr-film-hero-outof">/100</span>
            {grade && (
              <span className="yr-grade yr-grade--lg" style={{ color: grade.color }}>
                {grade.letter} · {grade.label}
              </span>
            )}
          </div>
          <FilmScores film={film} />
          {film.fullRatedAt && (
            <p className="yr-hero-date">
              Полная оценка — {formatReviewDate(film.fullRatedAt)}
            </p>
          )}
        </div>
      </article>
    </section>
  );
}

function TopFilmsSection({ snapshot }) {
  const topFilms = Array.isArray(snapshot.topFilms) ? snapshot.topFilms : [];
  if (topFilms.length === 0) return null;

  return (
    <section className="yr-section" aria-labelledby="yr-top-title">
      <div className="yr-section-head">
        <p className="yr-kicker">Три вершины и топ-5</p>
        <h2 className="yr-section-title" id="yr-top-title">
          Что держало год
        </h2>
      </div>
      <ol className="yr-toplist">
        {topFilms.map((film, index) => (
          <FilmRow key={film.filmId || `${film.title}-${index}`} film={film} rank={index + 1} highlight={index < 3} />
        ))}
      </ol>
    </section>
  );
}

function BarsList({ rows, max, renderLabel, renderValue }) {
  if (!rows?.length) return null;
  const maxValue = Math.max(Number(max) || 0, 1);
  return (
    <ul className="yr-bars">
      {rows.map((row, index) => {
        const count = Number(row.count) || 0;
        const width = Math.max(4, Math.round((count / maxValue) * 100));
        return (
          <li className="yr-bar-row" key={row.key || `${row.label}-${index}`}>
            <span className="yr-bar-label">{renderLabel(row)}</span>
            <span className="yr-bar-track" aria-hidden="true">
              <span className="yr-bar-fill" style={{ width: `${width}%` }} />
            </span>
            <span className="yr-bar-value">{renderValue(row)}</span>
          </li>
        );
      })}
    </ul>
  );
}

function TasteBaseSection({ snapshot }) {
  const genre = snapshot.genreOfYear;
  const people = Array.isArray(snapshot.people) ? snapshot.people : [];
  const era = snapshot.era;
  if (!genre && people.length === 0 && !era?.top) return null;

  const genreRunners = [];
  if (genre) genreRunners.push({ genre: genre.genre, count: genre.count, key: 'lead' });
  for (const runner of genre?.runnersUp || []) {
    genreRunners.push({ genre: runner.genre, count: runner.count, key: runner.genre });
  }
  const maxGenre = Math.max(...genreRunners.map(item => Number(item.count) || 0), 1);
  const maxPerson = Math.max(...people.map(item => Number(item.count) || 0), 1);
  const decades = Array.isArray(era?.decades) ? era.decades : [];
  const maxDecade = Math.max(...decades.map(item => Number(item.count) || 0), 1);

  return (
    <section className="yr-section" aria-labelledby="yr-base-title">
      <div className="yr-section-head">
        <p className="yr-kicker">Вкус года</p>
        <h2 className="yr-section-title" id="yr-base-title">
          Жанр, люди и эпоха
        </h2>
      </div>

      <div className="yr-base-grid">
        {genre && (
          <article className="yr-card yr-card--genre">
            <p className="yr-card-label">Жанр года</p>
            <h3 className="yr-card-title">{genre.genre}</h3>
            <p className="yr-card-sub">
              {pluralRatings(genre.count)} · средний балл {formatScore(genre.averageCombined)} ·{' '}
              {formatShare(genre.share)} года
            </p>
            <div className="yr-card-bars">
              <BarsList
                rows={genreRunners}
                max={maxGenre}
                renderLabel={row => row.genre}
                renderValue={row => formatCount(row.count)}
              />
            </div>
          </article>
        )}

        {people.length > 0 && (
          <article className="yr-card yr-card--people">
            <p className="yr-card-label">Люди года</p>
            <h3 className="yr-card-title">С кем год звучал</h3>
            <BarsList
              rows={people.map(person => ({
                ...person,
                label: person.name,
                key: person.key || `${person.name}-${person.role}`
              }))}
              max={maxPerson}
              renderLabel={row => (
                <>
                  <span className="yr-bar-name">{row.name}</span>
                  <span className="yr-bar-role">
                    {ROLE_LABELS[row.role] || row.role} · {formatCount(row.count)}
                  </span>
                </>
              )}
              renderValue={row => formatScore(row.averageCombined)}
            />
          </article>
        )}

        {era?.top && (
          <article className="yr-card yr-card--era">
            <p className="yr-card-label">Эпоха года</p>
            <h3 className="yr-card-title">{era.top.label}</h3>
            <p className="yr-card-sub">
              {pluralFilms(era.top.count)} · {formatShare(era.top.share)} оценок
            </p>
            <div className="yr-card-bars">
              <BarsList
                rows={decades.map(decade => ({
                  ...decade,
                  label: decade.label,
                  key: String(decade.decade)
                }))}
                max={maxDecade}
                renderLabel={row => row.label}
                renderValue={row => formatCount(row.count)}
              />
            </div>
          </article>
        )}
      </div>
    </section>
  );
}

function DeepCard({ kicker, title, children }) {
  return (
    <article className="yr-deep-card">
      <div className="yr-deep-head">
        <p className="yr-card-label">{kicker}</p>
        <h3 className="yr-deep-title">{title}</h3>
      </div>
      {children}
    </article>
  );
}

function DeepFilmHead({ film }) {
  if (!film) return null;
  return (
    <div className="yr-deep-film">
      <FilmPoster film={film} size="xs" />
      <div className="yr-deep-film-body">
        <FilmLink film={film} className="yr-deep-film-title" />
        <FilmMeta film={film} />
      </div>
      <span className="yr-deep-film-score">{formatScore(film.combinedScore)}</span>
    </div>
  );
}

function DeepCategoriesSection({ snapshot }) {
  const categories = snapshot.categories || {};
  const {
    exception,
    director,
    twoLanguages,
    axis,
    loveForgives
  } = categories;

  const hasAny = exception || director || twoLanguages || axis || loveForgives;
  if (!hasAny) return null;

  return (
    <section className="yr-section" aria-labelledby="yr-deep-title">
      <div className="yr-section-head">
        <p className="yr-kicker">Глубже цифр</p>
        <h2 className="yr-section-title" id="yr-deep-title">
          Пять неожиданных углов
        </h2>
        <p className="yr-section-sub">
          Категории, которые не повторяют карту вкуса, а показывают, как именно
          сложился этот год.
        </p>
      </div>

      <div className="yr-deep-grid">
        {exception && (
          <DeepCard kicker="Исключение из правила" title="Лучшее вне главного жанра">
            <p className="yr-deep-note">
              Вне жанра «{exception.ruleGenre}» — {formatSigned(exception.deltaFromRuleAverage)} к
              средней оценке этого жанра.
            </p>
            <DeepFilmHead film={exception.film} />
          </DeepCard>
        )}

        {director && (
          <DeepCard kicker="Режиссёр под микроскопом" title={director.director?.name || 'Режиссёр года'}>
            <p className="yr-deep-note">
              {pluralFilms(director.count)} за год · средний балл {formatScore(director.averageCombined)}
            </p>
            {Array.isArray(director.films) && director.films.length > 0 && (
              <ol className="yr-mini-list">
                {director.films.map((film, index) => (
                  <li key={film.filmId || `${film.title}-${index}`} className="yr-mini-row">
                    <FilmLink film={film} />
                    <span className="yr-mini-score">{formatScore(film.combinedScore)}</span>
                  </li>
                ))}
              </ol>
            )}
          </DeepCard>
        )}

        {twoLanguages && (
          <DeepCard kicker="На двух языках с залом" title="Где вы разошлись с залом">
            <p className="yr-deep-note">
              Ваша оценка {twoLanguages.direction === 'above' ? 'выше' : 'ниже'} зала на{' '}
              <strong>{formatScore(Math.abs(Number(twoLanguages.delta) || 0))}</strong> балла.
            </p>
            <DeepFilmHead film={twoLanguages.film} />
            <dl className="yr-deep-facts">
              <div>
                <dt>вы</dt>
                <dd>{formatScore(twoLanguages.userScore)}</dd>
              </div>
              <div>
                <dt>зал</dt>
                <dd>{formatScore(twoLanguages.audienceScore)}</dd>
              </div>
              <div>
                <dt>полных оценок зала</dt>
                <dd>{formatCount(twoLanguages.audienceCount)}</dd>
              </div>
            </dl>
          </DeepCard>
        )}

        {axis && (
          <DeepCard kicker="Ось года" title="Вокруг чего крутился год">
            <p className="yr-deep-note">
              {pluralViews(axis.watches)}
              {Number(axis.rewatches) > 0
                ? `, из них ${formatCount(axis.rewatches)} ${pluralRu(axis.rewatches, 'пересмотр', 'пересмотра', 'пересмотров')}`
                : ' — без пересмотров'}
            </p>
            <DeepFilmHead film={axis.film} />
          </DeepCard>
        )}

        {loveForgives && (
          <DeepCard kicker="Что прощает любовь" title="Вайб выше строгой техники">
            <p className="yr-deep-note">
              Вайб {formatScore(loveForgives.vibe)} против техники{' '}
              {formatScore(loveForgives.technicalTen)} из 10 — любовь прощает{' '}
              <strong>{formatScore(loveForgives.gap)}</strong> балла.
            </p>
            <DeepFilmHead film={loveForgives.film} />
          </DeepCard>
        )}
      </div>
    </section>
  );
}

function NoHeartSection({ snapshot }) {
  const noHeart = snapshot.noHeart;
  if (!noHeart) return null;
  const candidate = noHeart.candidate;
  const paradox = Boolean(noHeart.paradox || candidate?.paradox);

  return (
    <section className="yr-section" aria-labelledby="yr-noheart-title">
      <div className="yr-section-head">
        <p className="yr-kicker">Лучший фильм без сердечка</p>
        <h2 className="yr-section-title" id="yr-noheart-title">
          Тот, кого вы не отметили
        </h2>
      </div>

      {noHeart.state === 'all_liked' || !candidate ? (
        <div className="yr-noheart yr-noheart--empty">
          <p className="yr-noheart-lead">
            Сердечко стоит у каждого оценённого фильма года — нелюбимого не осталось.
          </p>
        </div>
      ) : (
        <div className="yr-noheart">
          <div className="yr-noheart-main">
            <DeepFilmHead film={candidate} />
            <p className="yr-noheart-note">
              {noHeart.state === 'liked_later' && noHeart.likedAt
                ? `Сердечко появилось позже — ${formatReviewDate(noHeart.likedAt)}`
                : 'Лучший по баллу фильм года, которому вы ещё не поставили сердечко.'}
            </p>
          </div>
          {paradox && (
            <p className="yr-paradox">
              Парадокс: вайб {formatScore(candidate.vibe)} при технике{' '}
              {formatScore(candidate.technicalScore)} — выше медианы полных оценок года.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function LetterSection({ word, note, noteQuote, noteVisible = true }) {
  const hasNote = typeof note === 'string' && note.trim() !== '';
  const hasQuote = typeof noteQuote === 'string' && noteQuote.trim() !== '';
  if (!noteVisible || (!hasNote && !hasQuote)) return null;

  return (
    <section className="yr-section yr-letter-section" aria-labelledby="yr-letter-title">
      <div className="yr-letter-word">
        <p className="yr-kicker">Слово года</p>
        <p className="yr-letter-word-value">{displayWord(word)}</p>
      </div>
      <div className="yr-letter-content">
        <p className="yr-kicker">После титров</p>
        <h2 className="yr-section-title yr-letter-title" id="yr-letter-title">
          Что осталось после финальных титров
        </h2>
        {hasQuote && (
          <blockquote className="yr-letter-quote">
            {noteQuote}
          </blockquote>
        )}
        {hasNote && (
          <div className="yr-letter-body">{note}</div>
        )}
      </div>
    </section>
  );
}

/**
 * Снимок «Итогов года». Один и тот же компонент рисует личную и публичную
 * страницу: разница только в видимости письма (её решает бэкенд) и в шапке.
 */
function YearReviewReport({
  snapshot,
  word,
  note,
  noteQuote,
  noteVisible = true
}) {
  if (!snapshot) return null;
  return (
    <div className="yr-report">
      <NumbersSection snapshot={snapshot} />
      <FilmOfYearSection snapshot={snapshot} />
      <TopFilmsSection snapshot={snapshot} />
      <TasteBaseSection snapshot={snapshot} />
      <DeepCategoriesSection snapshot={snapshot} />
      <NoHeartSection snapshot={snapshot} />
      <LetterSection
        word={word}
        note={note}
        noteQuote={noteQuote}
        noteVisible={noteVisible}
      />
    </div>
  );
}

export default YearReviewReport;
