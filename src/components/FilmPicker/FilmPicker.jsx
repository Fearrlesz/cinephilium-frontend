import React, { useEffect, useMemo, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import { schedulePublicRequest } from '../../api/publicRequests';
import { getErrorMessage } from '../../utils/apiError';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import CustomSelect from '../CustomSelect/CustomSelect';
import './FilmPicker.css';

const PICKER_LIMIT = 12;
const SEARCH_DEBOUNCE_MS = 350;
const FACETS_STALE_TIME = 10 * 60_000;
const FACETS_GC_TIME = 60 * 60_000;
const PICKER_STALE_TIME = 5 * 60_000;
const PICKER_GC_TIME = 15 * 60_000;

const RATED_OPTIONS = [
  { value: '', label: 'Все фильмы' },
  { value: '1', label: 'С оценками' },
  { value: '2', label: 'Больше одной оценки' },
  { value: '0', label: 'Без оценок' }
];

// Все запросы пикера идут через общий регулятор частоты: бесплатный Layero
// не должен получать пачку запросов при вводе и смене фильтров.
// /api/search теперь принимает те же фильтры, что и /api/films, поэтому
// текстовый запрос всегда идёт через «умный» поиск (подстроки, опечатки,
// оригинальные названия), а /films остаётся для подбора без текста.
async function searchFilms(query, filters, signal) {
  const { data } = await schedulePublicRequest(
    () => api.get('/search', {
      params: { q: query, limit: PICKER_LIMIT, ...filters },
      signal
    }),
    { signal }
  );
  return Array.isArray(data?.films) ? data.films : [];
}

async function fetchFilteredFilms(filters, signal) {
  const { data } = await schedulePublicRequest(
    () => api.get('/films', {
      params: { ...filters, limit: PICKER_LIMIT, page: 1 },
      signal
    }),
    { signal }
  );
  return Array.isArray(data?.films) ? data.films : [];
}

async function fetchFacets(signal) {
  const { data } = await schedulePublicRequest(
    () => api.get('/films/facets', { signal }),
    { signal }
  );
  return data || { genres: [], years: { min: null, max: null } };
}

function cleanYear(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 4);
}

/**
 * Подбор фильма для добавления в список или слот любимых.
 *
 * С текстом ищет через общий /api/search (точные совпадения, подстроки,
 * опечатки, оригинальные названия) и передаёт туда же фильтры жанра, годов и
 * оценок. Без текста, но с фильтрами — через /api/films, как в каталоге.
 * Уже добавленные фильмы помечаются и не выбираются повторно.
 */
