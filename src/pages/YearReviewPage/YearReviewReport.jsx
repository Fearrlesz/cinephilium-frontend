import React, { useEffect, useRef, useState } from 'react';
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

function rarityLabel(count) {
  const n = Number(count) || 0;
  if (n >= 100) return 'единичный случай';
  if (n >= 50) return 'редчайший пользователь';
  if (n >= 35) return 'исключительно редкий пользователь';
  if (n >= 20) return 'очень редкий пользователь';
  return '';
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
      posterColor={film.posterColor}
      alt={film.title ? `Постер фильма «${film.title}»` : 'Постер фильма'}
      size="w342"
      sizes="(max-width: 620px) 34vw, 260px"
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

function filmKey(film) {
  if (!film) return '';
  if (film.filmId) return `id:${film.filmId}`;
  return `title:${film.title || ''}|${film.year ?? ''}`;
}

function uniqueFilms(films) {
  const seen = new Set();
  const list = [];
  for (const film of Array.isArray(films) ? films : []) {
    const key = filmKey(film);
    if (!film || !key || seen.has(key)) continue;
    seen.add(key);
    list.push(film);
  }
  return list;
}

function PosterStrip({ films, max = 5 }) {
  const list = uniqueFilms(films).slice(0, max);
  if (list.length === 0) return null;
  return (
    <ul className="yr-poster-strip">
      {list.map((film, index) => (
        <li
          className="yr-poster-tile"
          key={filmKey(film)}
          style={{ '--yr-tile-index': index }}
        >
          <FilmPoster film={film} size="tile" />
          <div className="yr-poster-tile-meta">
            <span className="yr-poster-tile-title">{film.title || 'Без названия'}</span>
            {isNumber(film.combinedScore) && (
              <span className="yr-poster-tile-score">{formatScore(film.combinedScore)}</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function PeoplePosterStrip({ people }) {
  // Каждому человеку подбираем его лучший фильм, который ещё не показан
  // другим: один и тот же постер не должен повторяться пять раз подряд.
  const used = new Set();
  const entries = [];
  for (const person of people) {
    const films = Array.isArray(person.films) ? person.films : [];
    const film = films.find(item => item && !used.has(filmKey(item)));
    if (!film) continue;
    used.add(filmKey(film));
    entries.push({ person, film });
  }
  if (entries.length === 0) return null;
  return (
    <ul className="yr-poster-strip">
      {entries.map(({ person, film }, index) => (
        <li
          className="yr-poster-tile"
          key={person.key || `${person.name}-${index}`}
          style={{ '--yr-tile-index': index }}
        >
          <FilmPoster film={film} size="tile" />
          <div className="yr-poster-tile-meta">
            <span className="yr-poster-tile-title">{person.name}</span>
            <span className="yr-poster-tile-sub">
              {ROLE_LABELS[person.role] || person.role} · {formatCount(person.count)}
            </span>
            <span className="yr-poster-tile-score">{formatScore(person.averageCombined)}</span>
          </div>
        </li>
      ))}
    </ul>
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

function AnimatedNumber({ value, format, round = true }) {
  const numeric = value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
  const target = numeric ? Number(value) : 0;
  const [current, setCurrent] = useState(numeric ? target : null);
  const ref = useRef(null);

  useEffect(() => {
    if (!numeric || target <= 0) return undefined;
    const node = ref.current;
    if (!node || typeof window === 'undefined') return undefined;
    if (typeof IntersectionObserver === 'undefined' || typeof requestAnimationFrame === 'undefined') {
      setCurrent(target);
      return undefined;
    }
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCurrent(target);
      return undefined;
    }

    let frame = null;
    let started = false;
    const run = () => {
      const duration = 1200;
      const start = performance.now();
      const tick = now => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        setCurrent(target * eased);
        if (progress < 1) {
          frame = requestAnimationFrame(tick);
        } else {
          setCurrent(target);
        }
      };
      frame = requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(entries => {
      if (!started && entries.some(entry => entry.isIntersecting)) {
        started = true;
        observer.disconnect();
        run();
      }
    }, { threshold: 0.35 });
    observer.observe(node);

    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [numeric, target]);

  if (!numeric) return <>{format(value)}</>;
  return <span ref={ref}>{format(round ? Math.round(current ?? target) : current ?? target)}</span>;
}

function FilmRow({ film, rank, highlight = false, delay = 0 }) {
  if (!film) return null;
  const grade = getGrade(film.combinedScore);
  return (
    <li
      className={`yr-top-row${highlight ? ' yr-top-row--podium' : ''}`}
      data-reveal
      style={{ '--yr-delay': `${delay}ms` }}
    >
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

function SceneHead({ index, kicker, title, id, children }) {
  return (
    <header className="yr-scene-head" data-reveal>
      <span className="yr-scene-num" aria-hidden="true">{index}</span>
      <p className="yr-kicker">{kicker}</p>
      <h2 className="yr-scene-title" id={id}>{title}</h2>
      {children}
    </header>
  );
}

function OpeningScene({ snapshot }) {
  const numbers = snapshot.numbers || {};
  const year = String(snapshot.year ?? '');
  const head = year.slice(0, 2);
  const tail = year.slice(2);

  return (
    <section
      className="yr-open"
      data-chapter
      data-chapter-index="00"
      data-chapter-label="Итоги года"
      aria-label={`Итоги ${year} года`}
    >
      <div className="yr-open-inner">
        <p className="yr-kicker" data-reveal>Итоги года</p>
        <p className="yr-open-year" aria-hidden="true" data-reveal style={{ '--yr-delay': '80ms' }}>
          <span className="yr-open-year-ghost">{head}</span>
          <span>{tail}</span>
        </p>
        <p className="yr-open-sub" data-reveal style={{ '--yr-delay': '160ms' }}>
          год в кино
        </p>
        <div className="yr-open-meta" data-reveal style={{ '--yr-delay': '240ms' }}>
          {isNumber(numbers.films) && <span>{pluralFilms(numbers.films)}</span>}
          {isNumber(numbers.fullRatings) && <span>{pluralRatings(numbers.fullRatings)}</span>}
        </div>
      </div>
      <div className="yr-scroll-cue" aria-hidden="true">
        <span className="yr-scroll-cue-line" />
        <span>Листайте</span>
      </div>
    </section>
  );
}

function NumbersSection({ snapshot }) {
  const numbers = snapshot.numbers || {};
  const percentile = snapshot.activity?.percentile;
  const usersCount = Number(snapshot.activity?.usersCount) || 0;
  const fullRatings = Number(snapshot.activity?.fullRatings ?? numbers.fullRatings) || 0;
  const rarity = rarityLabel(fullRatings);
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
      value: numbers.films,
      format: formatCount,
      note: pluralFilms(numbers.films)
    },
    {
      key: 'ratings',
      label: 'полных оценок',
      value: numbers.fullRatings,
      format: formatCount,
      note: 'за календарный год'
    },
    {
      key: 'views',
      label: 'просмотров',
      value: numbers.views,
      format: formatCount,
      note: viewsNoteParts.join(' · ') || 'с учётом повторных'
    },
    {
      key: 'hours',
      label: 'времени в кино',
      value: numbers.hours,
      format: formatHours,
      round: false,
      note: numbers.hours == null
        ? 'хронометраж неизвестен'
        : `≈ по ${pluralViews(numbers.runtimeKnownViews)}`
    }
  ];

  return (
    <section
      className="yr-scene yr-numbers-scene"
      data-chapter
      data-chapter-index="01"
      data-chapter-label="Год в цифрах"
      aria-labelledby="yr-numbers-title"
    >
      <SceneHead index="01" kicker="Год в цифрах" title={`${snapshot.year} год`} id="yr-numbers-title" />

      <dl className="yr-metrics">
        {cards.map((card, index) => (
          <div
            className="yr-metric"
            key={card.key}
            data-reveal
            style={{ '--yr-delay': `${index * 90}ms` }}
          >
            <dt className="yr-metric-label">{card.label}</dt>
            <dd className="yr-metric-value">
              <AnimatedNumber value={card.value} format={card.format} round={card.round !== false} />
            </dd>
            <dd className="yr-metric-note">{card.note}</dd>
          </div>
        ))}
      </dl>

      <div className="yr-numbers-foot">
        {numbers.hours != null ? (
          <p className="yr-coverage" data-reveal>
            Часы всегда приблизительные: хронометраж известен для{' '}
            <strong>{hasCoverage ? `${coverage}%` : 'части'}</strong> просмотров.
            {Number(numbers.runtimeUnknownViews) > 0 && (
              <> Без длительности осталось {pluralViews(numbers.runtimeUnknownViews)}.</>
            )}
          </p>
        ) : (
          <p className="yr-coverage" data-reveal>
            Ни у одного просмотра не известна длительность — часы не считаем,
            но фильмы и просмотры в цифрах остаются.
          </p>
        )}

        {percentile?.shown && (
          <div className="yr-percentile" data-reveal>
            <p className="yr-percentile-value" aria-hidden="true">{percentile.topPercent}%</p>
            <p className="yr-activity">
              Вы в верхних <strong>{percentile.topPercent}%</strong> по числу полных
              оценок среди {formatCount(usersCount || percentile.users)} участников года.
            </p>
          </div>
        )}
        <p className="yr-activity yr-activity--rarity" data-reveal>
          {rarity
            ? `${pluralRatings(fullRatings)} за год — ${rarity}. Дальше — только реже.`
            : 'От 20 полных оценок за год — уже очень редкий пользователь, дальше — тем более редкий.'}
          {!percentile?.shown && usersCount > 0 && (
            <>
              {' '}Пока {formatCount(usersCount)}{' '}
              {pluralRu(usersCount, 'участник', 'участника', 'участников')} с полными оценками
              за год — персентиль появится, когда наберётся хотя бы 3.
            </>
          )}
        </p>
      </div>
    </section>
  );
}

function FilmOfYearSection({ snapshot }) {
  const film = snapshot.filmOfYear;
  if (!film) return null;
  const grade = getGrade(film.combinedScore);

  return (
    <section
      className="yr-scene yr-film-scene"
      data-chapter
      data-chapter-index="02"
      data-chapter-label="Фильм года"
      aria-labelledby="yr-film-title"
    >
      <SceneHead index="02" kicker="Фильм года" title="Главная вершина" id="yr-film-title" />

      <article className="yr-film-stage">
        <div className="yr-film-poster-wrap" data-reveal>
          <div className="yr-parallax" data-parallax="26">
            <FilmPoster film={film} size="lg" />
          </div>
        </div>
        <div className="yr-film-body" data-reveal style={{ '--yr-delay': '120ms' }}>
          <FilmLink film={film} className="yr-film-hero-title" />
          <FilmMeta film={film} />
          <div className="yr-film-hero-score">
            <span className="yr-film-hero-value">{formatScore(film.combinedScore)}</span>
            <span className="yr-film-hero-outof">/100</span>
            {grade && (
              <span className="yr-grade yr-grade--lg" style={{ color: grade.color }} title={grade.label}>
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
    <section
      className="yr-scene yr-top-scene"
      data-chapter
      data-chapter-index="03"
      data-chapter-label="Топ-5"
      aria-labelledby="yr-top-title"
    >
      <SceneHead index="03" kicker="Три вершины и топ-5" title="Что держало год" id="yr-top-title" />
      <ol className="yr-toplist">
        {topFilms.map((film, index) => (
          <FilmRow
            key={film.filmId || `${film.title}-${index}`}
            film={film}
            rank={index + 1}
            highlight={index < 3}
            delay={index * 80}
          />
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
              <span
                className="yr-bar-fill"
                style={{
                  '--yr-bar': `${width}%`,
                  '--yr-bar-delay': `${120 + index * 70}ms`
                }}
              />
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
    <section
      className="yr-scene yr-taste-scene"
      data-chapter
      data-chapter-index="04"
      data-chapter-label="Жанр, люди, эпоха"
      aria-labelledby="yr-base-title"
    >
      <SceneHead index="04" kicker="Вкус года" title="Жанр, люди и эпоха" id="yr-base-title" />

      <div className="yr-taste-stack">
        {genre && (
          <article
            className="yr-taste-card yr-taste-card--genre"
            data-reveal
            style={{ '--yr-stack': 0 }}
          >
            <div className="yr-taste-copy">
              <p className="yr-card-label">Жанр года</p>
              <h3 className="yr-card-title">{genre.genre}</h3>
              <p className="yr-card-sub">
                {pluralRatings(genre.count)} · средний балл {formatScore(genre.averageCombined)} ·{' '}
                {formatShare(genre.share)} года
              </p>
            </div>
            <div className="yr-taste-visual">
              {Array.isArray(genre.films) && genre.films.length > 0 ? (
                <PosterStrip films={genre.films} max={5} />
              ) : (
                <BarsList
                  rows={genreRunners}
                  max={maxGenre}
                  renderLabel={row => row.genre}
                  renderValue={row => formatCount(row.count)}
                />
              )}
            </div>
          </article>
        )}

        {people.length > 0 && (
          <article
            className="yr-taste-card yr-taste-card--people"
            data-reveal
            style={{ '--yr-stack': 1 }}
          >
            <div className="yr-taste-copy">
              <p className="yr-card-label">Люди года</p>
              <h3 className="yr-card-title">С кем год звучал</h3>
            </div>
            <div className="yr-taste-visual">
              {people.some(person => Array.isArray(person.films) && person.films.length > 0) ? (
                <PeoplePosterStrip people={people} />
              ) : (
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
              )}
            </div>
          </article>
        )}

        {era?.top && (
          <article
            className="yr-taste-card yr-taste-card--era"
            data-reveal
            style={{ '--yr-stack': 2 }}
          >
            <div className="yr-taste-copy">
              <p className="yr-card-label">Эпоха года</p>
              <h3 className="yr-card-title">{era.top.label}</h3>
              <p className="yr-card-sub">
                {pluralFilms(era.top.count)} · {formatShare(era.top.share)} оценок
              </p>
            </div>
            <div className="yr-taste-visual">
              {Array.isArray(era.top.films) && era.top.films.length > 0 ? (
                <PosterStrip films={era.top.films} max={5} />
              ) : (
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
              )}
            </div>
          </article>
        )}
      </div>
    </section>
  );
}

function DeepFeature({ film, children }) {
  if (!film && !children) return null;
  return (
    <div className="yr-deep-feature-inner">
      {film && (
        <div className="yr-deep-feature-row">
          <div className="yr-parallax" data-parallax="16">
            <FilmPoster film={film} size="md" />
          </div>
          <div className="yr-deep-feature-body">
            <FilmLink film={film} className="yr-deep-film-title" />
            <FilmMeta film={film} />
            <span className="yr-deep-film-score">{formatScore(film.combinedScore)}</span>
          </div>
        </div>
      )}
      {children}
    </div>
  );
}

function DeepScene({ index, kicker, title, note, feature, reverse = false }) {
  return (
    <article className={`yr-deep-scene${reverse ? ' yr-deep-scene--reverse' : ''}`}>
      <div className="yr-deep-copy" data-reveal>
        <span className="yr-deep-index" aria-hidden="true">{String(index).padStart(2, '0')}</span>
        <p className="yr-kicker">{kicker}</p>
        <h3 className="yr-deep-title">{title}</h3>
        {note && <p className="yr-deep-note">{note}</p>}
      </div>
      {feature && (
        <div className="yr-deep-feature" data-reveal style={{ '--yr-delay': '120ms' }}>
          {feature}
        </div>
      )}
    </article>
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

  const scenes = [];

  if (exception) {
    scenes.push(
      <DeepScene
        key="exception"
        index={scenes.length + 1}
        kicker="Исключение из правила"
        title="Лучшее вне главного жанра"
        note={(
          <>
            Вне жанра «{exception.ruleGenre}» — {formatSigned(exception.deltaFromRuleAverage)} к
            средней оценке этого жанра.
          </>
        )}
        feature={<DeepFeature film={exception.film} />}
      />
    );
  }

  if (director) {
    scenes.push(
      <DeepScene
        key="director"
        index={scenes.length + 1}
        kicker="Режиссёр под микроскопом"
        title={director.director?.name || 'Режиссёр года'}
        note={(
          <>
            {pluralFilms(director.count)} за год · средний балл {formatScore(director.averageCombined)}
          </>
        )}
        reverse
        feature={(
          <DeepFeature>
            {Array.isArray(director.films) && director.films.length > 0 && (
              <PosterStrip films={director.films} max={5} />
            )}
          </DeepFeature>
        )}
      />
    );
  }

  if (twoLanguages) {
    scenes.push(
      <DeepScene
        key="twoLanguages"
        index={scenes.length + 1}
        kicker="На двух языках с залом"
        title="Где вы разошлись с залом"
        note={(
          <>
            Ваша оценка {twoLanguages.direction === 'above' ? 'выше' : 'ниже'} зала на{' '}
            <strong>{formatScore(Math.abs(Number(twoLanguages.delta) || 0))}</strong> балла.
          </>
        )}
        feature={(
          <DeepFeature film={twoLanguages.film}>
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
          </DeepFeature>
        )}
      />
    );
  }

  if (axis) {
    scenes.push(
      <DeepScene
        key="axis"
        index={scenes.length + 1}
        kicker="Ось года"
        title="Вокруг чего крутился год"
        note={(
          <>
            {pluralViews(axis.watches)}
            {Number(axis.rewatches) > 0
              ? `, из них ${formatCount(axis.rewatches)} ${pluralRu(axis.rewatches, 'пересмотр', 'пересмотра', 'пересмотров')}`
              : ' — без пересмотров'}
          </>
        )}
        reverse
        feature={<DeepFeature film={axis.film} />}
      />
    );
  }

  if (loveForgives) {
    scenes.push(
      <DeepScene
        key="loveForgives"
        index={scenes.length + 1}
        kicker="Что прощает любовь"
        title="Вайб выше строгой техники"
        note={(
          <>
            Вайб {formatScore(loveForgives.vibe)} против техники{' '}
            {formatScore(loveForgives.technicalTen)} из 10 — любовь прощает{' '}
            <strong>{formatScore(loveForgives.gap)}</strong> балла.
          </>
        )}
        feature={<DeepFeature film={loveForgives.film} />}
      />
    );
  }

  if (scenes.length === 0) return null;

  return (
    <section
      className="yr-scene yr-deep-scene-section"
      data-chapter
      data-chapter-index="05"
      data-chapter-label="Глубже цифр"
      aria-labelledby="yr-deep-title"
    >
      <SceneHead index="05" kicker="Глубже цифр" title="Пять неожиданных углов" id="yr-deep-title">
        <p className="yr-scene-sub">
          Категории, которые не повторяют карту вкуса, а показывают, как именно
          сложился этот год.
        </p>
      </SceneHead>
      <div className="yr-deep-list">{scenes}</div>
    </section>
  );
}

function NoHeartSection({ snapshot }) {
  const noHeart = snapshot.noHeart;
  if (!noHeart) return null;
  const candidate = noHeart.candidate;
  const paradox = Boolean(noHeart.paradox || candidate?.paradox);

  return (
    <section
      className="yr-scene yr-noheart-scene"
      data-chapter
      data-chapter-index="06"
      data-chapter-label="Без сердечка"
      aria-labelledby="yr-noheart-title"
    >
      <SceneHead
        index="06"
        kicker="Лучший фильм без сердечка"
        title="Тот, кого вы не отметили"
        id="yr-noheart-title"
      />

      {noHeart.state === 'all_liked' || !candidate ? (
        <div className="yr-noheart-empty" data-reveal>
          <p className="yr-noheart-lead">
            Сердечко стоит у каждого оценённого фильма года — нелюбимого не осталось.
          </p>
        </div>
      ) : (
        <div className="yr-noheart-stage">
          <div className="yr-noheart-poster" data-reveal>
            <div className="yr-parallax" data-parallax="24">
              <FilmPoster film={candidate} size="lg" />
            </div>
          </div>
          <div className="yr-noheart-body" data-reveal style={{ '--yr-delay': '110ms' }}>
            <FilmLink film={candidate} className="yr-noheart-title" />
            <FilmMeta film={candidate} />
            <div className="yr-noheart-score">
              {formatScore(candidate.combinedScore)}
              <span>/100</span>
            </div>
            <p className="yr-noheart-note">
              {noHeart.state === 'liked_later' && noHeart.likedAt
                ? `Сердечко появилось позже — ${formatReviewDate(noHeart.likedAt)}`
                : 'Лучший по баллу фильм года, которому вы ещё не поставили сердечко.'}
            </p>
            {paradox && (
              <p className="yr-paradox">
                Парадокс: вайб {formatScore(candidate.vibe)} при технике{' '}
                {formatScore(candidate.technicalScore)} — выше медианы полных оценок года.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function splitLetterParagraphs(note) {
  if (typeof note !== 'string') return [];
  return note
    .replace(/\r\n/g, '\n')
    .split(/\n[ \t]*\n+/)
    .filter(paragraph => paragraph.trim() !== '');
}

function LetterParagraphs({ note }) {
  const paragraphs = splitLetterParagraphs(note);
  if (paragraphs.length === 0) return null;
  return (
    <>
      <span className="yr-letter-rule" data-reveal aria-hidden="true" />
      <div className="yr-letter-body">
        {paragraphs.map((paragraph, index) => (
          <p
            className="yr-letter-line"
            key={`${index}-${paragraph.slice(0, 18)}`}
            data-reveal
            style={{ '--yr-delay': `${Math.min(index, 7) * 90}ms` }}
          >
            {paragraph}
          </p>
        ))}
      </div>
    </>
  );
}

function LetterSection({ year, word, note, noteQuote, noteVisible = true, showEnd = true }) {
  const hasNote = typeof note === 'string' && note.trim() !== '';
  const hasQuote = typeof noteQuote === 'string' && noteQuote.trim() !== '';
  if (!noteVisible || (!hasNote && !hasQuote)) return null;

  return (
    <section
      className="yr-scene yr-letter-scene"
      data-chapter
      data-chapter-index="07"
      data-chapter-label="После титров"
      aria-labelledby="yr-letter-title"
    >
      <div className="yr-letter-head" data-reveal>
        <p className="yr-kicker">Слово года</p>
        <p className="yr-letter-word-value">{displayWord(word)}</p>
      </div>

      <div className="yr-letter-content">
        <p className="yr-kicker" data-reveal>После титров</p>
        <h2 className="yr-letter-title" id="yr-letter-title" data-reveal>
          Что осталось после финальных титров
        </h2>
        {hasQuote && (
          <blockquote className="yr-letter-quote" data-reveal>
            {noteQuote}
          </blockquote>
        )}
        {hasNote && <LetterParagraphs note={note} />}
      </div>

      {showEnd && (
        <div className="yr-letter-end" data-reveal aria-hidden="true">
          <span className="yr-letter-end-line" />
          <span className="yr-letter-end-text">Конец · {year}</span>
        </div>
      )}
    </section>
  );
}

/**
 * Завершающее обращение ко всем пользователям: одобренное письмо
 * администратора (основателя проекта). Приходит с бэкенда в поле `closing`
 * и показывается в финале каждого отчёта. Если у автора отчёта своё письмо
 * совпадает с обращением, не дублируем его.
 */
function ClosingSection({ closing, year }) {
  const note = closing?.note;
  if (typeof note !== 'string' || note.trim() === '') return null;
  const authorName = closing?.author?.nickname || '';

  return (
    <section
      className="yr-scene yr-letter-scene yr-closing-scene"
      data-chapter
      data-chapter-index="08"
      data-chapter-label="Обращение"
      aria-labelledby="yr-closing-title"
    >
      <div className="yr-letter-head" data-reveal>
        <p className="yr-kicker">Обращение к зрителю</p>
        <p className="yr-letter-word-value">{displayWord(closing?.word)}</p>
      </div>

      <div className="yr-letter-content">
        <p className="yr-kicker" data-reveal>После финальных титров</p>
        <h2 className="yr-letter-title" id="yr-closing-title" data-reveal>
          Всем, кто смотрел этот год вместе с нами
        </h2>
        <LetterParagraphs note={note} />
        {authorName && (
          <p className="yr-closing-sign" data-reveal>— {authorName}</p>
        )}
      </div>

      <div className="yr-letter-end" data-reveal aria-hidden="true">
        <span className="yr-letter-end-line" />
        <span className="yr-letter-end-text">Конец · {year}</span>
      </div>
    </section>
  );
}

/**
 * Снимок «Итогов года». Один и тот же компонент рисует личную и публичную
 * страницу: разница только в видимости письма (её решает бэкенд) и в шапке.
 *
 * Сценарий прокрутки: заставка → главы → письмо в финале. Reveal-анимации,
 * параллакс постеров и счётчики работают на IntersectionObserver и rAF;
 * при prefers-reduced-motion всё показывается сразу и без движения.
 */
function YearReviewReport({
  snapshot,
  word,
  note,
  noteQuote,
  noteVisible = true,
  closing = null
}) {
  const rootRef = useRef(null);
  const [activeChapter, setActiveChapter] = useState({ index: '00', label: 'Итоги года' });
  const ownNote = typeof note === 'string' ? note.trim() : '';
  const closingNote = typeof closing?.note === 'string' ? closing.note.trim() : '';
  const showClosing = Boolean(closingNote) && (
    closingNote !== ownNote || displayWord(closing?.word) !== displayWord(word)
  );

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === 'undefined') return undefined;

    const reduce = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
    const revealNodes = Array.from(root.querySelectorAll('[data-reveal]'));
    const chapterNodes = Array.from(root.querySelectorAll('[data-chapter]'));
    const parallaxNodes = reduce ? [] : Array.from(root.querySelectorAll('[data-parallax]'));

    let revealObserver = null;
    if (reduce || typeof IntersectionObserver === 'undefined') {
      revealNodes.forEach(node => node.classList.add('is-visible'));
    } else {
      revealObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
      revealNodes.forEach(node => revealObserver.observe(node));
    }

    let chapterObserver = null;
    if (chapterNodes.length && typeof IntersectionObserver !== 'undefined') {
      chapterObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          const node = entry.target;
          const index = node.dataset.chapterIndex || '00';
          const label = node.dataset.chapterLabel || '';
          setActiveChapter(prev => (prev.index === index && prev.label === label ? prev : { index, label }));
        });
      }, { rootMargin: '-38% 0px -52% 0px', threshold: 0 });
      chapterNodes.forEach(node => chapterObserver.observe(node));
    }

    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = root.getBoundingClientRect();
      const viewport = window.innerHeight || 1;
      const total = Math.max(rect.height - viewport, 1);
      const seen = Math.min(Math.max(-rect.top, 0), total);
      root.style.setProperty('--yr-progress', (seen / total).toFixed(4));

      parallaxNodes.forEach(node => {
        const speed = Number(node.dataset.parallax) || 20;
        const nodeRect = node.getBoundingClientRect();
        const center = nodeRect.top + nodeRect.height / 2 - viewport / 2;
        const offset = Math.max(-1, Math.min(1, center / viewport));
        node.style.transform = `translate3d(0, ${(-offset * speed).toFixed(1)}px, 0)`;
      });
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
      if (revealObserver) revealObserver.disconnect();
      if (chapterObserver) chapterObserver.disconnect();
      parallaxNodes.forEach(node => { node.style.transform = ''; });
    };
  }, [snapshot]);

  if (!snapshot) return null;

  return (
    <div className="yr-story" ref={rootRef}>
      <div className="yr-story-bar">
        <div className="yr-story-progress" aria-hidden="true">
          <span />
        </div>
        <div className="yr-story-meta" aria-hidden="true">
          <span className="yr-story-index">{activeChapter.index}</span>
          <span className="yr-story-label">{activeChapter.label}</span>
        </div>
      </div>

      <OpeningScene snapshot={snapshot} />
      <NumbersSection snapshot={snapshot} />
      <FilmOfYearSection snapshot={snapshot} />
      <TopFilmsSection snapshot={snapshot} />
      <TasteBaseSection snapshot={snapshot} />
      <DeepCategoriesSection snapshot={snapshot} />
      <NoHeartSection snapshot={snapshot} />
      <LetterSection
        year={snapshot.year}
        word={word}
        note={note}
        noteQuote={noteQuote}
        noteVisible={noteVisible}
        showEnd={!showClosing}
      />
      {showClosing && <ClosingSection closing={closing} year={snapshot.year} />}
    </div>
  );
}

export default YearReviewReport;
