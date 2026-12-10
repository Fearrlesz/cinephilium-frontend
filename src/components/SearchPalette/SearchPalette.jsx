import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import useModal from '../../hooks/useModal';
import useDebouncedValue from '../../hooks/useDebouncedValue';
import { departmentLabel } from '../../utils/credits';
import './SearchPalette.css';

// Событие, а не общий контекст: шапка живёт в SiteLayout, палитра — уровнем выше
// в App, и прокидывать setState через два лэйаута ради одной кнопки дороже, чем
// один window-эвент (тот же приём, что у auth:changed).
export const SEARCH_OPEN_EVENT = 'search:open';

export function openSearchPalette() {
  window.dispatchEvent(new Event(SEARCH_OPEN_EVENT));
}

const HISTORY_KEY = 'cinephilium.search.history';
const HISTORY_SIZE = 5;
const SUGGEST_LIMIT = 8;
const MIN_QUERY = 2;

function readHistory() {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY));
    if (!Array.isArray(raw)) return [];
    return raw.filter(value => typeof value === 'string' && value.trim()).slice(0, HISTORY_SIZE);
  } catch {
    // Приватный режим или битое значение — история просто пустая, поиск работает.
    return [];
  }
}

function pushHistory(query) {
  const next = [query, ...readHistory().filter(value => value !== query)].slice(0, HISTORY_SIZE);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Квота/приватный режим: история не критична для поиска.
  }
  return next;
}

async function fetchSearch(query) {
  const { data } = await api.get('/search', {
    params: { q: query, limit: SUGGEST_LIMIT }
  });
  return data;
}

function scoreLabel(value) {
  return Number.isFinite(value) ? value.toFixed(1) : '';
}

