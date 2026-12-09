import React from 'react';
import { Helmet } from 'react-helmet-async';
import {
  absoluteUrl,
  DEFAULT_DESCRIPTION,
  pageTitle
} from '../../utils/seo';

/**
 * Метаданные страницы: title, description, canonical, Open Graph, Twitter и
 * JSON-LD. Один компонент на все публичные страницы — чтобы og:title и
 * <title> не разъезжались, как это было с императивным useDocumentTitle.
 *
 * react-helmet-async сам дедуплицирует теги: при переходе между страницами
 * старые og:* удаляются, а не копятся в <head>.
 *
 * @param {string} title       Заголовок без бренда — бренд допишется сам.
 * @param {string} description Описание для выдачи и превью (до ~160 символов).
 * @param {string} image       Абсолютный URL картинки превью 1200x630.
 * @param {string} type        og:type: website, video.movie, profile.
 * @param {string} canonical   Путь или абсолютный URL; по умолчанию — текущий.
 * @param {boolean} noindex    Закрыть страницу от индексации (приватное/404).
 * @param {object|Array} jsonLd  schema.org разметка.
 */
function Seo({
  title,
  description = DEFAULT_DESCRIPTION,
  image = '',
  type = 'website',
  canonical = '',
  noindex = false,
  jsonLd = null
}) {
  const fullTitle = pageTitle(title);
  const url = absoluteUrl(canonical || (typeof window !== 'undefined' ? window.location.pathname : '/'));
  const desc = description || DEFAULT_DESCRIPTION;

  // JSON-LD может быть массивом графов: фильм + рецензии на одной странице.
  const blocks = (Array.isArray(jsonLd) ? jsonLd : [jsonLd]).filter(Boolean);

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={desc} />
      <link rel="canonical" href={url} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}

      <meta property="og:type" content={type} />
      <meta property="og:site_name" content="Cinephilium" />
      <meta property="og:locale" content="ru_RU" />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={desc} />
      <meta property="og:url" content={url} />
      {image && <meta property="og:image" content={image} />}
      {image && <meta property="og:image:width" content="1200" />}
      {image && <meta property="og:image:height" content="630" />}

      <meta name="twitter:card" content={image ? 'summary_large_image' : 'summary'} />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={desc} />
      {image && <meta name="twitter:image" content={image} />}

      {blocks.map((block, index) => (
        <script key={index} type="application/ld+json">
          {JSON.stringify(block)}
        </script>
      ))}
    </Helmet>
  );
}

export default Seo;
