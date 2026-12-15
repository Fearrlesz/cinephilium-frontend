// Постеры всегда идут через наш бэкенд: image.tmdb.org из России недоступен,
// поэтому прямые ссылки TMDB в браузере не загружаются ни с VPN, ни без него.
import { normalizeApiUrl, normalizeBackendOrigin } from './backendUrl';

const API_URL = normalizeApiUrl(process.env.REACT_APP_API_URL);
const API_ORIGIN = normalizeBackendOrigin(process.env.REACT_APP_BACKEND_URL || API_URL);

const TMDB_PREFIX = 'https://image.tmdb.org/t/p/';
const PROXY_PATH = '/api/tmdb-image';
// Формат просим явно. Серверный `auto` смотрит на Accept и может выбрать
// формат, который на 0.1 vCPU кодируется в десятки раз дольше (AVIF), из-за
// чего страница фильма с 20–30 постерами вешает весь бэкенд. WebP дешевле
// на порядок и поддерживается всеми целевыми браузерами.
const PROXY_FORMAT = 'webp';

// Размеры TMDB для srcset. Сетке каталога на 200 px хватает w342 при DPR 2,
// но браузер сам выберет нужный вариант из набора — здесь важно не отдавать
// всем один w500.
export const POSTER_SIZES = Object.freeze(['w92', 'w185', 'w342', 'w500', 'w780']);

const POSTER_SIZE_WIDTHS = Object.freeze({
  w92: 92,
  w185: 185,
  w342: 342,
  w500: 500,
  w780: 780
});

// Пропорции постера TMDB (2:3) и ширина по умолчанию для width/height.
// Атрибуты нужны, чтобы браузер зарезервировал место до загрузки (CLS).
export const POSTER_ASPECT = 2 / 3;
export const POSTER_WIDTH = 300;
export const POSTER_HEIGHT = Math.round(POSTER_WIDTH / POSTER_ASPECT);

export const PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450" viewBox="0 0 300 450"><rect width="100%" height="100%" fill="#1a1a1a"/><text x="50%" y="50%" fill="#666" font-family="sans-serif" font-size="18" text-anchor="middle" dy=".3em">Нет постера</text></svg>`
);

function proxyUrl(size, path) {
  return `${API_ORIGIN}${PROXY_PATH}?size=${encodeURIComponent(size)}&path=${encodeURIComponent(path)}&fmt=${PROXY_FORMAT}`;
}

function withSize(url, size) {
  if (!size) return url;
  return url.replace(/([?&]size=)[^&]*/, `$1${encodeURIComponent(size)}`);
}

/**
 * Проставляет формат в готовую ссылку прокси. Ссылки с бэкенда
 * (`poster`/`posterUrl`) приходят без `fmt`; если оставить их как есть,
 * прокси уйдёт в `auto` и снова будет решать по Accept.
 */
function withFormat(url) {
  if (!url.includes(PROXY_PATH)) return url;
  if (/([?&])fmt=/.test(url)) return url.replace(/([?&]fmt=)[^&]*/, `$1${PROXY_FORMAT}`);
  return `${url}${url.includes('?') ? '&' : '?'}fmt=${PROXY_FORMAT}`;
}

/**
 * Приводит любой вариант постера к адресу нашего прокси.
 * Понимает: прямую ссылку TMDB, голый путь постера, готовый прокси-адрес
 * (в том числе с localhost из локального .env) и обычные картинки вроде /no-poster.jpg.
 *
 * Третий аргумент `size` — принудительный размер для всех веток; без него
 * поведение прежнее (w500 для голых путей и легаси-ссылок).
 */