function SearchPalette() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const [history, setHistory] = useState(readHistory);
  const inputRef = useRef(null);

  const close = useCallback(() => setOpen(false), []);
  const panelRef = useModal(close, open);

  const trimmed = query.trim();
  const debounced = useDebouncedValue(trimmed, 200);

  const searchQuery = useQuery({
    queryKey: queryKeys.search({ q: debounced, limit: SUGGEST_LIMIT }),
    queryFn: () => fetchSearch(debounced),
    enabled: open && debounced.length >= MIN_QUERY,
    // Пока грузится следующая строка, не мигаем пустым списком.
    placeholderData: keepPreviousData,
    staleTime: 30_000
  });

  const data = searchQuery.data;

  const sections = useMemo(() => {
    const films = (data?.films || []).map(film => ({
      key: `film-${film._id}`,
      href: `/film/${film._id}`,
      label: film.title || '',
      meta: [film.year ? String(film.year) : '', scoreLabel(film.averageCombined)]
        .filter(Boolean)
        .join(' · ')
    }));

    const persons = (data?.persons || [])
      .filter(person => person.id)
      .map(person => ({
        key: `person-${person.id}`,
        href: `/person/${person.id}`,
        label: person.name || '',
        meta: departmentLabel(person.department)
      }));

    const studios = (data?.studios || [])
      .filter(studio => studio.id)
      .map(studio => ({
        key: `studio-${studio.id}`,
        href: `/studio/${studio.id}`,
        label: studio.name || '',
        meta: studio.country || ''
      }));

    let index = 0;
    return [
      { key: 'films', title: 'Фильмы', items: films },
      { key: 'persons', title: 'Люди', items: persons },
      { key: 'studios', title: 'Студии', items: studios }
    ]
      .filter(section => section.items.length > 0)
      .map(section => ({
        ...section,
        items: section.items.map(item => ({ ...item, index: index++ }))
      }));
  }, [data]);

  const flat = useMemo(() => sections.flatMap(section => section.items), [sections]);

  // Новый запрос — новая выдача: старая подсветка указывала бы на чужую строку.
  useEffect(() => {
    setActive(-1);
  }, [debounced, data]);

  useEffect(() => {
    const handleKeyDown = event => {
      const isShortcut = (event.metaKey || event.ctrlKey) && !event.altKey &&
        String(event.key).toLowerCase() === 'k';
      if (!isShortcut) return;
      event.preventDefault();
      setOpen(true);
    };

    const handleOpen = () => setOpen(true);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener(SEARCH_OPEN_EVENT, handleOpen);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener(SEARCH_OPEN_EVENT, handleOpen);
    };
  }, []);

  // Свежая история при каждом открытии: её могли изменить в соседней вкладке.
  useEffect(() => {
    if (!open) return;
    setHistory(readHistory());
    setQuery('');
    setActive(-1);
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const openSearchPage = useCallback(text => {
    const value = text.trim();
    if (!value) return;
    setHistory(pushHistory(value));
    setOpen(false);
    navigate(`/catalog?q=${encodeURIComponent(value)}`);
  }, [navigate]);

  const openEntity = useCallback(item => {
    if (!item) return;
    if (trimmed) setHistory(pushHistory(trimmed));
    setOpen(false);
    navigate(item.href);
  }, [navigate, trimmed]);

  const handleKeyDown = event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!flat.length) return;
      setActive(current => (current + 1) % flat.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!flat.length) return;
      setActive(current => (current <= 0 ? flat.length - 1 : current - 1));
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (active >= 0 && flat[active]) openEntity(flat[active]);
      else openSearchPage(trimmed);
    }
  };

  // aria-live объявляет только факт: посимвольное чтение выдачи перебивало бы ввод.
  let live = '';
  if (trimmed.length >= MIN_QUERY) {
    if (searchQuery.isFetching && !data) live = 'Идёт поиск';
    else if (data) live = data.total > 0 ? `Найдено результатов: ${data.total}` : 'Ничего не нашли';
  }

  const showHistory = trimmed.length < MIN_QUERY && history.length > 0 && !data;

  if (!open) return null;

  const activeOption = active >= 0 ? flat[active] : null;

  return (
    <div
      className="sp-overlay"
      onMouseDown={event => {
        // mousedown, а не click: закрытие по клику мимо не должно срабатывать
        // после того, как панель уже начала закрываться изнутри.
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        className="sp-panel"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Поиск по фильмам, людям и студиям"
        tabIndex={-1}
      >
        <div className="sp-input-row">
          <input
            ref={inputRef}
            className="sp-input"
            type="text"
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Фильм, человек или студия"
            aria-label="Поиск по фильмам, людям и студиям"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={flat.length > 0}
            aria-controls="search-palette-listbox"
            aria-activedescendant={activeOption ? `search-option-${activeOption.index}` : undefined}
            aria-keyshortcuts="Control+K Meta+K"
            autoComplete="off"
            autoFocus
          />
          <kbd className="sp-kbd">Esc</kbd>
        </div>

        <div className="sp-live" aria-live="polite" role="status">{live}</div>

        <div className="sp-body">
          {showHistory && (
            <div className="sp-history">
              <p className="sp-section-title">Последние запросы</p>
              {history.map(item => (
                <button
                  key={item}
                  type="button"
                  className="sp-history-item"
                  onClick={() => {
                    setQuery(item);
                    inputRef.current?.focus();
                  }}
                >
                  {item}
                </button>
              ))}
            </div>
          )}

          {trimmed.length > 0 && trimmed.length < MIN_QUERY && (
            <p className="sp-hint">Введите ещё один символ</p>
          )}

          {trimmed.length >= MIN_QUERY && searchQuery.isFetching && !data && (
            <p className="sp-hint">Ищем…</p>
          )}

          {trimmed.length >= MIN_QUERY && data && flat.length === 0 && !searchQuery.isFetching && (
            <div className="sp-empty">
              <p>Ничего не нашли.</p>
              <button type="button" className="sp-empty-link" onClick={() => openSearchPage(trimmed)}>
                Открыть каталог с запросом «{trimmed}»
              </button>
            </div>
          )}

          {flat.length > 0 && (
            <div id="search-palette-listbox" role="listbox" aria-label="Результаты поиска">
              {sections.map(section => (
                <div className="sp-section" role="group" aria-label={section.title} key={section.key}>
                  <p className="sp-section-title">{section.title}</p>
                  {section.items.map(item => (
                    <button
                      key={item.key}
                      id={`search-option-${item.index}`}
                      type="button"
                      role="option"
                      aria-selected={active === item.index}
                      tabIndex={-1}
                      className={`sp-option${active === item.index ? ' is-active' : ''}`}
                      onMouseEnter={() => setActive(item.index)}
                      onClick={() => openEntity(item)}
                    >
                      <span className="sp-option-main">{item.label}</span>
                      {item.meta && <span className="sp-option-meta">{item.meta}</span>}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="sp-foot">
          <span>Стрелки — выбор</span>
          <span>Enter — перейти</span>
          <span>Esc — закрыть</span>
        </div>
      </div>
    </div>
  );
}

export default SearchPalette;