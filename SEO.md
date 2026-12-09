# SEO и превью ссылок

Что именно отдаётся поисковикам и мессенджерам, где это живёт и как проверить.
Коротко: `<Seo />` на клиенте покрывает поисковики, которые выполняют JS;
статичные снимки `<head>` и `/api/seo/shell/*` покрывают ботов, которые JS не
выполняют (Telegram, WhatsApp, Discord, Slack, VK).

## Метаданные в приложении

`src/components/Seo/Seo.jsx` — единственный источник тегов: `<title>`,
description, canonical, Open Graph, Twitter Card и JSON-LD. Каждая публичная
страница рендерит его один раз; старый императивный `useDocumentTitle` оставлен
только ради совместимости и больше нигде не вызывается.

| Страница | title | canonical | индексация |
| --- | --- | --- | --- |
| `/` | «Храм честного кино» | `/` | index |
| `/film/:id` | «{название} ({год}) — оценки и рецензии» | `/film/:id` | index |
| `/catalog` | «Каталог фильмов» + активные фильтры | `/catalog?<текущие фильтры>` | index |
| `/person/:id` | имя персоны | `/person/:id` | index |
| `/studio/:id` | название студии | `/studio/:id` | index |
| `/top`, `/about`, `/privacy`, `/critic` | название раздела | путь раздела | index |
| `/user/:id` | «{ник} — профиль участника» | `/user/:id` | `noindex`, если профиль скрыт или это свой профиль |
| 404 | «Такой страницы нет» | — | `noindex, nofollow` |

JSON-LD: `Movie` с `AggregateRating` только при `fullCount > 0`, `Person`,
`Organization`, `Review` для первых трёх рецензий на странице фильма.

## Что пререндерится

`scripts/prerender-meta.js` (шаг `postbuild`) после сборки копирует
`build/index.html` в подпапки маршрутов и подставляет в `<head>` нужные теги:
`/`, `/catalog`, `/top`, `/about`, `/critic`, `/privacy`, `/contact`. Итог — семь
HTML-файлов, по одному на маршрут.

Тело страницы не пререндерится: `react-snap` и `prerender-spa-plugin` не
используются. Причина — `react-snap` тянет puppeteer 1.x с Chromium 79, который
не запускается на актуальном Node, а выигрыш для ботов нулевой: им нужен
`<head>`, а не разметка. Полноценный SSR потребовал бы отдельного Node-процесса
под фронтенд.

Страницы с ID (`/film/:id`, `/person/:id`, `/studio/:id`) заранее не снять.
Для них `vercel.json` отправляет ботов на `/api/seo/shell/*`: бэкенд берёт
`index.html` фронтенда, подставляет метаданные и отдаёт HTML. Браузер по тому же
адресу получает обычный `index.html` и монтирует SPA.

## OG-картинки

Бэкенд рисует PNG 1200×630 через satori + resvg:

- `GET /api/og/film/:id.png` — постер, название, год, жанры, крупная оценка;
- `GET /api/og/review/:id.png` — рецензия с оценкой автора.

`Cache-Control: public, max-age=31536000, immutable`, ETag, ответ на
`If-None-Match` — 304. Готовые картинки кэшируются в памяти: до 200 штук и до
96 МБ. Холодный рендер — 40–140 мс, повторная отдача из кэша — меньше 300 мс.

Заглушка для страниц без своей картинки — `public/og-default.png`.
Адрес OG-картинки фильма содержит `?v=<оценка>-<число оценок>`: когда агрегат
меняется, меняется URL и мессенджер не показывает старую цифру.

## Файлы на основном домене

`vercel.json` перенаправляет на API:

- `/sitemap.xml` → `/api/seo/sitemap.xml`;
- `/sitemap-:n.xml` → `/api/seo/sitemap-n.xml` (когда фильмов больше 45 000);
- `/robots.txt` → `/api/seo/robots.txt` (резерв: такой же файл лежит в `public/`).

Sitemap собирается из базы: фильмы, персоны, студии, публичные профили и
статичные разделы. Скрытые профили (`privacy.hideProfile`) и `/admin` в него не
попадают. Ответ кэшируется на час.

## Переменные окружения

| Переменная | Где | Зачем |
| --- | --- | --- |
| `REACT_APP_SITE_URL` | фронтенд, сборка | домен для canonical, og:url и снимков метаданных; по умолчанию `window.location.origin` |
| `REACT_APP_API_URL` | фронтенд | адрес API; из него берётся хост OG-картинок |
| `CLIENT_URL` | бэкенд | домен фронтенда: из него строятся URL sitemap, canonical в shell и ссылка в robots.txt |

## Как проверить

```bash
# HTML с метаданными для бота
curl -s -A 'TelegramBot (like TwitterBot)' https://<домен>/film/<id> | grep -E 'og:title|og:image|canonical|ld\+json'

# curl и wget тоже считаются инструментами проверки — user-agent не обязателен
curl -s https://<домен>/film/<id> | grep og:title

# sitemap и robots на домене фронтенда
curl -s https://<домен>/sitemap.xml | head -20
curl -s https://<домен>/robots.txt

# OG-картинка
curl -s -o og.png -D - https://<API>/api/og/film/<id>.png | grep -E 'Content-Type|Cache-Control|ETag'
```

Telegram кэширует превью: чтобы увидеть новую карточку, отправьте ссылку с
`?v=2` или воспользуйтесь @WebpageBot.
