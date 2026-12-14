import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import './FilmPicker.css';

async function searchFilms(query) {
  const { data } = await api.get('/search', { params: { q: query, limit: 8 } });
  return Array.isArray(data?.films) ? data.films : [];
}

/**
 * Поиск фильма для добавления в список или слот любимых.
 *
 * Отдельный компонент, потому что одинаковый поиск нужен в двух местах.
 * Источник — общий /api/search: подсказки совпадают с каталогом и палитрой.
 */
function FilmPicker({
  placeholder = 'Найти фильм…',
  buttonLabel = 'Найти',
  onSelect,
  disabled = false,
  autoFocus = false
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const debounced = useDebouncedValue(query.trim(), 200);

  const searchQuery = useQuery({
    queryKey: queryKeys.search({ q: debounced, limit: 8, scope: 'film-picker' }),
    queryFn: () => searchFilms(debounced),
    enabled: open && debounced.length >= 2,
    staleTime: 60_000
  });

  const films = searchQuery.data || [];

  const choose = film => {
    if (!film?._id) return;
    onSelect?.(film);
    setQuery('');
    setOpen(false);
  };

  return (
    <div className="film-picker">
      <div className="film-picker-row">
        <input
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
          aria-label={placeholder}
        />
        <button
          type="button"
          className="film-picker-submit"
          onClick={() => setOpen(true)}
          disabled={disabled}
        >
          {buttonLabel}
        </button>
      </div>

      {open && debounced.length >= 2 && (
        <div className="film-picker-results">
          {searchQuery.isPending && <p className="film-picker-note">Ищем…</p>}
          {searchQuery.isError && <p className="film-picker-note">Поиск недоступен</p>}
          {!searchQuery.isPending && !searchQuery.isError && films.length === 0 && (
            <p className="film-picker-note">Ничего не найдено</p>
          )}
          {films.map(film => (
            <button
              key={film._id}
              type="button"
              className="film-picker-option"
              onClick={() => choose(film)}
            >
              <span className="film-picker-name">{film.title}</span>
              {film.year && <span className="film-picker-year">{film.year}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default FilmPicker;
