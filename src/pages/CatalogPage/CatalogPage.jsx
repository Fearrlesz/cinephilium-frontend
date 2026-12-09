import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../api/client';
import { openLoginPrompt } from '../../utils/authPrompt';
import { getPosterUrl, handleImgError, PLACEHOLDER } from '../../utils/posterUrl';
import useModal from '../../hooks/useModal';
import Seo from '../../components/Seo/Seo';
import CustomSelect from '../../components/CustomSelect/CustomSelect';
import './CatalogPage.css';

const PAGE_SIZE = 20;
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

  const [films, setFilms] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [facets, setFacets] = useState({ genres: [], years: { min: null, max: null } });

  const [queryDraft, setQueryDraft] = useState(q);
  const [yearFromDraft, setYearFromDraft] = useState(yearFrom);
  const [yearToDraft, setYearToDraft] = useState(yearTo);
  const inputRef = useRef(null);
  const loadedPageRef = useRef(0);
  const aliveRef = useRef(true);

  const filterKey = useMemo(
    () => [q, genre, yearFrom, yearTo, rated, sort].join('|'),
    [q, genre, yearFrom, yearTo, rated, sort]
  );

  const baseParams = useMemo(() => {
    const next = { limit: PAGE_SIZE, sort };
    if (q) next.q = q;
    if (genre) next.genre = genre;
    if (yearFrom) next.yearFrom = yearFrom;
    if (yearTo) next.yearTo = yearTo;
    if (rated) next.rated = rated;
    return next;
  }, [q, genre, yearFrom, yearTo, rated, sort]);

  useEffect(() => {
    aliveRef.current = true;
    api.get('/films/facets')
      .then(res => { if (aliveRef.current) setFacets(res.data || { genres: [], years: {} }); })
      .catch(() => {});
    return () => { aliveRef.current = false; };
  }, []);

  useEffect(() => { setQueryDraft(q); }, [q]);
  useEffect(() => { setYearFromDraft(yearFrom); }, [yearFrom]);
  useEffect(() => { setYearToDraft(yearTo); }, [yearTo]);

  useEffect(() => {
    if (params.get('focus') === 'search') inputRef.current?.focus();
  }, [params]);

  // Смена фильтров сбрасывает page в URL, но сам loadedPageRef нужно
  // обнулить до загрузки: иначе страница 1 после фильтра останется старой.
  useEffect(() => {
    loadedPageRef.current = 0;
  }, [filterKey]);

  // DECISION: deep-link ?page=N открывает именно эту страницу. Раньше каталог
  // последовательно грузил 1..N, чтобы «Загрузить ещё» не дублировал фильмы;
  // теперь total приходит в pagination, а loadedPageRef защищает от повторной
  // загрузки после loadMore.
  useEffect(() => {
    if (loadedPageRef.current === page) return undefined;

    let alive = true;
    setLoading(true);
    setError('');

    api.get('/films', { params: { ...baseParams, page } })
      .then(response => {
        if (!alive) return;
        const list = Array.isArray(response.data?.films) ? response.data.films : [];
        setFilms(list);
        setTotal(response.data?.pagination?.total ?? list.length);
        loadedPageRef.current = page;
      })
      .catch(err => {
        if (!alive) return;
        console.error('Ошибка каталога:', err);
        setError('Не удалось загрузить каталог. Попробуйте позже. Сорян...');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => { alive = false; };
  }, [filterKey, page, baseParams]);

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
    updateParam('q', queryDraft.trim());
  };

  const applyYear = (name, value) => {
    const digits = String(value).replace(/\D/g, '').slice(0, 4);
    updateParam(name, digits.length === 4 ? digits : '');
  };

  const resetFilters = () => setParams(new URLSearchParams());

  const loadMore = async () => {
    if (loadingMore || loading || films.length >= total) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const { data } = await api.get('/films', { params: { ...baseParams, page: nextPage } });
      setFilms(prev => mergeFilms(prev, Array.isArray(data?.films) ? data.films : []));
      setTotal(data?.pagination?.total ?? total);
      loadedPageRef.current = nextPage;
      const next = new URLSearchParams(params);
      next.set('page', String(nextPage));
      setParams(next);
    } catch (err) {
      console.error('Ошибка догрузки каталога:', err);
      setError('Не удалось загрузить ещё. Попробуйте позже. Упс...');
    } finally {
      setLoadingMore(false);
    }
  };

  const chips = [];
  if (q) chips.push({ key: 'q', label: `Поиск: ${q}` });
  if (genre) chips.push({ key: 'genre', label: genre });
  if (yearFrom || yearTo) chips.push({ key: 'years', label: `${yearFrom || '…'}–${yearTo || '…'}` });
  if (rated) chips.push({ key: 'rated', label: rated === '1' ? 'С оценками' : 'Без оценок' });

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
            onChange={(event) => setQueryDraft(event.target.value)}
            placeholder="Поиск по каталогу"
            aria-label="Поиск по каталогу"
          />
          <button type="submit" className="btn-primary catalog-search-btn">Найти</button>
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
          <p>Ничего не найдено. Похоже, такого в каталоге нет! Может, пополните его?)</p>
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
                    <img src={getPosterUrl(film.poster)} alt={film.title} loading="lazy" onError={handleImgError} />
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
              <button type="button" className="btn-ghost" onClick={loadMore} disabled={loadingMore}>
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
                    <img
                      src={item.posterPath ? getPosterUrl(`https://image.tmdb.org/t/p/w92${item.posterPath}`) : PLACEHOLDER}
                      alt={item.title}
                      onError={handleImgError}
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
