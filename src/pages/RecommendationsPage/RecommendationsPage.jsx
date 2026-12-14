import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchRecommendations, fetchRecommendationDetail } from '../../api/recommendations';
import { queryKeys } from '../../api/queryKeys';
import useCurrentUser from '../../hooks/useCurrentUser';
import Seo from '../../components/Seo/Seo';
import PosterImage from '../../components/PosterImage/PosterImage';
import CustomSelect from '../../components/CustomSelect/CustomSelect';
import { Figures, Detail, formatNumber } from '../../components/Recommendations/RecommendationParts';
import { defaultOgImage } from '../../utils/seo';
import '../../components/Recommendations/RecommendationsBlock.css';
import './RecommendationsPage.css';

const CHANNELS = [
  { value: 'personal', label: 'Близко к вкусу', note: 'уверенные прогнозы' },
  { value: 'explore', label: 'Удивить', note: 'в стороне от привычного' },
  { value: 'all', label: 'Всё подряд', note: 'без деления на уверенные и смелые' }
];

const ERAS = [
  { value: 'all', label: 'Любое' },
  { value: '2020', label: '2020-е' },
  { value: '2010', label: '2010-е' },
  { value: '2000', label: '2000-е' },
  { value: '1990', label: '1990-е' },
  { value: 'older', label: 'До 1990' }
];

const CONFIDENCE = [
  { value: 'all', label: 'Любая' },
  { value: 'medium', label: 'Хотя бы средняя' },
  { value: 'high', label: 'Только высокая' }
];

const SORTS = [
  { value: 'score', label: 'Как решил Кадрик' },
  { value: 'vibe', label: 'По прогнозу вайба' },
  { value: 'year', label: 'Сначала новые' },
  { value: 'confidence', label: 'По уверенности' }
];

const CONFIDENCE_RANK = { low: 0, medium: 1, high: 2 };
const PAGE_LIMIT = 30;

function eraMatches(year, era) {
  if (era === 'all') return true;
  const value = Number(year);
  if (!Number.isFinite(value)) return false;
  if (era === 'older') return value < 1990;
  const start = Number(era);
  return value >= start && value < start + 10;
}

function hasPersonAnchor(item) {
  return (item.anchors || []).some((anchor) =>
    (anchor.shared || []).some((shared) => shared.kind !== 'genre')
  );
}

/**
 * Расширенные рекомендации: отдельная страница, где у Кадрика можно спросить
 * точнее — канал (близко/удивить/всё), эпоха, уверенность, общие люди и жанры.
 *
 * DECISION: серверные параметры ограничены channel/limit, остальное — фильтры
 * по уже полученной выдаче. Это честно: фильтры не меняют прогноз, а только
 * сужают список, и не требуют новых эндпоинтов с непроверенной логикой.
 */
