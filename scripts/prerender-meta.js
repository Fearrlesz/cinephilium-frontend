// Снимки метаданных для статических маршрутов.
//
// ЗАЧЕМ: до выполнения JS в index.html одни и те же теги на всех адресах.
// Поисковик их перезапишет сам, но мессенджеры (Telegram, WhatsApp) и
// превью-боты JS не выполняют — они берут ровно то, что лежит в HTML.
// Скрипт после `react-scripts build` делает копии index.html для известных
// маршрутов и подставляет в <head> правильные title/description/og/canonical.
//
// ПОЧЕМУ НЕ react-snap: он тянет puppeteer 1.x с Chromium 79 и на Node 24
// падает при установке и запуске. Для ботов разница нулевая — тело SPA всё
// равно монтируется только в браузере, а нам нужен корректный <head>.
//
// Динамические страницы (/film/:id и т.п.) так не снять — их ID заранее
// неизвестны. Для них на бэкенде есть /api/seo/shell/*, а vercel.json
// перенаправляет туда только ботов (см. rewrites с user-agent).

const fs = require('fs');
const path = require('path');

const BUILD_DIR = path.join(__dirname, '..', 'build');
const SITE = String(process.env.REACT_APP_SITE_URL || 'https://cinephilium-frontendnew.vercel.app')
  .replace(/\/+$/, '');

const ROUTES = [
  {
    path: '/',
    title: 'Cinephilium — Храм честного кино',
    description: 'Честные оценки фильмов по 15 критериям: техническая и вайб-оценка, рецензии, топы и лента сообщества.'
  },
  {
    path: '/catalog',
    title: 'Каталог фильмов — Cinephilium',
    description: 'Каталог Cinephilium: фильтры по жанру и году, сортировка по технической, вайб- и общей оценке.'
  },
  {
    path: '/editorial',
    title: 'Списки редакции — Cinephilium',
    description: 'Официальные подборки фильмов от команды Cinephilium: тематические коллекции, гид по жанрам и важные фильмы.'
  },
  {
    path: '/top',
    title: 'Топ участников — Cinephilium',
    description: 'Топ участников Cinephilium по вкладу: оценки, рецензии и активность в сообществе.'
  },
  {
    path: '/about',
    title: 'О системе оценки — Cinephilium',
    description: 'Как устроена оценка Cinephilium: 15 критериев в 5 блоках, веса, вайб-оценка и общая формула.'
  },
  {
    path: '/critic',
    title: 'Критик и его рецензии — Cinephilium',
    description: 'Рецензии критика и его топ фильмов на Cinephilium.'
  },
  {
    path: '/privacy',
    title: 'Данные и cookie — Cinephilium',
    description: 'Что Cinephilium хранит, зачем и как это отключить: персональные данные и технические cookie.'
  },
  {
    path: '/contact',
    title: 'Связь с администрацией — Cinephilium',
    description: 'Связь с администрацией Cinephilium: контакты и заявка на доступ к сообществу.'
  }
];

/** Экранирование для атрибутов и текста. */
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Заменяет содержимое тега, а если тега нет — вставляет его перед </head>. */
function replaceTag(html, pattern, tag) {
  if (pattern.test(html)) return html.replace(pattern, tag);
  return html.replace('</head>', `  ${tag}\n</head>`);
}

function metaTag(attr, key, content) {
  return `<meta ${attr}="${key}" content="${escapeHtml(content)}">`;
}

function applyRoute(html, route) {
  const url = `${SITE}${route.path === '/' ? '' : route.path}`;
  // OG-картинка обязана быть абсолютной: Telegram и Facebook относительный
  // путь не разрешают и карточку без картинки не показывают.
  const ogImage = `${SITE}/og-default.png`;
  let out = html;

  out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(route.title)}</title>`);
  out = replaceTag(out, /<meta name="description"[^>]*>/, metaTag('name', 'description', route.description));
  out = replaceTag(out, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${escapeHtml(url)}">`);
  out = replaceTag(out, /<meta property="og:title"[^>]*>/, metaTag('property', 'og:title', route.title));
  out = replaceTag(out, /<meta property="og:description"[^>]*>/, metaTag('property', 'og:description', route.description));
  out = replaceTag(out, /<meta property="og:url"[^>]*>/, metaTag('property', 'og:url', url));
  out = replaceTag(out, /<meta property="og:type"[^>]*>/, metaTag('property', 'og:type', 'website'));
  out = replaceTag(out, /<meta property="og:image"[^>]*>/, metaTag('property', 'og:image', ogImage));
  out = replaceTag(out, /<meta name="twitter:title"[^>]*>/, metaTag('name', 'twitter:title', route.title));
  out = replaceTag(out, /<meta name="twitter:description"[^>]*>/, metaTag('name', 'twitter:description', route.description));
  out = replaceTag(out, /<meta name="twitter:image"[^>]*>/, metaTag('name', 'twitter:image', ogImage));

  return out;
}

function writeRoute(html, route) {
  const dir = route.path === '/' ? BUILD_DIR : path.join(BUILD_DIR, route.path.replace(/^\//, ''));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), applyRoute(html, route), 'utf8');
  return path.join(dir, 'index.html');
}

function main() {
  const shellPath = path.join(BUILD_DIR, 'index.html');
  if (!fs.existsSync(shellPath)) {
    console.error('[prerender-meta] нет build/index.html — сначала npm run build');
    process.exit(1);
  }

  const shell = fs.readFileSync(shellPath, 'utf8');
  let written = 0;

  for (const route of ROUTES) {
    if (route.path === '/') {
      // Корень — сам index.html: перезаписываем его же с подставленными тегами.
      fs.writeFileSync(shellPath, applyRoute(shell, route), 'utf8');
      written += 1;
      continue;
    }
    writeRoute(shell, route);
    written += 1;
  }

  console.log(`[prerender-meta] готово: ${written} снимков метаданных (${SITE})`);
}

if (require.main === module) {
  main();
}

module.exports = { applyRoute, ROUTES, SITE };