function FilmPicker({
  placeholder = 'Найти фильм…',
  buttonLabel = 'Найти',
  onSelect,
  disabled = false,
  autoFocus = false,
  excludeIds = [],
  keepOpenAfterSelect = false
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [genre, setGenre] = useState('');
  const [rated, setRated] = useState('');
  const [yearFromDraft, setYearFromDraft] = useState('');
  const [yearToDraft, setYearToDraft] = useState('');
  const rootRef = useRef(null);
  const inputRef = useRef(null);

  const excluded = useMemo(
    () => new Set((excludeIds || []).map(String).filter(Boolean)),
    [excludeIds]
  );

  const debouncedQuery = useDebouncedValue(query.trim(), SEARCH_DEBOUNCE_MS);
  const yearFrom = yearFromDraft.length === 4 ? yearFromDraft : '';
  const yearTo = yearToDraft.length === 4 ? yearToDraft : '';

  const filters = useMemo(() => {
    const next = {};
    if (genre) next.genre = genre;
    if (yearFrom) next.yearFrom = yearFrom;
    if (yearTo) next.yearTo = yearTo;
    if (rated) next.rated = rated;
    return next;
  }, [genre, yearFrom, yearTo, rated]);

  const activeFilterCount = Object.keys(filters).length;
  const hasFilters = activeFilterCount > 0;

  // Фасеты — справочник для жанров и подсказок годов. Грузим лениво, только
  // когда пользователь раскрыл фильтры, и держим в кэше час.
  const facetsQuery = useQuery({
    queryKey: queryKeys.facets,
    queryFn: ({ signal }) => fetchFacets(signal),
    enabled: filtersOpen,
    staleTime: FACETS_STALE_TIME,
    gcTime: FACETS_GC_TIME,
    refetchOnMount: false
  });
  const facets = facetsQuery.data || { genres: [], years: { min: null, max: null } };

  const hasQueryText = debouncedQuery.length >= 2;

  const searchQuery = useQuery({
    queryKey: queryKeys.search({
      ...filters,
      q: debouncedQuery,
      limit: PICKER_LIMIT,
      scope: 'film-picker'
    }),
    queryFn: ({ signal }) => searchFilms(debouncedQuery, filters, signal),
    enabled: open && hasQueryText,
    placeholderData: keepPreviousData,
    staleTime: PICKER_STALE_TIME,
    gcTime: PICKER_GC_TIME
  });

  const filterQuery = useQuery({
    queryKey: queryKeys.filmPicker({
      ...filters,
      q: debouncedQuery,
      limit: PICKER_LIMIT
    }),
    queryFn: ({ signal }) => fetchFilteredFilms(
      { ...filters, ...(debouncedQuery ? { q: debouncedQuery } : {}) },
      signal
    ),
    enabled: open && hasFilters && !hasQueryText,
    placeholderData: keepPreviousData,
    staleTime: PICKER_STALE_TIME,
    gcTime: PICKER_GC_TIME
  });

  const activeQuery = hasQueryText ? searchQuery : filterQuery;
  const films = activeQuery.data || [];
  const tooShort = !hasFilters && query.trim().length > 0 && query.trim().length < 2;
  const showResults = open && (hasQueryText || hasFilters || tooShort);

  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = event => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const choose = film => {
    const id = String(film?._id || film?.id || '');
    if (!film || !id || excluded.has(id) || disabled) return;
    onSelect?.(film);
    setQuery('');
    if (!keepOpenAfterSelect) {
      setOpen(false);
    } else {
      setOpen(true);
      inputRef.current?.focus();
    }
  };

  const resetFilters = () => {
    setGenre('');
    setRated('');
    setYearFromDraft('');
    setYearToDraft('');
  };

  const genreOptions = [
    { value: '', label: facetsQuery.isPending && filtersOpen ? 'Загружаем жанры…' : 'Все жанры' },
    ...(facets.genres || []).map(item => ({ value: item.value, label: item.value }))
  ];

  const errorText = activeQuery.isError
    ? (activeQuery.error?.response?.status === 429
      ? getErrorMessage(activeQuery.error, 'Слишком много запросов. Подождите немного.')
      : 'Поиск недоступен')
    : '';

  return (
    <div className="film-picker" ref={rootRef}>
      <div className="film-picker-row">
        <input
          ref={inputRef}
          type="search"
          value={query}
          placeholder={placeholder}
          autoFocus={autoFocus}
          disabled={disabled}
          onChange={event => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={event => {
            if (event.key === 'Escape') setOpen(false);
          }}
          aria-label={placeholder}
          aria-expanded={showResults}
        />
        <button
          type="button"
          className="film-picker-submit"
          onClick={() => setOpen(true)}
          disabled={disabled}
        >
          {buttonLabel}
        </button>
        <button
          type="button"
          className={`film-picker-filter-toggle${filtersOpen ? ' is-active' : ''}${hasFilters ? ' has-filters' : ''}`}
          onClick={() => setFiltersOpen(value => !value)}
          disabled={disabled}
          aria-expanded={filtersOpen}
          aria-label="Фильтры подбора фильма"
        >
          Фильтры{activeFilterCount > 0 ? ` · ${activeFilterCount}` : ''}
        </button>
      </div>

      {filtersOpen && (
        <div className="film-picker-filters" aria-label="Фильтры подбора фильма">
          <div className="film-picker-filter">
            <span className="film-picker-label">Жанр</span>
            <CustomSelect
              size="sm"
              value={genre}
              onChange={value => {
                setGenre(value);
                setOpen(true);
              }}
              options={genreOptions}
              ariaLabel="Жанр"
              disabled={disabled}
            />
          </div>

          <div className="film-picker-filter film-picker-filter--years">
            <span className="film-picker-label">Год</span>
            <span className="film-picker-years">
              <input
                inputMode="numeric"
                value={yearFromDraft}
                onChange={event => setYearFromDraft(cleanYear(event.target.value))}
                onFocus={() => setOpen(true)}
                placeholder={facets.years?.min ? String(facets.years.min) : 'от'}
                aria-label="Год от"
                disabled={disabled}
              />
              <span className="film-picker-dash" aria-hidden="true">—</span>
              <input
                inputMode="numeric"
                value={yearToDraft}
                onChange={event => setYearToDraft(cleanYear(event.target.value))}
                onFocus={() => setOpen(true)}
                placeholder={facets.years?.max ? String(facets.years.max) : 'до'}
                aria-label="Год до"
                disabled={disabled}
              />
            </span>
          </div>

          <div className="film-picker-filter">
            <span className="film-picker-label">Оценки</span>
            <CustomSelect
              size="sm"
              value={rated}
              onChange={value => {
                setRated(value);
                setOpen(true);
              }}
              options={RATED_OPTIONS}
              ariaLabel="Оценки"
              disabled={disabled}
            />
          </div>

          {hasFilters && (
            <button type="button" className="film-picker-reset" onClick={resetFilters}>
              Сбросить
            </button>
          )}
        </div>
      )}

      {showResults && (
        <div className="film-picker-results">
          {tooShort && (
            <p className="film-picker-note">Введите минимум 2 символа или выберите фильтры</p>
          )}

          {!tooShort && activeQuery.isPending && (
            <p className="film-picker-note">Ищем…</p>
          )}

          {!tooShort && errorText && (
            <p className="film-picker-note">{errorText}</p>
          )}

          {!tooShort && !activeQuery.isPending && !activeQuery.isError && films.length === 0 && (
            <p className="film-picker-note">
              {hasFilters ? 'Ничего не найдено. Попробуйте изменить фильтры.' : 'Ничего не найдено'}
            </p>
          )}

          {!tooShort && films.map(film => {
            const id = String(film._id || film.id || '');
            const isAdded = excluded.has(id);
            return (
              <button
                key={id}
                type="button"
                className={`film-picker-option${isAdded ? ' is-added' : ''}`}
                onClick={() => choose(film)}
                disabled={isAdded || disabled}
                title={isAdded ? 'Фильм уже в списке' : undefined}
              >
                <span className="film-picker-name">{film.title}</span>
                <span className="film-picker-meta">
                  {film.year && <span className="film-picker-year">{film.year}</span>}
                  {isAdded && <span className="film-picker-added">В списке</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default FilmPicker;
