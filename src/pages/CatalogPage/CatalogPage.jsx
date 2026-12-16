import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import { schedulePublicRequest } from '../../api/publicRequests';
import { getErrorMessage } from '../../utils/apiError';
import { openLoginPrompt } from '../../utils/authPrompt';
import useModal from '../../hooks/useModal';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import PosterImage from '../../components/PosterImage/PosterImage';
import Seo from '../../components/Seo/Seo';
import CustomSelect from '../../components/CustomSelect/CustomSelect';
import CatalogForYou from '../../components/CatalogForYou/CatalogForYou';
import './CatalogPage.css';

const PAGE_SIZE = 20;
const FACETS_STALE_TIME = 10 * 60_000;
const FACETS_GC_TIME = 60 * 60_000;
const CATALOG_GC_TIME = 30 * 60_000;
const SUGGEST_DEBOUNCE_MS = 350;
const SUGGEST_STALE_TIME = 5 * 60_000;
const SUGGEST_GC_TIME = 15 * 60_000;
const SORTS = [
  { value: 'technical', label: 'Техническая' },
  { value: 'vibe', label: 'Вайб' },
  { value: 'combined', label: 'Общая' },
  { value: 'new', label: 'Новые' },
  { value: 'title', label: 'По алфавиту' }
];

function mergeFilms(prev, next) {
  const seen = new Set(prev.map(film => film._id));
  return [...prev, ...next.filter(film => !seen.has(film._id))];
}

// Все публичные GET каталога идут через общий регулятор частоты: смена
// фильтров и подсказки не должны устраивать пачку запросов к Layero.
async function fetchFacets(signal) {
  const { data } = await schedulePublicRequest(
    () => api.get('/films/facets', { signal }),
    { signal }
  );
  return data || { genres: [], years: { min: null, max: null } };
}

async function fetchCatalogPage(filters, page, signal) {
  const { data } = await schedulePublicRequest(
    () => api.get('/films', { params: { ...filters, page }, signal }),
    { signal }
  );
  return {
    films: Array.isArray(data?.films) ? data.films : [],
    pagination: data?.pagination || null
  };
}

// Подсказки каталога берут тот же /api/search, что и палитра: фильмы, люди и
// студии ведут на свои страницы. В списке — шесть ближайших вариантов.
const SUGGEST_LIMIT = 6;

async function fetchSuggestions(query, signal) {
  const { data } = await schedulePublicRequest(
    () => api.get('/search', { params: { q: query, limit: SUGGEST_LIMIT }, signal }),
    { signal }
  );
  return data;
}

function buildSuggestions(data) {
  const items = [];

  for (const film of data?.films || []) {
    items.push({
      key: `film-${film._id}`,
      href: `/film/${film._id}`,
      label: film.title || '',
      meta: [film.year ? String(film.year) : '', 'фильм'].filter(Boolean).join(' · ')
    });
  }

  for (const person of data?.persons || []) {
    if (!person.id) continue;
    items.push({
      key: `person-${person.id}`,
      href: `/person/${person.id}`,
      label: person.name || '',
      meta: person.department || 'человек'
    });
  }

  for (const studio of data?.studios || []) {
    if (!studio.id) continue;
    items.push({
      key: `studio-${studio.id}`,
      href: `/studio/${studio.id}`,
      label: studio.name || '',
      meta: studio.country ? `${studio.country} · студия` : 'студия'
    });
  }

  return items.slice(0, SUGGEST_LIMIT);
}