export default function RecommendationsPage() {
  const { isAuthenticated, isLoading: authLoading } = useCurrentUser();
  const [channel, setChannel] = useState('personal');
  const [era, setEra] = useState('all');
  const [confidence, setConfidence] = useState('all');
  const [personOnly, setPersonOnly] = useState(false);
  const [selectedGenres, setSelectedGenres] = useState([]);
  const [sort, setSort] = useState('score');
  const [expandedId, setExpandedId] = useState(null);
  const [details, setDetails] = useState({});

  const recQuery = useQuery({
    queryKey: queryKeys.recommendationsChannel(channel, PAGE_LIMIT),
    queryFn: () => fetchRecommendations({ limit: PAGE_LIMIT, channel }),
    enabled: isAuthenticated,
    staleTime: 5 * 60_000,
    retry: false
  });

  const items = recQuery.data?.items ?? [];
  const meta = recQuery.data?.meta ?? null;

  const genreOptions = useMemo(() => {
    const counts = new Map();
    for (const item of items) {
      for (const genre of item.genres || []) {
        const key = String(genre).trim();
        if (key) counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'))
      .slice(0, 10)
      .map(([genre]) => genre);
  }, [items]);

  const filtered = useMemo(() => {
    let list = items.slice();

    if (era !== 'all') list = list.filter((item) => eraMatches(item.year, era));
    if (confidence !== 'all') {
      const min = CONFIDENCE_RANK[confidence];
      list = list.filter((item) => (CONFIDENCE_RANK[item.confidenceLabel] ?? 0) >= min);
    }
    if (personOnly) list = list.filter(hasPersonAnchor);
    if (selectedGenres.length > 0) {
      list = list.filter((item) =>
        (item.genres || []).some((genre) => selectedGenres.includes(String(genre).trim()))
      );
    }

    if (sort === 'vibe') {
      list.sort((a, b) => (Number(b.predictedVibe) || 0) - (Number(a.predictedVibe) || 0));
    } else if (sort === 'year') {
      list.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
    } else if (sort === 'confidence') {
      list.sort((a, b) => (Number(b.confidence) || 0) - (Number(a.confidence) || 0));
    }

    return list;
  }, [items, era, confidence, personOnly, selectedGenres, sort]);

  const toggleGenre = (genre) => {
    setSelectedGenres((current) =>
      current.includes(genre) ? current.filter((entry) => entry !== genre) : [...current, genre]
    );
  };

  const resetFilters = () => {
    setEra('all');
    setConfidence('all');
    setPersonOnly(false);
    setSelectedGenres([]);
    setSort('score');
    setChannel('personal');
  };

  const toggleExplain = async (filmId) => {
    if (expandedId === filmId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(filmId);
    if (details[filmId]) return;
    setDetails((current) => ({ ...current, [filmId]: { loading: true } }));
    try {
      const data = await fetchRecommendationDetail(filmId);
      setDetails((current) => ({ ...current, [filmId]: { data } }));
    } catch (err) {
      setDetails((current) => ({
        ...current,
        [filmId]: { error: err?.response?.data?.error || 'Не удалось получить объяснение' }
      }));
    }
  };

  const hasFilters = era !== 'all' || confidence !== 'all' || personOnly || selectedGenres.length > 0;

  return (
    <main className="container recpage">
      <Seo
        title="Рекомендации Кадрика"
        description="Расширенные рекомендации Cinephilium: прогноз личного вкуса, эпоха, уверенность и неожиданные фильмы."
        image={defaultOgImage()}
        canonical="/recommendations"
      />

      <header className="recpage-head">
        <p className="recpage-kicker">Кадрик</p>
        <h1 className="recpage-title">Рекомендации</h1>
        <p className="recpage-lead">
          Кадрик прогнозирует не рейтинг фильма на сайте, а вашу личную оценку.
          Уточните запрос — и он сузит выдачу, не подменяя прогноз популярностью.
        </p>
      </header>

      {authLoading && <p className="recpage-state">Проверяем сессию…</p>}

      {!authLoading && !isAuthenticated && (
        <div className="recpage-gate">
          <p className="recpage-gate-text">
            Расширенные рекомендации строятся из ваших оценок. Войдите — и Кадрик
            сможет учитывать ваш вкус, а не средние по сайту.
          </p>
          <div className="recpage-gate-actions">
            <Link to="/login" className="recpage-cta">Войти</Link>
            <Link to="/catalog" className="recpage-link">Смотреть каталог</Link>
          </div>
        </div>
      )}

      {!authLoading && isAuthenticated && (
        <>
          <section className="recpage-controls" aria-label="Уточнить рекомендации">
            <div className="recpage-question">
              <span className="recpage-question-label">Насколько близко к вашему вкусу?</span>
              <div className="recpage-options">
                {CHANNELS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`recpage-option${channel === option.value ? ' is-active' : ''}`}
                    onClick={() => setChannel(option.value)}
                    title={option.note}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="recpage-question">
              <span className="recpage-question-label">Когда снято?</span>
              <div className="recpage-options">
                {ERAS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`recpage-option${era === option.value ? ' is-active' : ''}`}
                    onClick={() => setEra(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="recpage-question">
              <span className="recpage-question-label">Насколько Кадрик уверен?</span>
              <div className="recpage-options">
                {CONFIDENCE.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`recpage-option${confidence === option.value ? ' is-active' : ''}`}
                    onClick={() => setConfidence(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="recpage-question recpage-question--inline">
              <label className="recpage-toggle">
                <input
                  type="checkbox"
                  checked={personOnly}
                  onChange={(event) => setPersonOnly(event.target.checked)}
                />
                <span>Только с общими людьми</span>
              </label>
              <div className="recpage-sort">
                <span className="recpage-question-label">Порядок</span>
                <div className="recpage-sort-select">
                  <CustomSelect
                    size="sm"
                    value={sort}
                    onChange={setSort}
                    options={SORTS}
                    ariaLabel="Порядок рекомендаций"
                  />
                </div>
              </div>
            </div>

            {genreOptions.length > 0 && (
              <div className="recpage-question">
                <span className="recpage-question-label">Жанры</span>
                <div className="recpage-options">
                  {genreOptions.map((genre) => (
                    <button
                      key={genre}
                      type="button"
                      className={`recpage-option recpage-option--genre${selectedGenres.includes(genre) ? ' is-active' : ''}`}
                      onClick={() => toggleGenre(genre)}
                    >
                      {genre}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {hasFilters && (
              <button type="button" className="recpage-reset" onClick={resetFilters}>
                Сбросить фильтры
              </button>
            )}
          </section>

          {recQuery.isPending && (
            <div className="recpage-state">
              <span className="recpage-pulse" aria-hidden="true" />
              Кадрик пересчитывает подборку…
            </div>
          )}

          {recQuery.isError && (
            <div className="recpage-state recpage-state--error" role="alert">
              Не удалось загрузить рекомендации.
              <button type="button" className="recpage-link" onClick={() => recQuery.refetch()}>
                Повторить
              </button>
            </div>
          )}

          {!recQuery.isPending && !recQuery.isError && (
            <p className="recpage-count">
              {filtered.length} из {items.length}
              {meta?.profile?.ratings != null && ` · Кадрик знает ${meta.profile.ratings} ваших оценок`}
              {meta?.lowData && ' · данных пока мало, прогноз осторожный'}
            </p>
          )}

          {!recQuery.isPending && !recQuery.isError && filtered.length === 0 && (
            <div className="recpage-state">
              {items.length === 0
                ? 'Кадрику пока не из чего выбрать: оцените несколько фильмов — и подборка появится.'
                : 'Под эти условия ничего не подошло. Сбросьте фильтры или смените канал.'}
            </div>
          )}

          {filtered.length > 0 && (
            <ul className="rec-list recpage-list">
              {filtered.map((item) => {
                const expanded = expandedId === item.filmId;
                const detail = details[item.filmId];
                return (
                  <li key={item.filmId} className="rec-item recpage-item">
                    <Link to={`/film/${item.filmId}`} className="rec-poster">
                      <PosterImage
                        poster={item.posterPath}
                        posterColor={item.posterColor}
                        alt={item.title}
                        size="w185"
                        sizes="(max-width: 620px) 25vw, 120px"
                      />
                    </Link>

                    <div className="rec-main">
                      <div className="rec-item-head">
                        <Link to={`/film/${item.filmId}`} className="rec-item-title">{item.title}</Link>
                        <span className="rec-item-year">{item.year || '—'}</span>
                        {item.kind === 'explore' && <span className="rec-badge">исследование</span>}
                      </div>
                      {(item.genres || []).length > 0 && (
                        <span className="rec-item-genres">{(item.genres || []).slice(0, 4).join(' · ')}</span>
                      )}

                      <div className="rec-actions">
                        <button
                          type="button"
                          className="rec-action"
                          onClick={() => toggleExplain(item.filmId)}
                          aria-expanded={expanded}
                        >
                          {expanded ? 'Свернуть' : 'Почему'}
                        </button>
                        <Link to={`/film/${item.filmId}`} className="rec-action recpage-open">
                          Открыть фильм
                        </Link>
                      </div>

                      {expanded && (
                        <Detail
                          data={detail?.data}
                          loading={Boolean(detail?.loading)}
                          error={detail?.error}
                        />
                      )}
                    </div>

                    <Figures item={item} />
                  </li>
                );
              })}
            </ul>
          )}

          <p className="recpage-note">
            Кадрик не прячет неуверенность: где данных мало, он говорит об этом прямо.
            Вайб-оценки без 15 критериев тоже учитываются — прогноз уточняется по мере оценок.
            {meta?.profile?.userMeanVibe != null && (
              <> Ваша средняя по вайбу — {formatNumber(meta.profile.userMeanVibe, 1)}.</>
            )}
          </p>
        </>
      )}
    </main>
  );
}