export function getPosterUrl(poster, fallbackSize = 'w500', size = '') {
  if (!poster || typeof poster !== 'string') return PLACEHOLDER;

  // Уже наш прокси — относительный путь.
  if (poster.startsWith(PROXY_PATH)) {
    return withFormat(withSize(`${API_ORIGIN}${poster}`, size));
  }

  // Наш прокси с чужим/локальным хостом — подменяем только origin.
  if (poster.includes(`${PROXY_PATH}?`)) {
    return withFormat(withSize(poster.replace(/^https?:\/\/[^/]+/i, API_ORIGIN), size));
  }

  // Старый алиас бэкенда /api/poster/<size>/<path>.
  if (poster.startsWith('/api/poster/')) {
    const alias = poster.replace(/^\/api\/poster\/[^/]+/, `/api/poster/${size || fallbackSize}`);
    return `${API_ORIGIN}${alias}${alias.includes('?') ? '&' : '?'}fmt=${PROXY_FORMAT}`;
  }

  // Прямая ссылка TMDB: переводим на прокси.
  if (poster.startsWith(TMDB_PREFIX)) {
    const rest = poster.slice(TMDB_PREFIX.length); // например w500/abc.jpg
    const slash = rest.indexOf('/');
    const posterSize = size || (slash > 0 ? rest.slice(0, slash) : fallbackSize);
    const path = slash > 0 ? rest.slice(slash) : `/${rest}`;
    return proxyUrl(posterSize, path);
  }

  // Голый путь постера TMDB (/9gk7adHYeDvHkCSEqAvQNLV5Uge.jpg),
  // но не локальная заглушка вроде /no-poster.jpg.
  if (/^\/[A-Za-z0-9]{15,}\.(jpe?g|png|webp)$/i.test(poster)) {
    return proxyUrl(size || fallbackSize, poster);
  }

  // Локальные адреса из dev-конфига бэкенда.
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(poster)) {
    return poster.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, API_ORIGIN);
  }

  return poster;
}

// Достаём TMDB-путь из любого варианта постера, чтобы собрать srcset.
// Возвращает '' для локальных заглушек и чужих картинок: им srcset не нужен.
function tmdbPathOf(poster) {
  if (!poster || typeof poster !== 'string') return '';

  if (poster.startsWith(TMDB_PREFIX)) {
    const rest = poster.slice(TMDB_PREFIX.length);
    const slash = rest.indexOf('/');
    return slash > 0 ? rest.slice(slash) : `/${rest}`;
  }

  if (/^\/[A-Za-z0-9]{15,}\.(jpe?g|png|webp)$/i.test(poster)) return poster;

  if (poster.includes(`${PROXY_PATH}?`) || poster.startsWith(PROXY_PATH)) {
    try {
      const url = new URL(poster, 'https://cinephilium.local');
      const path = url.searchParams.get('path');
      if (path && /^\/[A-Za-z0-9/_.-]+$/.test(path)) return path;
    } catch {
      return '';
    }
  }

  const alias = poster.match(/^\/api\/poster\/[^/]+(\/.*)$/);
  if (alias) return alias[1];

  return '';
}

/**
 * Адаптивный набор для srcset. `src` — тот же адрес, что вернул бы
 * getPosterUrl (обратная совместимость), `srcSet` — все размеры сразу.
 * Если путь не TMDB, srcSet пустой и браузер грузит один src.
 */
export function getPosterUrlSet(poster, size = 'w500') {
  const src = getPosterUrl(poster, size);
  const path = tmdbPathOf(poster);
  if (!path) return { src, srcSet: '' };

  const srcSet = POSTER_SIZES
    .map(candidate => `${proxyUrl(candidate, path)} ${POSTER_SIZE_WIDTHS[candidate]}w`)
    .join(', ');

  return { src, srcSet };
}

// Цвет плейсхолдера приходит с бэкенда (Film.posterColor). Проверяем формат
// ещё раз: значение подставляется в style, и мусор из старых документов не
// должен попасть в CSS.
export function posterColorStyle(color) {
  return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)
    ? { backgroundColor: color }
    : undefined;
}

/**
 * Аватар живёт на бэкенде (User.avatar), поэтому относительный путь
 * достраиваем до origin API. Пустая строка = аватар не загружен, карточка
 * покажет инициал.
 */
export function getAvatarUrl(avatar) {
  if (!avatar || typeof avatar !== 'string') return '';
  if (/^(https?:|data:|blob:)/i.test(avatar)) return avatar;
  return `${API_ORIGIN}${avatar.startsWith('/') ? '' : '/'}${avatar}`;
}

export function handleImgError(e) {
  e.currentTarget.onerror = null;
  e.currentTarget.src = PLACEHOLDER;
}