function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();

  const q = params.get('q') || '';
  const genre = params.get('genre') || '';
  const yearFrom = params.get('yearFrom') || '';
  const yearTo = params.get('yearTo') || '';
  const rated = params.get('rated') || '';
  const sort = params.get('sort') || 'technical';
  const page = Math.max(1, parseInt(params.get('page'), 10) || 1);

  const [queryDraft, setQueryDraft] = useState(q);
  const [yearFromDraft, setYearFromDraft] = useState(yearFrom);
  const [yearToDraft, setYearToDraft] = useState(yearTo);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestActive, setSuggestActive] = useState(-1);
  const inputRef = useRef(null);
  const loadMoreLockRef = useRef(false);

  const baseParams = useMemo(() => {
    const next = { limit: PAGE_SIZE, sort };
    if (q) next.q = q;
    if (genre) next.genre = genre;
    if (yearFrom) next.yearFrom = yearFrom;
    if (yearTo) next.yearTo = yearTo;
    if (rated) next.rated = rated;
    return next;
  }, [q, genre, yearFrom, yearTo, rated, sort]);

  // DECISION: фасеты — справочник, который меняется раз в сутки. Держим их
  // 10 минут и не перезапрашиваем при монтировании (refetchOnMount: false):
  // возврат в каталог не должен стоить ни одного сетевого запроса.
  const facetsQuery = useQuery({
    queryKey: queryKeys.facets,
    queryFn: ({ signal }) => fetchFacets(signal),
    staleTime: FACETS_STALE_TIME,
    gcTime: FACETS_GC_TIME,
    refetchOnMount: false
  });

  // DECISION: одна infinite-query на фильтры, а не на страницу. Ключ не
  // содержит page, поэтому возврат из фильма берёт страницы из кэша и рисует
  // каталог мгновенно, а ScrollToTop восстанавливает позицию по готовому DOM.
  // ?page=N в URL по-прежнему deep-link: эффект ниже догружает недостающие
  // страницы 1..N (из кэша — без сети).
  const catalogQuery = useInfiniteQuery({
    queryKey: queryKeys.catalog(baseParams),
    // signal отменяет устаревший запрос при смене фильтров: ответ на старые
    // параметры больше не нужен и не должен занимать Layero.
    queryFn: ({ pageParam, signal }) => fetchCatalogPage(baseParams, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: last => {
      const pagination = last?.pagination;
      return pagination && pagination.page < pagination.pages ? pagination.page + 1 : undefined;
    },
    // Смена фильтров не должна мигать скелетоном: пока грузится новая выдача,
    // показываем предыдущую.
    placeholderData: keepPreviousData,
    // 5 минут: «назад из фильма» и повторный вход с теми же фильтрами не
    // должны стоить ни одного запроса (актуальность каталога не критична).
    staleTime: 5 * 60_000,
    gcTime: CATALOG_GC_TIME
  });

  const films = useMemo(() => {
    const pages = catalogQuery.data?.pages || [];
    return pages.reduce((acc, page) => mergeFilms(acc, page.films), []);
  }, [catalogQuery.data]);

  const lastPage = catalogQuery.data?.pages?.[catalogQuery.data.pages.length - 1];
  const total = lastPage?.pagination?.total ?? films.length;
  const loading = !catalogQuery.data && catalogQuery.isPending;
  const loadingMore = catalogQuery.isFetchingNextPage;
  // Пока показана выдача предыдущих фильтров, «ещё» жать нельзя: номер
  // следующей страницы считался бы от чужого pageParam (skip страниц 1..N).
  const isPlaceholderData = catalogQuery.isPlaceholderData;
  const activeError = catalogQuery.error;
  const isRateLimited = activeError?.response?.status === 429;
  const error = catalogQuery.isFetchNextPageError
    ? (isRateLimited
      ? getErrorMessage(activeError, 'Слишком много запросов. Подождите немного и попробуйте снова.')
      : 'Не удалось загрузить ещё. Попробуйте позже. Упс...')
    : activeError
      ? (isRateLimited
        ? getErrorMessage(activeError, 'Слишком много запросов. Подождите немного и попробуйте снова.')
        : 'Не удалось загрузить каталог. Попробуйте позже. Сорян...')
      : '';

  const facets = facetsQuery.data || { genres: [], years: { min: null, max: null } };

  // Подсказки под строкой поиска. Debounce 350 мс и минимум 2 символа:
  // повторный ввод не дёргает бесплатный Layero лишний раз. Кэш держим
  // дольше минуты, а устаревший запрос отменяем вместе с AbortSignal.
  const suggestFor = useDebouncedValue(queryDraft.trim(), SUGGEST_DEBOUNCE_MS);
  const suggestQuery = useQuery({
    queryKey: queryKeys.search({ q: suggestFor, limit: SUGGEST_LIMIT }),
    queryFn: ({ signal }) => fetchSuggestions(suggestFor, signal),
    enabled: suggestOpen && suggestFor.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: SUGGEST_STALE_TIME,
    gcTime: SUGGEST_GC_TIME,
    retry: false
  });
  const suggestions = useMemo(
    () => buildSuggestions(suggestQuery.data),
    [suggestQuery.data]
  );
  const showSuggest = suggestOpen && suggestFor.length >= 2;

  useEffect(() => { setSuggestActive(-1); }, [suggestFor, suggestQuery.data]);

  useEffect(() => { setQueryDraft(q); }, [q]);
  useEffect(() => { setYearFromDraft(yearFrom); }, [yearFrom]);
  useEffect(() => { setYearToDraft(yearTo); }, [yearTo]);

  useEffect(() => {
    if (params.get('focus') === 'search') inputRef.current?.focus();
  }, [params]);

  // Deep-link ?page=N: догружаем последовательно, по одной странице за рендер.
  // Если страницы уже в кэше, цикл не делает ни одного запроса.
  const loadedPages = catalogQuery.data?.pages.length || 0;
  useEffect(() => {
    if (!catalogQuery.data) return;
    // isFetchNextPageError: не зацикливаемся на недоступной странице — иначе
    // каждая смена состояния запроса снова дёргала бы fetchNextPage.
    if (catalogQuery.isFetchNextPageError) return;
    if (loadedPages >= page || catalogQuery.isFetchingNextPage) return;
    catalogQuery.fetchNextPage();
  }, [page, loadedPages, catalogQuery.data, catalogQuery.isFetchingNextPage, catalogQuery.isFetchNextPageError, catalogQuery.fetchNextPage]);

  useEffect(() => {
    // Ошибка каталога уже показана; в консоль — только для диагностики.
    if (catalogQuery.error) console.error('Ошибка каталога:', catalogQuery.error);
  }, [catalogQuery.error]);

  const updateParam = useCallback((name, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete('page');
    next.delete('focus');
    setParams(next);
  }, [params, setParams]);

  const applySearch = (event) => {
    event.preventDefault();
    setSuggestOpen(false);
    setSuggestActive(-1);
    updateParam('q', queryDraft.trim());
  };

  const goSuggestion = (item) => {
    if (!item) return;
    setSuggestOpen(false);
    setSuggestActive(-1);
    navigate(item.href);
  };

  // Enter без выбранной подсказки остаётся submit-ом формы: уходим в каталог
  // с ?q=, сохраняя остальные параметры URL. Стрелки работают только по
  // видимому списку, поэтому не перехватывают Enter, когда его нет.
  const handleSearchKeyDown = (event) => {
    if (event.key === 'Escape') {
      setSuggestOpen(false);
      setSuggestActive(-1);
      return;
    }
    if (!showSuggest || suggestions.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSuggestActive(current => (current + 1) % suggestions.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSuggestActive(current => (current <= 0 ? suggestions.length - 1 : current - 1));
      return;
    }
    if (event.key === 'Enter' && suggestActive >= 0) {
      event.preventDefault();
      goSuggestion(suggestions[suggestActive]);
    }
  };

  const applyYear = (name, value) => {
    const digits = String(value).replace(/\D/g, '').slice(0, 4);
    updateParam(name, digits.length === 4 ? digits : '');
  };

  const resetFilters = () => setParams(new URLSearchParams());

  const loadMore = async () => {
    if (loadMoreLockRef.current || loadingMore || loading || isPlaceholderData || films.length >= total) return;
    loadMoreLockRef.current = true;
    try {
      const result = await catalogQuery.fetchNextPage();
      const pages = result.data?.pages || [];
      const lastLoaded = pages[pages.length - 1]?.pagination?.page;
      if (lastLoaded) {
        // URL хранит только «докуда дочитали»; сама выдача — в кэше query.
        const next = new URLSearchParams(params);
        next.set('page', String(lastLoaded));
        setParams(next);
      }
    } catch (err) {
      // Текст ошибки выводится из состояния запроса (isFetchNextPageError).
      console.error('Ошибка догрузки каталога:', err);
    } finally {
      // Двойной клик до перерисовки кнопки не должен отправить два запроса.
      loadMoreLockRef.current = false;
    }
  };

  const chips = [];
  if (q) chips.push({ key: 'q', label: `Поиск: ${q}` });
  if (genre) chips.push({ key: 'genre', label: genre });
  if (yearFrom || yearTo) chips.push({ key: 'years', label: `${yearFrom || '…'}–${yearTo || '…'}` });
  if (rated) {
    chips.push({
      key: 'rated',
      label: rated === '1'
        ? 'С оценками'
        : rated === '2' ? 'Больше одной оценки' : 'Без оценок'
    });
  }

  const removeChip = (key) => {
    const next = new URLSearchParams(params);
    if (key === 'years') {
      next.delete('yearFrom');
      next.delete('yearTo');
    } else {
      next.delete(key);
    }
    next.delete('page');
    next.delete('focus');
    setParams(next);
  };

  const [addOpen, setAddOpen] = useState(false);
  const [tmdbQuery, setTmdbQuery] = useState('');
  const [tmdbResults, setTmdbResults] = useState([]);
  const [tmdbLoading, setTmdbLoading] = useState(false);
  const [importingId, setImportingId] = useState(null);
  const [tmdbError, setTmdbError] = useState('');
  const addModalRef = useModal(() => setAddOpen(false), addOpen);

  const openAdd = () => {
    if (!localStorage.getItem('token')) {
      // F-AUTH: импорт фильма без аккаунта — окно входа поверх каталога,
      // каталог при этом не теряется.
      openLoginPrompt('import');
      return;
    }
    setTmdbError('');
    setAddOpen(true);
  };

  // Пустая выдача: сразу предлагаем TMDB с уже введённым запросом. Запрос к
  // TMDB уходит только после явной кнопки в модалке — не на каждый кейстрок.
  const openTmdbSearch = () => {
    if (!localStorage.getItem('token')) {
      openLoginPrompt('import');
      return;
    }
    setTmdbQuery((q || queryDraft).trim());
    setTmdbResults([]);
    setTmdbError('');
    setAddOpen(true);
  };

  const searchTmdb = async (event) => {
    event.preventDefault();
    const query = tmdbQuery.trim();
    if (!query) { setTmdbError('Введите название фильма'); return; }
    setTmdbLoading(true);
    setTmdbError('');
    try {
      const { data } = await api.get('/tmdb/search', { params: { query } });
      setTmdbResults(Array.isArray(data?.results) ? data.results : []);
    } catch (err) {
      setTmdbError(err.response?.data?.error || 'Не удалось найти фильмы. Похоже, такого в каталоге нет! Может, пополните его?)');
    } finally {
      setTmdbLoading(false);
    }
  };

  const importTmdb = async (tmdbId) => {
    if (importingId) return;
    setImportingId(tmdbId);
    setTmdbError('');
    try {
      const { data } = await api.post('/films/import', { tmdbId });
      navigate(`/film/${data.film._id}`);
    } catch (err) {
      setTmdbError(err.response?.data?.error || 'Не удалось добавить фильм');
      setImportingId(null);
    }
  };

  const scoreField = sort === 'vibe' ? 'averageVibe' : sort === 'combined' ? 'averageCombined' : 'averageTechnical';
  const hasFilters = Boolean(q || genre || yearFrom || yearTo || rated);

  // Заголовок перечисляет активные фильтры: иначе все комбинации ?genre=…&year=…
  // попадают в выдачу с одинаковым title и выглядят дублями.
  const filterLabels = [];
  if (q) filterLabels.push(`поиск «${q}»`);
  if (genre) filterLabels.push(`жанр: ${genre}`);
  if (yearFrom && yearTo) filterLabels.push(`${yearFrom}–${yearTo}`);
  else if (yearFrom) filterLabels.push(`с ${yearFrom} года`);
  else if (yearTo) filterLabels.push(`до ${yearTo} года`);
  if (rated === '1') filterLabels.push('только с оценками');
  if (rated === '2') filterLabels.push('больше одной оценки');
  if (rated === '0') filterLabels.push('только без оценок');

  const search = params.toString();
  const seoTitle = filterLabels.length
    ? `Каталог фильмов: ${filterLabels.join(', ')}`
    : 'Каталог фильмов';
  const seoDescription = filterLabels.length
    ? `Фильмы Cinephilium — ${filterLabels.join(', ')}. Оценки сообщества по 15 критериям.`
    : 'Каталог Cinephilium: фильтры по жанру и году, сортировка по технической, вайб- и общей оценке.';

  return (
    <div className="container catalog-page">
      <Seo
        title={seoTitle}
        description={seoDescription}
        canonical={`/catalog${search ? `?${search}` : ''}`}
      />
      <header className="catalog-head">
        <p className="catalog-kicker">Каталог</p>
        <div className="catalog-title-row">
          <h1 className="catalog-title">Все фильмы</h1>
          <span className="catalog-total">{total}</span>
        </div>
      </header>

      <div className="catalog-search-row">
        <form className="catalog-search" onSubmit={applySearch}>
          <input
            ref={inputRef}
            className="catalog-input"
            type="search"
            value={queryDraft}
            onChange={(event) => { setQueryDraft(event.target.value); setSuggestActive(-1); }}
            onFocus={() => setSuggestOpen(true)}
            onBlur={() => setSuggestOpen(false)}
            onKeyDown={handleSearchKeyDown}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showSuggest && (suggestQuery.isFetching || suggestions.length > 0 || Boolean(suggestQuery.data))}
            aria-controls="catalog-suggest-listbox"
            aria-activedescendant={suggestActive >= 0 ? `catalog-suggestion-${suggestActive}` : undefined}
            placeholder="Поиск по каталогу"
            aria-label="Поиск по каталогу"
          />
          <button type="submit" className="btn-primary catalog-search-btn">Найти</button>
          {showSuggest && (
            <div
              className="catalog-suggest"
              id="catalog-suggest-listbox"
              role="listbox"
              aria-label="Подсказки поиска"
              onMouseDown={(event) => event.preventDefault()}
            >
              {suggestQuery.isFetching && !suggestQuery.data && (
                <p className="catalog-suggest-note">Ищем…</p>
              )}
              {suggestQuery.isError && (
                <p className="catalog-suggest-note">
                  {suggestQuery.error?.response?.status === 429
                    ? 'Слишком много запросов. Подождите немного.'
                    : 'Подсказки временно недоступны'}
                </p>
              )}
              {!suggestQuery.isFetching && !suggestQuery.isError && suggestQuery.data && suggestions.length === 0 && (
                <p className="catalog-suggest-note">Ничего не нашли</p>
              )}
              {suggestions.map((item, index) => (
                <button
                  key={item.key}
                  id={`catalog-suggestion-${index}`}
                  type="button"
                  role="option"
                  aria-selected={suggestActive === index}
                  tabIndex={-1}
                  className={`catalog-suggest-item${suggestActive === index ? ' is-active' : ''}`}
                  onMouseEnter={() => setSuggestActive(index)}
                  onClick={() => goSuggestion(item)}
                >
                  <span className="catalog-suggest-label">{item.label}</span>
                  <span className="catalog-suggest-meta">{item.meta}</span>
                </button>
              ))}
              <p className="catalog-suggest-note catalog-suggest-note--hint">
                Enter — результаты каталога, Esc — закрыть
              </p>
            </div>
          )}
        </form>
        <button type="button" className="btn-ghost catalog-add-btn" onClick={openAdd}>
          Добавить фильм
        </button>
      </div>

      <div className="catalog-filters" aria-label="Фильтры каталога">
        <div className="catalog-field catalog-field--genre">
          <span className="catalog-label">Жанр</span>
          <CustomSelect
            size="sm"
            value={genre}
            onChange={(value) => updateParam('genre', value)}
            options={[
              { value: '', label: 'Все жанры' },
              ...facets.genres.map(item => ({ value: item.value, label: item.value }))
            ]}
            ariaLabel="Жанр"
          />
        </div>

        <label className="catalog-field catalog-field--years">
          <span className="catalog-label">Год</span>
          <span className="catalog-years">
            <input
              className="catalog-input catalog-input--year"
              inputMode="numeric"
              value={yearFromDraft}
              onChange={(event) => setYearFromDraft(event.target.value)}
              onBlur={() => applyYear('yearFrom', yearFromDraft)}
              onKeyDown={(event) => { if (event.key === 'Enter') applyYear('yearFrom', yearFromDraft); }}
              placeholder={facets.years.min || 'от'}
              aria-label="Год от"
            />
            <span className="catalog-dash">—</span>
            <input
              className="catalog-input catalog-input--year"
              inputMode="numeric"
              value={yearToDraft}
              onChange={(event) => setYearToDraft(event.target.value)}
              onBlur={() => applyYear('yearTo', yearToDraft)}
              onKeyDown={(event) => { if (event.key === 'Enter') applyYear('yearTo', yearToDraft); }}
              placeholder={facets.years.max || 'до'}
              aria-label="Год до"
            />
          </span>
        </label>

        <div className="catalog-field">
          <span className="catalog-label">Оценки</span>
          <CustomSelect
            size="sm"
            value={rated}
            onChange={(value) => updateParam('rated', value)}
            options={[
              { value: '', label: 'Все фильмы' },
              { value: '1', label: 'С оценками' },
              { value: '2', label: 'Больше одной оценки' },
              { value: '0', label: 'Без оценок' }
            ]}
            ariaLabel="Оценки"
          />
        </div>

        <div className="catalog-field">
          <span className="catalog-label">Сортировка</span>
          <CustomSelect
            size="sm"
            value={sort}
            onChange={(value) => updateParam('sort', value)}
            options={SORTS}
            ariaLabel="Сортировка"
          />
        </div>

        {hasFilters && (
          <button type="button" className="catalog-reset" onClick={resetFilters}>
            Сбросить
          </button>
        )}
      </div>

      {chips.length > 0 && (
        <div className="catalog-chips">
          {chips.map(chip => (
            <button key={chip.key} type="button" className="catalog-chip" onClick={() => removeChip(chip.key)}>
              {chip.label}<span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}

      {/* «Для вас» — отдельный горизонтальный ряд над сеткой. Не участвует в
          фильтрах и не сдвигает их: это рекомендации, а не результат выборки. */}
      <CatalogForYou />

      {error && <div className="catalog-error" role="alert">{error}</div>}

      {loading ? (
        <div className="catalog-grid" aria-busy="true" aria-label="Загрузка каталога">
          {Array.from({ length: PAGE_SIZE }, (_, index) => (
            <div className="catalog-skel-card" key={index}>
              <div className="catalog-skel-poster" />
              <div className="catalog-skel-line" />
              <div className="catalog-skel-line catalog-skel-line--short" />
            </div>
          ))}
        </div>
      ) : films.length === 0 ? (
        <div className="catalog-empty">
          <p>Ничего не нашли.</p>
          <button type="button" className="btn-primary" onClick={openTmdbSearch}>Найти в TMDB</button>
          {hasFilters ? (
            <button type="button" className="btn-ghost" onClick={resetFilters}>Сбросить фильтры</button>
          ) : (
            <button type="button" className="btn-ghost" onClick={openAdd}>Добавить фильм</button>
          )}
        </div>
      ) : (
        <>
          <div className="catalog-grid">
            {films.map(film => {
              const score = film[scoreField];
              return (
                <Link to={`/film/${film._id}`} key={film._id} className="catalog-card">
                  <div className="catalog-poster">
                    <PosterImage
                      poster={film.poster}
                      posterColor={film.posterColor}
                      alt={film.title}
                      size="w342"
                      sizes="(max-width: 620px) 45vw, 200px"
                    />
                  </div>
                  <div className="catalog-card-title">{film.title}</div>
                  <div className="catalog-card-meta">
                    <span>{film.year || '—'}</span>
                    <span className={`catalog-card-score${Number.isFinite(score) ? '' : ' is-empty'}`}>
                      {Number.isFinite(score) ? score.toFixed(1) : '—'}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="catalog-more">
            {films.length < total ? (
              <button
                type="button"
                className="btn-ghost"
                onClick={loadMore}
                disabled={loadingMore || isPlaceholderData}
              >
                {loadingMore ? 'Загрузка…' : 'Загрузить ещё'}
              </button>
            ) : (
              <span className="catalog-end">— Это все фильмы, неужели не нашлось подходящего?!) ({films.length}) —</span>
            )}
            <span className="catalog-count">Показано {films.length} из {total}</span>
          </div>
        </>
      )}

      {addOpen && (
        <div className="modal-overlay" onClick={() => setAddOpen(false)}>
          <div
            className="modal-content catalog-modal"
            ref={addModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="catalogImportTitle"
            tabIndex={-1}
            onClick={(event) => event.stopPropagation()}
          >
            <button type="button" className="modal-close" onClick={() => setAddOpen(false)} aria-label="Закрыть">×</button>
            <p className="catalog-kicker">Новый фильм</p>
            <h2 className="catalog-modal-title" id="catalogImportTitle">Найти в TMDB</h2>
            <form className="catalog-modal-search" onSubmit={searchTmdb}>
              <input
                className="catalog-input"
                type="search"
                value={tmdbQuery}
                onChange={(event) => setTmdbQuery(event.target.value)}
                placeholder="Название фильма"
                aria-label="Название фильма"
                autoFocus
              />
              <button type="submit" className="btn-primary" disabled={tmdbLoading}>
                {tmdbLoading ? 'Рыскаем по архивам…' : 'Найти'}
              </button>
            </form>
            {tmdbError && <div className="catalog-error" role="alert">{tmdbError}</div>}
            {tmdbResults.length > 0 && (
              <div className="catalog-tmdb-list">
                {tmdbResults.map(item => (
                  <div key={item.tmdbId} className="catalog-tmdb-row">
                    <PosterImage
                      poster={item.posterPath}
                      alt={item.title}
                      size="w92"
                      sizes="92px"
                      width={92}
                      height={138}
                      loading="eager"
                    />
                    <div className="catalog-tmdb-info">
                      <strong>{item.title}</strong>
                      <span>{item.year || '—'}</span>
                    </div>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => importTmdb(item.tmdbId)}
                      disabled={Boolean(importingId)}
                    >
                      {importingId === item.tmdbId ? 'Добавляем… Спасибо, очень интересный выбор' : 'Добавить'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default CatalogPage;
