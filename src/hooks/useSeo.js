import { useEffect } from 'react';
import { absoluteUrl, DEFAULT_DESCRIPTION, pageTitle } from '../utils/seo';

// Императивный вариант метаданных — для случаев, когда <Seo /> неудобен:
// заголовок зависит от состояния внутри эффекта, страница рендерится вне
// React-дерева или компонент не может вернуть JSX (например, утилита).
//
// DECISION: по умолчанию страницы используют <Seo />. Дублировать логику
// между компонентом и хуком нельзя, поэтому хук сознательно минимален: он
// ставит только теги, которые невозможно отложить, и не пытается заменить
// Helmet (JSON-LD здесь не поддерживается).

function upsertMeta(attr, key, content) {
  let tag = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function upsertLink(rel, href) {
  let tag = document.head.querySelector(`link[rel="${rel}"]`);
  if (!tag) {
    tag = document.createElement('link');
    tag.setAttribute('rel', rel);
    document.head.appendChild(tag);
  }
  tag.setAttribute('href', href);
}

/**
 * Ставит title/description/canonical/og:* из эффекта.
 *
 * @param {object} options
 * @param {string} options.title
 * @param {string} [options.description]
 * @param {string} [options.canonical] Путь или абсолютный URL.
 * @param {string} [options.image]
 * @param {string} [options.type]
 * @param {boolean} [options.noindex]
 */
export default function useSeo({
  title,
  description = DEFAULT_DESCRIPTION,
  canonical = '',
  image = '',
  type = 'website',
  noindex = false
} = {}) {
  useEffect(() => {
    const fullTitle = pageTitle(title);
    const desc = description || DEFAULT_DESCRIPTION;
    const url = absoluteUrl(canonical || window.location.pathname);

    document.title = fullTitle;
    upsertMeta('name', 'description', desc);
    upsertLink('canonical', url);

    upsertMeta('property', 'og:type', type);
    upsertMeta('property', 'og:site_name', 'Cinephilium');
    upsertMeta('property', 'og:locale', 'ru_RU');
    upsertMeta('property', 'og:title', fullTitle);
    upsertMeta('property', 'og:description', desc);
    upsertMeta('property', 'og:url', url);

    if (image) {
      upsertMeta('property', 'og:image', image);
      upsertMeta('name', 'twitter:image', image);
      upsertMeta('name', 'twitter:card', 'summary_large_image');
    } else {
      upsertMeta('name', 'twitter:card', 'summary');
    }

    if (noindex) {
      upsertMeta('name', 'robots', 'noindex, nofollow');
    }
  }, [title, description, canonical, image, type, noindex]);
}
