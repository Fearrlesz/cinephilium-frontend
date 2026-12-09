// Помощники для метаданных: абсолютные URL, тексты для превью, JSON-LD.
//
// DECISION: SEO-значения считаются от публичного домена фронтенда
// (window.location.origin), а не от API. Canonical и sitemap обязаны совпадать
// по хосту, иначе Google считает их разными сайтами. API-хост нужен только для
// картинки OG — её отдаёт бэкенд.

import api from '../api/client';
import { getPosterUrl } from './posterUrl';

export const BRAND = 'Cinephilium';
export const DEFAULT_DESCRIPTION =
  'Cinephilium — сообщество честного кино: 15 критериев оценки, вайб-оценка, рецензии и топы фильмов.';

/** Публичный адрес сайта: переменная окружения, иначе текущий origin. */
export function siteUrl() {
  const configured = String(process.env.REACT_APP_SITE_URL || '').replace(/\/+$/, '');
  if (configured) return configured;
  if (typeof window !== 'undefined' && window.location) {
    return `${window.location.protocol}//${window.location.host}`;
  }
  return 'http://localhost:3000';
}

/** Абсолютный URL страницы по пути. Внешние ссылки не трогаем. */
export function absoluteUrl(path = '/') {
  if (!path) return siteUrl();
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteUrl()}${path.startsWith('/') ? '' : '/'}${path}`;
}

/** Хост API без хвоста /api — из него собирается адрес OG-картинки. */
export function apiOrigin() {
  const base = String(api?.defaults?.baseURL || '');
  return base.replace(/\/api\/?$/, '').replace(/\/+$/, '');
}

/**
 * Адрес OG-картинки фильма. v= — отпечаток агрегатов: когда оценка меняется,
 * меняется и URL, и мессенджер перестаёт показывать старую цифру из своего кэша.
 */
export function filmOgImage(film) {
  if (!film?._id) return '';
  const origin = apiOrigin();
  if (!origin) return '';

  const stats = film.stats || {};
  const version = `${Math.round(Number(stats.averageCombined) || 0)}-${Number(stats.fullCount) || 0}`;
  return `${origin}/api/og/film/${film._id}.png?v=${version}`;
}

/** Брендовая карточка 1200x630 для страниц без своей картинки. */
export function defaultOgImage() {
  return absoluteUrl('/og-default.png');
}

/** Обрезает текст до limit символов по границе слова и убирает переносы. */
export function truncateDescription(text, limit = 160) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= limit) return clean;

  const slice = clean.slice(0, limit - 1);
  const cut = slice.lastIndexOf(' ');
  return `${(cut > limit * 0.6 ? slice.slice(0, cut) : slice).trim()}…`;
}

/** Полный заголовок вкладки: «<Название> — Cinephilium». */
export function pageTitle(title) {
  const clean = String(title || '').trim();
  if (!clean) return BRAND;
  return clean.includes(BRAND) ? clean : `${clean} — ${BRAND}`;
}

function personLd(name, id) {
  if (!name) return null;
  const person = { '@type': 'Person', name };
  const path = id ? `/person/${id}` : '';
  if (path) person.url = absoluteUrl(path);
  return person;
}

/**
 * JSON-LD фильма. AggregateRating появляется ТОЛЬКО при fullCount > 0: с нулём
 * поисковики нарисовали бы ложные звёзды, а снимать разметку задним числом
 * Google не любит.
 */
export function buildMovieJsonLd(film, { cast = [], director = null } = {}) {
  if (!film?._id) return null;

  const stats = film.stats || {};
  const fullCount = Number(stats.fullCount) || 0;
  const average = Number(stats.averageCombined) || 0;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Movie',
    name: film.title || '',
    url: absoluteUrl(`/film/${film._id}`)
  };

  if (film.description) jsonLd.description = truncateDescription(film.description, 300);
  if (film.year) jsonLd.datePublished = String(film.year);
  if (Array.isArray(film.genres) && film.genres.length) jsonLd.genre = film.genres;
  if (film.runtime) jsonLd.duration = `PT${Number(film.runtime) || 0}M`;

  const poster = film.poster ? getPosterUrl(film.poster, 'w500') : '';
  if (poster) jsonLd.image = poster;

  // Старые записи приходят со строкой в director, новые — с объектом {id, name}.
  const directorName = typeof director === 'string' ? director : director?.name;
  const directorId = typeof director === 'object' ? director?.id : null;
  if (directorName) jsonLd.director = [personLd(directorName, directorId)];

  const actors = (cast || [])
    .filter(person => person?.name)
    .slice(0, 5)
    .map(person => personLd(person.name, person.id));
  if (actors.length) jsonLd.actor = actors;

  if (fullCount > 0) {
    jsonLd.aggregateRating = {
      '@type': 'AggregateRating',
      // Оценка на сайте — 0–100, в разметке — привычные 0–10.
      ratingValue: (average / 10).toFixed(1),
      ratingCount: fullCount,
      bestRating: 10,
      worstRating: 1
    };
  }

  return jsonLd;
}

/** JSON-LD рецензии для страницы фильма. */
export function buildReviewJsonLd(review, film) {
  if (!review || !review.title) return null;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Review',
    name: review.title,
    reviewBody: truncateDescription(review.text || '', 500),
    itemReviewed: {
      '@type': 'Movie',
      name: film?.title || '',
      url: film?._id ? absoluteUrl(`/film/${film._id}`) : undefined
    }
  };

  const authorName = review.user?.nickname || review.nickname;
  if (authorName) jsonLd.author = { '@type': 'Person', name: authorName };
  if (review.createdAt) jsonLd.datePublished = new Date(review.createdAt).toISOString();

  const score = Number(review.rating?.combinedScore ?? review.combinedScore);
  if (Number.isFinite(score) && score > 0) {
    jsonLd.reviewRating = {
      '@type': 'Rating',
      ratingValue: (score / 10).toFixed(1),
      bestRating: 10,
      worstRating: 1
    };
  }

  return jsonLd;
}
