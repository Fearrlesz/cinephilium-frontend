# Cinephilium: план улучшений и промпты для ИИ-агента

Документ для пошагового выполнения: дорожная карта + 11 самодостаточных промптов.
Один промпт = одна ветка = один PR. Промпты не требуют этого файла: в каждом есть
контекст, границы, шаги, критерии приёмки и формат отчёта.

Даты условны, оценка — в человеко-днях одного аккуратного агента.

---

## 0. Как пользоваться

1. Берите промпты **по порядку волн** (ниже) — у них есть зависимости.
2. Перед выдачей промпта агенту создайте ветку от актуальной:
   - frontend (`C:\Users\borod\cinephilium-frontend`): от `main`;
   - backend (`C:\Users\borod\cinephilium-backend`): от `bfilm/integration`.
   Имя ветки указано в промпте (`feat/…`).
3. Агенту давайте **один** промпт за сессию. Если задача трогает оба репозитория — так
   и написано в промпте, коммиты и PR всё равно раздельные, по репозиториям.
4. Приёмка — по блоку «Критерии приёмки» + чек-лист ревьюера из раздела 3.
5. Если агент упёрся в продуктовое решение (например, «можно ли отменять полную
   оценку») — он обязан остановиться и спросить, а не решать молча.

---

## 1. Общие инварианты проекта

Этот блок вставлен в каждый промпт (в сокращённом виде), но полезно держать его под рукой.

- **Домен.** Фильм оценивается по 15 критериям в 5 блоках + субъективный «вайб».
  `technicalScore` 10–100, `combinedScore = technical * 0.7 + vibe * 3`.
  Вайб-оценка (`completeness: 'vibe'`) — это **не** ноль: `technical`/`combined`
  отсутствуют, UI показывает «—» и «вайб N», а не 0.
- **Приватность.** `weight` и `ip` не покидают бэкенд никогда. Агрегаты страницы
  фильма отдают 0 при отсутствии голосов (решение на `fullCount`/`votesCount`),
  списки и топы — `null`. Скрытые профили (`privacy.hideProfile`,
  `privacy.hideFromFeed`) не появляются в списках, ленте и не раскрываются через
  идентичность.
- **Контракт API.** Изменения только аддитивные. Существующие поля не
  переименовывать и не удалять, коды ошибок (`{ error: { code, message } }`)
  сохранять. Новые поля можно добавлять без версии.
- **Решения.** В коде много маркеров `// DECISION:` — это зафиксированные
  продуктовые решения, а не TODO. Их нельзя «улучшать» молча: либо следуйте им,
  либо вынесите вопрос в отчёт.
- **Фронтенд.** Русский интерфейс, без эмодзи. Никаких нативных `<select>` (только
  `CustomSelect`), слайдеры — только `RangeSlider`. Токены — `src/styles/tokens.css`,
  без `box-shadow`/`backdrop-filter`/glow-анимаций. `src/api/client.js` не
  переписывать, только дополнять. Компоненты — в папках `Name/Name.jsx`.
- **Тесты.** Backend: `npm test` (node:test + mongodb-memory-server) должен быть
  зелёным; новые роуты — с тестами. Frontend: `npm test -- --watchAll=false` и
  `npm run build` без warning'ов (CI валит сборку на предупреждениях).
- **Стиль.** Комментарии и сообщения об ошибках — по-русски, в тоне существующих
  («Полную оценку нельзя отменить»). Не добавлять зависимость без обоснования в отчёте.

---

## 2. Дорожная карта

| Волна | Промпт | Что даёт | Срок | Зависит от |
|---|---|---|---|---|
| 1 | **P0** Базовая линия и гигиена | 404, ErrorBoundary, заголовки, пагинация ленты, кэш фасетов, замеры «до» | 2 дн | — |
| 1 | **P7** Наблюдаемость | логи с requestId, Sentry, health с БД, Redis-store лимитов | 3–4 дн | — |
| 1 | **P2** Изображения | srcset, размеры, WebP/AVIF, плейсхолдеры | 3–4 дн | P0 (базовые метрики) |
| 1 | **P8** Кэш-заголовки | Cache-Control/ETag для публичных GET | 2–3 дн | P7 (Redis опционален) |
| 2 | **P1** SEO и OG | метаданные, sitemap/robots, серверные OG-картинки | 5 дн | P2 (размеры постеров) |
| 2 | **P3** Слой данных | React Query, `/auth/me` один раз, композитный ответ фильма | 5 дн | P0 |
| 2 | **P9a** Инженерная база | ESLint, Playwright, LHCI-бюджеты (на текущем CRA) | 3 дн | P0 |
| — | *P9b* Vite/React 19/TS | *опционально, отложено до триггера — 6.5* | — | *P9a* |
| 2 | **P4** Рекомендации везде | «похожее» на фильме, гостевой режим, карта вкуса | 5 дн | P3 |
| 3 | **P6** Поиск 2.0 | единый поиск, опечатки, люди, ⌘K-палитра | 6 дн | P3, P8 |
| 3 | **P5** Соцграф | подписки, личная лента, уведомления, дайджест | 10 дн | P3, P7 |
| 3 | **P10** Итоги года и импорт | year-in-review с OG-карточкой, импорт Letterboxd | 7 дн | P1, P5 |

Правило порядка: **P0 → P7 → P2 → P8** можно вести почти параллельно (разные файлы),
дальше строго по волнам. P9a (линт/e2e/LHCI) идёт на CRA и ничего не блокирует;
Vite-миграция (P9b) в этом цикле не делается — см. 6.5.

---

## 3. Приёмка и формат отчёта

Каждый агент заканчивает работу отчётом:

```
ВЕТКА: feat/<name>
ИЗМЕНЕНО: <список файлов с путями>
API: <новые/изменённые роуты, тела запросов и ответов>
ТЕСТЫ: <какие добавлены, результат прогона>
ДО/ПОСЛЕ: <цифры: байты, мс, запросы, Lighthouse — если применимо>
РИСКИ: <что может сломаться, что не проверено>
РЕШЕНИЯ: <что решил сам и почему; что требует решения человека>
```

Чек-лист ревьюера:

- [ ] Изменения только аддитивные по API, старые клиенты не ломаются.
- [ ] Семантика оценок не изменилась (вайб ≠ 0, `weight`/`ip` не утекли).
- [ ] Русский текст, без эмодзи, без нативных `<select>`.
- [ ] Тесты и `build` зелёные; новых warning'ов нет.
- [ ] Новая зависимость обоснована и не тянет 40 МБ без нужды.
- [ ] Есть откат (фича за флагом или отдельный коммит на отключение).

---

## 4. Промпты

### P0 — Базовая линия и быстрые гигиенические исправления

````text
Роль: senior full-stack инженер. Работаешь в двух репозиториях:
  FRONTEND: C:\Users\borod\cinephilium-frontend  (React 18 + CRA 5, JS/JSX, CSS, axios)
  BACKEND:  C:\Users\borod\cinephilium-backend   (Express 5, Mongoose 9, CommonJS, node:test)
Текущая ветка backend — bfilm/integration, frontend — main. Создай ветку feat/baseline-hygiene
в каждом репозитории, где будешь менять код. Коммиты раздельные по репозиториям.

ЦЕЛЬ: снять базовые измерения производительности и закрыть дешёвые UX-дыры, чтобы у
последующих улучшений была точка отсчёта «до».

ЧАСТЬ 1. Замеры (frontend).
1. Собери прод-сборку: `npm ci && npm run build` (GENERATE_SOURCEMAP=false). Зафиксируй
   размеры main JS/CSS после gzip и список чанков.
2. Прогони Lighthouse (или `lighthouse` CLI, если есть; иначе `npx lighthouse`) для
   мобильного и десктопного профиля на трёх страницах прод-сборки через `npx serve -s build`:
   `/`, `/catalog`, один `/film/<id>` (id возьми из ответа публичного API
   https://cinephilium-backend.onrender.com/api/films?limit=1; если сеть недоступна —
   подними локальный бэкенд по его README и используй локальный API).
   Метрики: performance, LCP, CLS, TBT, количество запросов, суммарный вес картинок.
3. Запиши результат в `docs/PERF_BASELINE.md` (таблица по страницам + дата + версия Node),
   добавь туда же размеры бандла.

ЧАСТЬ 2. Фронтенд, дешёвые исправления (C:\Users\borod\cinephilium-frontend).
4. `src/App.js`: добавь маршрут `path="*"` внутри SiteLayout — компонент `NotFoundPage`
   (новый, `src/pages/NotFoundPage/NotFoundPage.jsx` + CSS) в стиле проекта: «Такой
   страницы нет», ссылки на «Каталог» и «На главную».
5. Создай `src/components/ErrorBoundary/ErrorBoundary.jsx` (классовый, `componentDidCatch`,
   `console.error`) с русским фолбэком «Что-то пошло не так» и кнопкой «Обновить страницу».
   Оберни им `<Routes>` (или всё дерево внутри BrowserRouter) в `src/App.js`.
6. Создай `src/components/ScrollToTop/ScrollToTop.jsx` — на смену `location.pathname`
   скроллит в начало (`window.scrollTo(0, 0)`), не мешая восстановлению позиции при
   `POP`-навигации (используй `useNavigationType` из react-router-dom 6, восстанавливай
   только при `POP`: сохраняй scrollY в sessionStorage по ключу pathname).
   Подключи в `src/components/SiteLayout/SiteLayout.jsx`.
7. Создай `src/hooks/useDocumentTitle.js` — ставит `document.title` и `meta[name=description]`
   по шаблону «<Название> — Cinephilium». Примени на всех страницах: главная («Cinephilium —
   Храм честного кино»), каталог, фильм («{название} ({год}) — оценки и рецензии»),
   профиль, персона, студия, топ, about, contact, privacy, critic. Существующее
   `document.title` в `src/pages/CriticPage/CriticPage.jsx:47` заменить на хук.

ЧАСТЬ 3. Бэкенд (C:\Users\borod\cinephilium-backend).
8. `src/routes/events.routes.js`: добавь курсорную пагинацию `GET /api/events?before=<ISO>&limit=`
   (limit 1..50, default 30). Ответ оставь массивом событий (обратная совместимость!),
   а рядом заведи `GET /api/events/page` с `{ items, nextBefore }`. Сохрани обогащение
   (enrichEvents) и фильтрацию скрытых профилей как есть.
9. `src/routes/films.routes.js` (GET /facets): закэшируй результат на 10 минут
   (in-process Map с TTL + сброс по любому `POST /api/films/import`). Ответ и форму не менять.
10. Расширь `tests/api-hygiene.test.js`: пагинация событий (курсор, limit-валидация,
    отсутствие дублей), кэш фасетов (второй запрос не делает агрегацию — проверь по
    spy/счётчику обращений к модели).

ГРАНИЦЫ:
- Не переписывать `src/api/client.js`, не менять формат ошибок, не трогать семантику оценок.
- Никаких новых зависимостей, кроме dev-зависимости Lighthouse (если ставишь — только
  devDependencies фронтенда).
- Русский текст, без эмодзи.

КРИТЕРИИ ПРИЁМКИ:
- Неизвестный URL → страница 404 в общем лейауте, а не пустой каркас.
- Ошибка рендера любого экрана → фолбэк с кнопкой, а не белый экран.
- Переход между страницами начинается с верха; «назад» возвращает позицию скролла.
- У каждой страницы свой `document.title` и `meta description`.
- `GET /api/events?before=…` работает и не ломает старый ответ-массив.
- `GET /api/films/facets` при повторном вызове в течение 10 минут не выполняет агрегацию.
- `docs/PERF_BASELINE.md` с числами по трём страницам (mobile + desktop).
- `npm test` (backend) и `npm run build` (frontend) зелёные.

ОТЧЁТ: по шаблону из раздела 3, обязательно с цифрами baseline (LCP/CLS/вес картинок/бандл).
````

### P1 — SEO, соцпревью и серверные OG-картинки

````text
Роль: senior full-stack инженер. Репозитории:
  FRONTEND: C:\Users\borod\cinephilium-frontend (React 18 + CRA 5)
  BACKEND:  C:\Users\borod\cinephilium-backend  (Express 5, Mongoose 9)
Ветки: feat/seo-og в обоих.

КОНТЕКСТ ПРОБЛЕМЫ:
- `public/index.html` — единственный HTML: один `<title>`, нет og:/twitter: тегов,
  нет robots.txt и sitemap.xml.
- `document.title` меняется только в одном месте; сайт — SPA без пререндера, поэтому
  поисковики видят пустой div, а ссылки в Telegram/VK выглядят как серая плашка.
- На фронтенде уже есть canvas-рендерер карточек шаринга
  `src/pages/FilmPage/components/ShareCard/shareCardRenderer.js` (23 КБ: палитра,
  типографика, компоновка 560x700@2x). Его визуальный язык нужно переиспользовать на сервере.

ЦЕЛЬ: каждая публичная страница отдаёт корректные метаданные, поисковик получает
sitemap, а ссылка в мессенджере превращается в карточку фильма с постером и оценкой.

ЧАСТЬ 1. Метаданные (frontend).
1. Поставь `react-helmet-async` (создай HelmetProvider в `src/index.js`).
2. Создай `src/components/Seo/Seo.jsx` с пропсами `title`, `description`, `image`,
   `type`, `canonical`, `jsonLd` и компонент `src/hooks/useSeo.js` для императивных случаев.
3. Подключи на страницах: FilmPage (title «{название} ({год}) — оценки и рецензии»,
   description из `film.description` (обрезать до 160 символов), `og:type=video.movie`,
   `og:image=https://<API>/api/og/film/<id>.png`, canonical на `/film/<id>`),
   PersonPage, StudioPage, CatalogPage (title с активными фильтрами), профиль (только
   публичные, уважай `privacy.hideProfile`: для скрытых — `noindex`), About/Privacy/Top.
4. JSON-LD: `Movie` + `AggregateRating` (ratingValue = `stats.averageCombined/10`,
   ratingCount = `stats.fullCount`, обязательно только если `fullCount > 0`;
   иначе `AggregateRating` не выводить вовсе) + `director` из `film.director`
   и `actor` из `film.credits` (первые 5 cast). Для рецензий — `Review`.
5. `public/robots.txt`: `User-agent: *`, `Disallow: /admin`, `/profile`, `/reset-password`,
   `Sitemap: https://<домен-фронта>/sitemap.xml`.
6. Для SPA-индексации: добавь `react-snap` (или `prerender-spa-plugin`) только для
   маршрутов `/`, `/catalog`, `/about`, `/top`; `/film/:id` индексируй через sitemap
   (динамический пререндер 10k страниц на Vercel не нужен). Если пререндер даёт
   нестабильный результат — не включай его, а зафиксируй это в отчёте и оставь sitemap.

ЧАСТЬ 2. Sitemap (backend).
7. `GET /api/seo/sitemap.xml`: генерируй из БД (`Film.find().select('_id updatedAt').lean()`,
   `Person`, `Studio`, публичные `User` с `privacy.hideProfile: false`), абсолютные URL от
   `CLIENT_URL`. Лимит 45 000 URL на файл; при превышении — `GET /api/seo/sitemap-:n.xml`
   и индексный `sitemap.xml`. Заголовки `Content-Type: application/xml`,
   `Cache-Control: public, max-age=3600`.
8. Роут `/sitemap.xml` и `/robots.txt` на домене фронтенда — через `vercel.json` rewrite
   на API (`/sitemap.xml` → `https://<API>/api/seo/sitemap.xml`), чтобы файл жил на
   основном домене.

ЧАСТЬ 3. OG-картинки (backend).
9. `GET /api/og/film/:id.png` — 1200x630 PNG. Используй `satori` + `@resvg/resvg-js`
   (или `sharp` + SVG). Композиция: фон-градиент из палитры проекта (bordeaux `#1a1418`
   / `#2a1f24`, azure акцент, cyan для цифр), слева постер 300x450 (через существующий
   прокси `/api/tmdb-image?size=w500`), справа — название (Instrument Serif, до 3 строк),
   год, жанры, крупная цифра `stats.averageCombined` (или «—», если `fullCount === 0`),
   подпись «cinеphilium». Шрифты: положи в `assets/fonts` TTF-версии (satori не читает
   woff2) — Instrument Serif и Inter, лицензии OFL.
10. Кэш: LRU 200 картинок в памяти, `Cache-Control: public, max-age=31536000, immutable`,
    `ETag`. Ошибки: неизвестный id → 404, фильм без постера → композиция без постера.
11. Аналогично `GET /api/og/review/:id.png` (если успеваешь) — для рецензий.
12. Тесты: `tests/og-images.test.js` — 200 + `image/png` + заголовки кэша, 404 на битый id,
    `tests/seo.test.js` — sitemap валиден (парсинг XML), содержит URL фильма, скрытые
    профили отсутствуют.

ГРАНИЦЫ:
- Никаких изменений в существующих JSON-контрактах. `weight`/`ip` не должны попасть
  ни в sitemap, ни в JSON-LD.
- Не выводить `AggregateRating` при нуле оценок — иначе поисковики показывают ложные звёзды.
- Русский текст, без эмодзи.

КРИТЕРИИ ПРИЁМКИ:
- `curl -s /film/<id>` (после пререндера или через просмотр DOM) содержит og:title,
  og:image, og:description, canonical, корректный JSON-LD (проверить на validators).
- `/sitemap.xml` отдаётся на домене фронта, валиден, содержит все фильмы, не содержит
  скрытых профилей и `/admin`.
- `/api/og/film/<id>.png` отдаёт PNG 1200x630 за < 300 мс на прогретом кэше.
- Ссылка на фильм в Telegram-превью показывает постер и оценку (проверить через
  https://t.me/<бота> или любой OG-дебаггер).
- Тесты бэкенда зелёные, сборка фронта без warning'ов.

ОТЧЁТ: что попало в метаданные, какие маршруты пререндерятся, размер OG-картинки,
время генерации, что осталось за рамками (например, SSR).
````

### P2 — Изображения: адаптивные размеры, WebP/AVIF, плейсхолдеры

````text
Роль: senior frontend/backend инженер. Репозитории:
  FRONTEND: C:\Users\borod\cinephilium-frontend
  BACKEND:  C:\Users\borod\cinephilium-backend
Ветки: feat/image-pipeline в обоих.

КОНТЕКСТ:
- Все постеры идут через прокси `${API}/api/tmdb-image?size=<size>&path=<path>`.
  Разрешённые размеры в `api/tmdb-image.js` (ALLOWED_SIZES), кэш LRU 48 МБ, ETag есть.
- `src/utils/posterUrl.js` по умолчанию отдаёт `w500` всегда: сетка каталога шириной
  ~200 px качает 500 px, аватарки и списки — тоже.
- `<img>` в каталоге (`src/pages/CatalogPage/CatalogPage.jsx:371`) без width/height → CLS.
- Бэкдроп страницы фильма — `background-image` из `w1280` без preload → это LCP-элемент.
- Прокси не перекодирует формат: отдаёт исходный JPEG.

ЦЕЛЬ: сократить байты картинок на 40–60 % на мобильном, убрать сдвиги вёрстки,
ускорить LCP страницы фильма.

ЧАСТЬ 1. Фронтенд.
1. В `src/utils/posterUrl.js` добавь:
   - `POSTER_SIZES` (w92, w185, w342, w500, w780) и `getPosterUrlSet(path)` —
     возвращает `{ src, srcSet }` для `srcset="... 92w, ... 185w, ... 342w, ... 500w"`;
   - необязательный третий аргумент `size` в `getPosterUrl` (сохрани текущее поведение
     по умолчанию `w500`, чтобы не сломать существующие вызовы);
   - `POSTER_ASPECT = 2/3` и `POSTER_WIDTH` для расчёта height.
2. Замени все места, где постеры выводятся мелко, на `srcSet` + `sizes`:
   - сетка каталога (`sizes="(max-width: 620px) 45vw, 200px"`),
   - «Топ-5» на главной, лента активности, списки оценивших, filmography на странице
     персоны, «похожие» (когда появятся), строки TMDB-поиска (`w92`).
   Каждому `<img>` добавь `width`/`height` (или CSS `aspect-ratio` через класс) и
   `loading="lazy" decoding="async"`, кроме первого экрана.
3. Страница фильма (`src/pages/FilmPage/FilmPage.jsx`): бэкдроп `w1280` — оставить
   `background-image`, но добавить `<link rel="preload" as="image" imagesrcset=...>`
   через компонент/хук и `fetchpriority="high"` для постера-героя. Ниже первого экрана —
   `loading="lazy"`.
4. Плейсхолдер вместо белого прямоугольника: цвет `film.posterColor` (появится после
   части 2) как background у контейнера постера + лёгкий fade-in `onLoad`.

ЧАСТЬ 2. Бэкенд.
5. В прокси `api/tmdb-image.js` добавь параметр `fmt` (`jpg|webp|avif|auto`, default `auto`):
   - `auto` — по заголовку `Accept` (`image/avif` → avif, `image/webp` → webp, иначе jpg),
   - перекодирование через `sharp` (resize не нужен — TMDB уже отдал нужный размер;
     только `toFormat` с quality: webp 78, avif 55, jpeg 82),
   - ключ кэша: `${size}${path}:${format}`; `Vary: Accept` при `auto`,
   - лимиты памяти: не более 48 МБ на формат, `sharp.concurrency(1)`, `sharp.cache(false)`.
6. В импорте фильма (`src/services/tmdb/filmPayload.js` или `src/routes/films.routes.js`
   POST /import) вычисляй доминирующий цвет постера (`sharp(...).resize(1,1).raw()` →
   hex) и сохраняй в `Film.posterColor` (новое поле, `default: ''`), а также в
   миграции/скрипте `scripts/backfill-poster-color.js` для существующих фильмов.
7. Тесты: расширь `tests/poster-cors.test.js` — `Accept: image/webp` отдаёт `image/webp`,
   `image/avif` → `image/avif` (если включено) либо jpg-фолбэк; `fmt=jpg` всегда jpg;
   неизвестный fmt → 400. Добавь тест на `posterColor` после импорта (валидный hex или '').

ГРАНИЦЫ:
- Не менять формат URL без сохранения обратной совместимости: старые ссылки
  `/api/tmdb-image?size=w500&path=/x.jpg` должны работать как раньше.
- `sharp` на Render: убедись, что prebuilt-бинарь ставится (Node 20 linux-x64), и что
  холодный старт не вырос критично; если вырос — опиши в отчёте.
- Не трогать шрифты и CSS-токены.

КРИТЕРИИ ПРИЁМКИ:
- На мобильном профиле Lighthouse вес картинок на `/catalog` и `/film/<id>` падает
  минимум на 35 % относительно `docs/PERF_BASELINE.md`.
- CLS на этих страницах ≤ 0.02.
- LCP страницы фильма улучшается минимум на 300 мс (mobile, throttled).
- `curl -H "Accept: image/webp" ...` отдаёт `image/webp`, размер меньше JPEG.
- Тесты зелёные, `npm run build` без warning'ов.

ОТЧЁТ: таблица «до/после» по страницам (вес картинок, LCP, CLS), что сделано с кэшем
форматов, влияние на холодный старт Render.
````

### P3 — Слой данных: React Query, один запрос на экран

````text
Роль: senior frontend инженер (с правом аддитивных правок бэкенда).
  FRONTEND: C:\Users\borod\cinephilium-frontend
  BACKEND:  C:\Users\borod\cinephilium-backend
Ветки: feat/data-layer в обоих.

КОНТЕКСТ ПРОБЛЕМЫ:
- `src/components/Header/Header.jsx:47` перезапрашивает `/auth/me` на каждый переход
  (`useEffect(..., [loadUser, location.pathname])`).
- Страница фильма (`src/pages/FilmPage/FilmPage.jsx` + `hooks/useFilmData.js`) делает
  5 параллельных запросов (фильм, оценившие, комментарии, рецензии, `/auth/me`) и
  повторяет их при каждом изменении id.
- Страница «Архитектора» (`src/hooks/useCriticData.js:38-48`) делает N+1: по одному
  `GET /films/:id` на каждую рецензию.
- Каталог (`src/pages/CatalogPage/CatalogPage.jsx`) при возврате с фильма грузит всё заново.
- Никакого кэша данных на клиенте нет, только localStorage с токеном.

ЦЕЛЬ: один экран — один запрос, повторный заход мгновенный, `/auth/me` — один раз
на сессию, с автоматической инвалидацией после действий пользователя.

ЧАСТЬ 1. Инфраструктура (frontend).
1. Поставь `@tanstack/react-query` (v5). Создай `src/api/queryClient.js` с дефолтами:
   `staleTime: 60_000`, `gcTime: 10 * 60_000`, `retry: 1`, `refetchOnWindowFocus: false`,
   `refetchOnMount: false` для справочников.
2. Создай `src/api/queryKeys.js` — единый словарь ключей (`me`, `film(id)`,
   `filmPage(id)`, `filmUsers(id, page)`, `comments(filmId, page)`, `reviews(filmId, page)`,
   `catalog(params)`, `facets`, `top(sort)`, `events`, `recommendations`, `person(id)`).
3. Оберни приложение в `QueryClientProvider` в `src/index.js`.
4. Создай `src/hooks/useCurrentUser.js`: `useQuery(['me'])` → `GET /auth/me`, `enabled`
   по наличию токена; подписка на `AUTH_CHANGED_EVENT`/`AUTH_LOGOUT_EVENT` из
   `src/api/client.js` → `queryClient.invalidateQueries(['me'])` или `setQueryData(null)`.
   Замени в `Header.jsx` ручной `loadUser` и в `useFilmData.js` — `loadCurrentUser`
   (сейчас это второй запрос `/auth/me` на странице фильма).

ЧАСТЬ 2. Миграция экранов (frontend).
5. FilmPage: `useQuery(filmPage(id))` вместо пяти `useState`-загрузчиков. Пагинацию
   комментариев/рецензий/юзеров — через `useInfiniteQuery` (курсор/страница из
   существующих ответов). Замени `loadFilm({silent:true})` после оценки/лайка на
   `invalidateQueries` + оптимистичный `setQueryData`.
6. CatalogPage: `useQuery(catalog(params))` с `placeholderData: keepPreviousData`,
   `useInfiniteQuery` для «Загрузить ещё»; фасеты — `staleTime: 10 минут`.
7. Главная: топ и «новые» — отдельные query с `staleTime: 2 минуты`; лента событий —
   `useQuery(events)` c `refetchInterval: 60_000` (только когда вкладка видима).
8. CriticPage: вместо N+1 — один `useQuery(['critic'])`, который использует батч-эндпоинт
   из части 3; или переиспользует кэш `film(id)` из общего клиента.
9. Профиль и публичный профиль: `useInfiniteQuery` по вкладкам, чтобы переключение
   вкладок назад было мгновенным.

ЧАСТЬ 3. Бэкенд (аддитивно).
10. `GET /api/films/:id/page?commentLimit=10&reviewLimit=10&usersLimit=20` — один ответ:
    `{ film, user: { liked, inWatchlist, watched, userRating }, comments: { items, pagination },
       reviews: { items, pagination }, users: { items, pagination } }`.
    Внутри — те же функции, что используют существующие роуты (`buildFilmDetail`,
    `listComments`, `listReviews`, `filmUsers`), без дублирования логики. Старые роуты
    не удалять и не менять.
11. `GET /api/films?ids=<comma-separated>` — батч-выборка карточек (лимит 50, сохраняет
    порядок запроса), для страницы критика и любых списков «по id».
12. Тесты: `tests/film-page-bundle.test.js` — структура ответа, пагинация, гость без
    `userRating`, приватность (скрытые профили не попадают в `users`), `ids`-батч
    (порядок, лимит, невалидные id).

ГРАНИЦЫ:
- Семантика гейтинга не меняется: комментарии только при любой оценке, рецензии —
  только при полной; ошибки `RATING_REQUIRED_FOR_COMMENT`/`FULL_RATING_REQUIRED_FOR_REVIEW`
  сохраняются.
- `src/api/client.js` не переписывать (интерцепторы, refresh, события — оставить).
- Не кэшировать персональные данные дольше 60 секунд и не шарить между пользователями.

КРИТЕРИИ ПРИЁМКИ:
- Первый заход на `/film/:id` — 1 запрос вместо 5 (проверить в Network).
- Возврат из фильма в каталог — 0 сетевых запросов, сохранённая позиция скролла.
- `/auth/me` — один запрос за сессию; после логина/логаута кэш инвалидируется.
- Оценка/лайк/комментарий обновляют UI оптимистично, без полной перезагрузки экрана.
- Страница критика: 1–2 запроса вместо N+1.
- Тесты бэкенда зелёные, сборка без warning'ов.

ОТЧЁТ: таблица «было/стало» по количеству запросов на экран, что именно кэшируется и
на сколько, что осталось на ручных загрузках и почему.
````

### P4 — Рекомендации на всю площадь сайта

````text
Роль: senior backend + frontend инженер.
  BACKEND:  C:\Users\borod\cinephilium-backend
  FRONTEND: C:\Users\borod\cinephilium-frontend
Ветки: feat/recommendations-everywhere в обоих.

КОНТЕКСТ:
- Движок уже есть и умеет объяснять: `src/services/recommendations/` — `features.js`
  (жанры/люди/ключевые слова, IDF, косинус), `predict.js`, `rank.js`, `explain.js`,
  `profile.js`, `canonical.js`.
- Но он используется только в блоке на главной и только для авторизованных
  (`src/routes/recommendations.routes.js:15` — `router.use(authenticate)`).
- На странице фильма нет «похожих фильмов»; в каталоге нет «для вас»; гость видит пустоту.
- `GET /api/recommendations` уже отдаёт `{ items, meta }`, `explain/:filmId` — вклады.

ЦЕЛЬ: рекомендации появляются на странице фильма и в каталоге, работают для гостей,
и пользователь понимает «почему мне это показали».

ЧАСТЬ 1. Бэкенд.
1. `GET /api/films/:id/similar?limit=12` — item-to-item:
   вектор фильма через `features.extractFilmFeatures` + `buildVector` (IDF считать по
   всем фильмам один раз в процессе и обновлять по TTL 10 минут), косинус с остальными,
   исключить сам фильм, уже оценённые и просмотренные (для авторизованного), отсечь
   `stats.votesCount === 0 && stats.vibesCount === 0` документально — если мало данных,
   добирать по популярности. Возвращать `{ items: [{ film, score, reasons: ['тот же
   режиссёр', 'жанр: драма', '1990-е'] }] }`. Кэш 1 час (LRU 500).
2. Гостевой режим: `GET /api/recommendations/guest?limit=12` — популярность × разнообразие
   (жанровый MMR), без персональных данных, `Cache-Control: public, max-age=600`.
   Альтернатива: разрешить `channel=popular` в существующем роуте без авторизации —
   выбери один вариант и опиши в отчёте.
3. `GET /api/recommendations/profile-summary` (auth) — «карта вкуса» для профиля:
   топ-5 жанров, топ-5 людей (режиссёры/актёры), топ-3 десятилетия, средний балл,
   количество оценок, «самый щедрый/строгий жанр». Считай на основе тех же данных,
   что `profile.js`, ответ кэшируй 5 минут на пользователя.
4. Инвалидация: после создания/удаления оценки и после `saveFeedback` сбрасывать кэш
   рекомендаций и `similar` (по filmId). Не блокировать запись оценки из-за кэша.
5. Тесты: `tests/similar-films.test.js` (форма, исключение оценённых, причины, кэш),
   `tests/profile-summary.test.js` (гость → 401, пустой профиль → нули без падения),
   тест на гостевой режим без утечки приватных полей.

ЧАСТЬ 2. Фронтенд.
6. Блок «Похожее» на странице фильма (`src/pages/FilmPage/FilmPage.jsx`), после блока
   рецензий: сетка 6–12 постеров с бейджем причины (одна строка, без эмодзи),
   ссылки на `/film/:id`, клик не сбрасывает скролл страницы (обычный переход).
7. Главная: `RecommendationsBlock` — гостевая ветка (если нет токена, запрос на
   гостевой эндпоинт), скелетоны, «Обновить подборку» через `refetch`.
8. Профиль: секция «Карта вкуса» — горизонтальные бары по жанрам/людям/десятилетиям,
   без графиков-библиотек (только CSS), показывать при количестве оценок ≥ 10,
   иначе — прогресс «осталось N оценок до персональных рекомендаций».
9. Каталог: строка «Для вас» над сеткой при залогиненном пользователе (первые 6 из
   персональных, отдельный горизонтальный ряд), не мешая фильтрам.

ГРАНИЦЫ:
- Персональные ответы никогда не кэшируются публично: `Cache-Control: no-store`.
- Приватность: скрытые профили не влияют на «похожие» через свои оценки (использовать
  только агрегированные `stats`, не индивидуальные оценки).
- Не менять существующий формат `/api/recommendations` (только добавлять поля).

КРИТЕРИИ ПРИЁМКИ:
- Гость на главной видит подборку (не пустой блок) без ошибок в консоли.
- На странице фильма — блок «Похожее» с причинами, ≥ 6 карточек при наличии данных.
- p95 `/similar` и `/recommendations` ≤ 300 мс на прогретом кэше, ≤ 800 мс на холодном.
- Оценка нового фильма меняет рекомендации в течение 5 минут (инвалидация работает).
- В профиле при < 10 оценках — прогресс, при ≥ 10 — карта вкуса.
- Тесты зелёные, сборка без warning'ов.

ОТЧЁТ: метрики эндпоинтов, стратегия кэша, что происходит при пустой базе, скриншоты
или описание блоков.
````

### P5 — Соцграф: подписки, личная лента, уведомления

````text
Роль: senior backend инженер + frontend инженер.
  BACKEND:  C:\Users\borod\cinephilium-backend
  FRONTEND: C:\Users\borod\cinephilium-frontend
Ветки: feat/social-graph в обоих.

КОНТЕКСТ:
- В `User` есть `counters.followers/following` и индексы, но фичи подписки нет:
  в `src/utils/privacy.js:20` прямо написано «follow в проекте пока нет».
- Лента событий (`src/routes/events.routes.js`) — общая, жёстко 50 записей, без
  фильтра «подписки». Индексы `Event{userId,createdAt}` и `{createdAt}` есть.
- Уведомлений нет вообще (кроме админского модального окна).
- У пользователя уже хранится `telegram` (нормализация в `src/utils/telegram.js`).
- Счётчики обновляются через `incCounter` (`src/utils/counters.js`), есть
  `scripts/reconcile-*` для сверки.

ЦЕЛЬ: у сайта появляется социальный граф: подписки, лента «только мои», уведомления
о реакциях и недельный дайджест в Telegram.

ЧАСТЬ 1. Бэкенд: подписки.
1. Модель `Follow` (`src/models/Follow.js`): `followerId`, `followingId`, `createdAt`,
   `unique(followerId, followingId)`, индексы `{followingId, createdAt}` и
   `{followerId, createdAt}`. Запрет подписки на себя.
2. `POST /api/users/:id/follow` (auth, writeLimiter) — идемпотентно; `DELETE` — отмена;
   `GET /api/users/:id/followers?page=`, `GET /api/users/:id/following?page=`.
   Счётчики — через `incCounter` (+ reconcile-скрипт `scripts/reconcile-follows.js`).
   Приватность: подписываться на скрытый профиль нельзя (404/403), скрытый профиль
   не показывает список подписчиков не-подписчику — согласуй с `src/utils/privacy.js`
   и опиши решение в отчёте.
3. Расширь существующие ответы профиля (`GET /api/users/:id`) полями
   `followersCount`, `followingCount`, `isFollowing` — аддитивно.

ЧАСТЬ 2. Бэкенд: личная лента.
4. `GET /api/events?filter=following` — учитывать `hideFromFeed` как сейчас, брать
   `userId ∈ following(req.userId)`. Курсорная пагинация (из P0, если сделана; иначе
   обычная page/limit). Гость с `filter=following` → 401.

ЧАСТЬ 3. Бэкенд: уведомления.
5. Модель `Notification`: `userId` (получатель), `type` (`like_rating|like_review|comment|
   reply|follow|achievement|moderation`), `actorId`, `filmId`, `targetType/targetId`,
   `readAt`, `createdAt`, TTL-индекс 90 дней.
6. Хуки: лайк рецензии/комментария, комментарий к моей рецензии, ответ на мой комментарий,
   новая подписка, одобрение/отклонение рецензии модератором. Батчинг: не создавать
   уведомление, если по той же цели есть непрочитанное за последние 15 минут —
   увеличивать `count` вместо новой записи (поле `count`).
7. Роуты: `GET /api/notifications?unread=1&page=`, `POST /api/notifications/read`
   (`{ids}` или `{all:true}`), `GET /api/notifications/count`. Лимиты как у других
   пишущих роутов.
8. Дайджест: `scripts/send-weekly-digest.js` — по пользователям с `telegram` и
   `settings.notifications.telegram !== false` собирает топ-5 событий недели и шлёт
   в Telegram Bot API (`TELEGRAM_BOT_TOKEN`). Скрипт идемпотентен, пишет отчёт в логи;
   запускается Render Cron Job раз в неделю. Без токена — dry-run и предупреждение.

ЧАСТЬ 4. Фронтенд.
9. Кнопка «Подписаться/Вы подписаны» на странице пользователя (`src/pages/UserProfilePage`),
   счётчики подписчиков/подписок, список — модалкой (переиспользовать существующие
   модалки и `CustomSelect`-стиль).
10. Главная: переключатель ленты «Все / Подписки» (только для залогиненных),
    сохраняется в localStorage; пустое состояние — «Вы пока ни на кого не подписаны»
    со ссылкой на топ пользователей (`/top`).
11. Колокольчик в шапке (`src/components/Header/Header.jsx`): счётчик непрочитанных,
    выпадающий список последних 10, «Отметить всё прочитанным», переход по клику к
    фильму/рецензии. Обновление: react-query `refetchInterval` 60 с (только активная
    вкладка), без websocket.
12. Настройки профиля: тумблеры «уведомления в приложении», «дайджест в Telegram».

ГРАНИЦЫ:
- Никаких email — только in-app + Telegram (SMTP в проекте нет).
- Не менять существующие события ленты: `Event` остаётся источником для общей ленты,
  `Notification` — новая коллекция.
- Скрытые профили не раскрываются через уведомления (ник скрытого не утекает в текст).

КРИТЕРИИ ПРИЁМКИ:
- Подписка/отписка работает идемпотентно, счётчики совпадают с `reconcile-follows`.
- Лента «Подписки» содержит только события тех, на кого подписан; «Все» — как раньше.
- Лайк моей рецензии создаёт одно уведомление на серию (в течение 15 минут — `count`),
  колокольчик показывает непрочитанные и обнуляется после прочтения.
- Дайджест-скрипт в dry-run выдаёт корректный список получателей и тексты.
- Тесты: подписки (в т.ч. на себя, на скрытого), фильтр ленты, батчинг уведомлений,
  приватность. Всё зелёное, сборка без warning'ов.

ОТЧЁТ: схема данных, список хуков уведомлений, как устроен батчинг, что с приватностью,
что осталось (push, websocket, email).
````

### P6 — Поиск 2.0: единый, с опечатками, людьми и палитрой ⌘K

````text
Роль: senior full-stack инженер.
  BACKEND:  C:\Users\borod\cinephilium-backend
  FRONTEND: C:\Users\borod\cinephilium-frontend
Ветки: feat/search-v2 в обоих.

КОНТЕКСТ:
- Каталог ищет только по префиксу названия: `match.titleLower = { $regex: '^' + q }`
  в `src/routes/films.routes.js` (GET /films). Опечатки и поиск по середине слова
  не работают: «матрица» найдётся, «атрица» — нет.
- По режиссёру/актёру из интерфейса не ищется; `persons.routes.js` есть, но вход
  только через клики по титрам.
- Поиск отправляется только кнопкой (`src/pages/CatalogPage/CatalogPage.jsx`), без
  подсказок и истории.
- Есть `GET /api/tmdb/search` и импорт из TMDB — можно использовать в пустом результате.

ЦЕЛЬ: один быстрый поиск по фильмам, людям и студиям с подсказками, устойчивый к
опечаткам и раскладке, доступный с любой страницы по ⌘K/Ctrl+K.

ЧАСТЬ 1. Бэкенд.
1. `GET /api/search?q=&limit=8` → `{ films: [...], persons: [...], studios: [...],
   total, took }`. Фильмы: точное совпадение `titleLower`/`originalTitle` → префикс →
   подстрока (bounded regex с `escapeRegex`) → по людям из `credits` (совпадение имени
   → фильмы этого человека, ограничить 5). Ранжирование: точное > префикс > подстрока >
   популярность (`stats.votesCount`). Проекция — только карточные поля
   (`title, year, posterPath, stats.averageCombined`), никаких внутренних полей.
2. Опечатки: допускай 1 правку (Levenshtein ≤ 1 для слов длиной ≥ 4) через
   предварительную нормализацию (`ё→е`, `c→с`-подобные замены в латинице/кириллице,
   нижний регистр) и сравнение с ограниченным пулом кандидатов по префиксу первых
   3 символов. Без внешних сервисов; если Atlas Search доступен — опиши в отчёте,
   как переключиться, но реализуй локально.
3. `GET /api/search/suggest?q=` — до 6 подсказок (названия фильмов и имена людей),
   бюджет 150 мс, кэш 60 с.
4. Индексы: убедись, что есть `titleLower` (есть), добавь `originalTitleLower`
   (новое денормализованное поле + миграция) и `Person.nameLower`; задокументируй
   миграцию в `scripts/migrations`.
5. Тесты: `tests/search.test.js` — точное/префикс/подстрока/опечатка/раскладка
   («ghbdtn» → «привет»-стиль проверь на реальном кейсе «fylf»/«dlya»), лимиты,
   пустой q → 400, приватность (скрытые профили не участвуют), производительность
   (ответ < 200 мс на 1k фильмов в памяти).

ЧАСТЬ 2. Фронтенд.
6. Компонент `src/components/SearchPalette/SearchPalette.jsx`: модальное окно по
   ⌘K/Ctrl+K и по клику на «Поиск» в шапке; поле с debounce 200 мс, секции
   «Фильмы / Люди / Студии», навигация стрелками, Enter — переход, Esc — закрыть,
   фокус-трап как в существующих модалках, история последних 5 запросов в localStorage.
7. Каталог: строка поиска использует `/api/search` для подсказок (dropdown под полем),
   Enter — переход к результатам каталога с `?q=` (поведение URL-состояния сохранить).
8. Пустой результат: «Ничего не нашли» + кнопка «Найти в TMDB» (существующий импорт)
   с предзаполненным запросом.
9. A11y: `role="combobox"`, `aria-expanded`, `aria-activedescendant`, объявление
   количества результатов через `aria-live="polite"`.

ГРАНИЦЫ:
- URL-состояние каталога (`?q&genre&yearFrom&…`) не ломать: поиск из палитры ведёт
  на `/catalog?q=…`.
- Не добавлять внешние поисковые SaaS; никаких запросов в TMDB на каждый кейстрок
  (только по явной кнопке «Найти в TMDB»).
- Русский интерфейс, без эмодзи.

КРИТЕРИИ ПРИЁМКИ:
- «атрица» находит «Матрица»; «ноolan»/«нолан» находит фильмы Нолана.
- Палитра открывается с любой страницы, работает с клавиатуры, не ломает скролл.
- p95 `/api/search` ≤ 200 мс, `/api/search/suggest` ≤ 150 мс на базе ≥ 1k фильмов.
- Тесты зелёные, сборка без warning'ов.

ОТЧЁТ: алгоритм ранжирования и допуска опечаток, что не вошло (например, транслит),
метрики эндпоинтов.
````

### P7 — Наблюдаемость и устойчивость бэкенда

````text
Роль: senior backend инженер (SRE-мышление).
  BACKEND:  C:\Users\borod\cinephilium-backend
  FRONTEND: C:\Users\borod\cinephilium-frontend (только error tracking)
Ветки: feat/observability в обоих.

КОНТЕКСТ:
- Логи — только `console.log` в `src/app.js`/`src/server.js` и нескольких утилитах.
  Нет ни request-id, ни уровней, ни JSON-формата.
- `GET /api/health` возвращает `{ status: 'ok', timestamp }` без проверки БД.
- В `src/middleware/security.js:156-181` честный комментарий: `RATE_LIMIT_STORE` не
  подключён, лимиты живут в памяти процесса и обходятся рестартом/вторым инстансом.
- Постерный кэш — in-memory 48 МБ, сбрасывается на каждый деплой.
- Нет error-tracking ни на фронте, ни на бэке; source maps в CI не загружаются.

ЦЕЛЬ: любой инцидент диагностируется за минуты по логам и трейсам, лимиты не обходятся
рестартом, фронт не молчит о падениях.

ЧАСТЬ 1. Логи и трейсинг (backend).
1. Поставь `pino` + `pino-http`: JSON-логи, уровень из `LOG_LEVEL` (default `info`),
   `req.id` (uuid или `crypto.randomUUID()`), заголовок ответа `X-Request-Id`
   (принимать входящий `X-Request-Id`, если он валиден).
2. Замени `console.log` в `src/app.js`, `src/server.js`, `src/config/env.js`,
   `src/config/cors.js` на `logger.info`; в `src/utils/helpers.js` и
   `src/utils/counterMaintenance.js` — на `logger.*` с контекстом (userId и т. п.).
   Никаких секретов в логах: `redact` для `authorization`, `cookie`, `password`, `token`.
3. Медленные запросы: mongoose-плагин, логировать `operation`, `collection`, `durationMs`
   при `> 200 мс` (уровень `warn`).

ЧАСТЬ 2. Health и жизненный цикл.
4. `GET /api/health` → `{ status: 'ok'|'degraded'|'down', db: 'up'|'down', uptime,
   version, timestamp, redis: 'up'|'down'|'off' }`; 200 при `ok`/`degraded`, 503 при `down`.
   Оставь `GET /api/health/live` — простой liveness без БД (для Render health check).
5. Graceful shutdown: по `SIGTERM` перестать принимать соединения, дождаться
   in-flight (таймаут 10 с), закрыть mongoose/redis, выйти с кодом 0.

ЧАСТЬ 3. Redis и лимиты.
6. Поставь `ioredis` (опционально: если `REDIS_URL` не задан — работаем как раньше,
   но с предупреждением один раз на старте). Подключи store для `express-rate-limit`
   (интерфейс v8: `init/increment/decrement/resetKey`), замени заглушку в
   `src/middleware/security.js` и убери предупреждение при настроенном Redis.
7. Кэш, который переживает деплой: перенеси кэш фасетов (из P0) и топов в Redis с
   TTL, оставив in-memory L1 на 30 с.

ЧАСТЬ 4. Error tracking.
8. Backend: `@sentry/node` — инициализация в `src/server.js` до роутов, `setupExpressErrorHandler`
   после роутов, `SENTRY_DSN` из env; ошибки без DSN просто не отправляются.
9. Frontend: `@sentry/react` + `Sentry.ErrorBoundary` вместо самописного (из P0),
   `VITE_`/`REACT_APP_SENTRY_DSN`, `tracesSampleRate: 0.1`; в CI — загрузка source maps
   (`@sentry/cli`), без токена шаг пропускается.
10. Алерты: скрипт/инструкция — как смотреть 5xx и `db: down` в Sentry; в отчёте
    опиши, что настроить в панели (правила алертов), код для этого не нужен.

ЧАСТЬ 5. Тесты.
11. `tests/health.test.js` — 200/503 в зависимости от состояния БД, наличие `version`,
    `X-Request-Id` в ответе; `tests/logging.test.js` — логгер не пишет секреты
    (проверить на объекте с `authorization`), redact работает.

ГРАНИЦЫ:
- Не логировать тела запросов целиком (там пароли) и `ip` в открытом виде.
- Redis опционален: без `REDIS_URL` всё работает как раньше.
- Не менять существующие коды ошибок и формат `{ error: { code, message } }`.

КРИТЕРИИ ПРИЁМКИ:
- Каждый ответ содержит `X-Request-Id`; в логах — строка на запрос с тем же id.
- `/api/health` отражает реальное состояние БД; при остановленной Mongo — 503.
- `SIGTERM` завершает процесс без обрыва активных запросов (проверить скриптом).
- При `RATE_LIMIT_STORE=redis` лимиты сохраняются между рестартами (тест).
- Ошибка на фронте попадает в Sentry (проверить на тестовом DSN или описать шаги).
- Тесты зелёные.

ОТЧЁТ: какие события логируются, что редактируется, как проверяли graceful shutdown,
что нужно настроить в Render/Sentry руками.
````

### P8 — HTTP-кэширование публичных GET

````text
Роль: senior backend инженер.
  BACKEND: C:\Users\borod\cinephilium-backend
Ветка: feat/http-cache.

КОНТЕКСТ:
- Ни один GET-роут не выставляет `Cache-Control` (единственные вхождения — `no-store`
  в рекомендациях). Каталог, топы, фасеты, страница фильма идут в Mongo при каждом заходе.
- Индексы под сортировки уже есть (`Film.stats.*`), данные меняются редко.
- Фронт ходит на `https://cinephilium-backend.onrender.com/api` (кросс-домен, CORS настроен).

ЦЕЛЬ: публичные чтения кэшируются на CDN/прокси и в браузере, p95 падает, Atlas
разгружается, персонализированное по-прежнему не кэшируется.

ЧАСТЬ 1. Механизм.
1. Создай `src/middleware/httpCache.js` с двумя функциями:
   - `publicCache(seconds, swrSeconds)` → `Cache-Control: public, s-maxage=<seconds>,
     stale-while-revalidate=<swr>` + `Vary: Accept-Encoding, Accept`;
   - `privateCache()` → `Cache-Control: private, max-age=0, must-revalidate` (для
     авторизованных ответов).
2. ETag: Express уже отдаёт слабый ETag для JSON — проверь и задокументируй, что 304
   приходит при `If-None-Match`. Для тяжёлых агрегатов (фасеты, топ) — свой хеш от
   JSON ответа.

ЧАСТЬ 2. Применение.
3. `publicCache(60, 600)`: `GET /films`, `GET /films/top`, `GET /films/facets`,
   `GET /films/:id` (без авторизации; с токеном — `privateCache()`),
   `GET /persons/:id`, `GET /studios/:id`, `GET /top/*`.
4. `privateCache()`: всё, что отдаёт `userRating`/`liked`/`watchlist`, `/users/:id`,
   профильные вкладки, `/events`, `/recommendations` (`no-store` уже есть).
5. `GET /films/:id` с токеном: ответ зависит от пользователя — `Vary: Authorization` не
   кэшируем на CDN, а ставим `private`.
6. Инвалидация: `POST /films/import` и правка полей админом увеличивают счётчик версии
   каталога (`films:v`, в Redis или in-process) — она входит в `s-maxage`-сегмент
   нельзя, поэтому просто сократи TTL фасетов/топов до 30 с при импорте (сброс L1).
   Опиши выбранную стратегию в отчёте.

ЧАСТЬ 3. Проверка.
7. Тесты `tests/http-cache.test.js`: заголовки на публичных роутах, `private` на
   авторизованных, 304 при повторном запросе с ETag, фасеты не кэшируются дольше TTL.
8. Замер: `curl -w '%{time_total}'` до/после на `/films?limit=20` и `/films/facets`
   (с холодным и прогретым кэшем), цифры — в отчёт.

ГРАНИЦЫ:
- Никаких `public` на ответах, содержащих данные пользователя.
- Не кэшировать `POST`/`DELETE`.
- Не ломать CORS-заголовки (`Access-Control-Allow-Origin` должен остаться).

КРИТЕРИИ ПРИЁМКИ:
- `curl -I /api/films?limit=20` показывает `Cache-Control: public, s-maxage=60…` и ETag.
- Повторный запрос с `If-None-Match` → 304.
- Ответ с токеном содержит `private`, без токена — `public`.
- Время прогретого ответа падает минимум в 3 раза (фасеты — в 10+).
- Тесты зелёные.

ОТЧЁТ: таблица роутов и их политик, стратегия инвалидации, замеры до/после.
````

### P9 — Инженерная база: тесты, линт, e2e (Vite и TS — опционально)

> **Статус 2026-12-09:** обязательна только часть 3 (линт, Playwright, LHCI) — она
> делается в текущем цикле как P9a на текущем CRA. Части 1–2 (Vite + React 19, TS)
> отложены до триггера, см. 6.5.

````text
Роль: senior frontend инженер (миграции).
  FRONTEND: C:\Users\borod\cinephilium-frontend  (React 18 + CRA 5, JS/JSX)
Ветка: feat/vite-ts.

КОНТЕКСТ:
- CRA 5 (`react-scripts`) не поддерживается с 2022, сборка и dev-сервер медленные.
- 4 фронтовых теста (`*.test.js`) на 128 файлов исходников; бэкенд при этом покрыт 41
  тестовым файлом. Нет lint-скрипта, нет e2e, нет бюджета производительности.
- CI `.github/workflows/test.yml`: `npm test -- --watchAll=false` + `npm run build`
  (сборка валится на warning'ах).
- Используются `REACT_APP_API_URL` и CRA-специфика (`%PUBLIC_URL%`, `process.env`).

ЦЕЛЬ: быстрый тулчейн, типы на границах API, линт и e2e в CI, бюджет Lighthouse —
чтобы регрессии ловились автоматически.

ЧАСТЬ 1. Vite + React 19 (ОПЦИОНАЛЬНО, отложено — см. 6.5).
1. Замени `react-scripts` на `vite` + `@vitejs/plugin-react`. Перенеси `index.html` из
   `public/` в корень, `%PUBLIC_URL%` → относительные пути, `process.env.REACT_APP_*` →
   `import.meta.env.VITE_*` (оставь фолбэк на `REACT_APP_*` через `loadEnv`, чтобы не
   ломать Vercel-переменные; в отчёте перечисли, какие переменные надо переименовать).
2. Обнови React до 19 и react-dom до 19, react-router-dom до актуальной 6.x.
   Проверь: `ReactDOM.createRoot`, `StrictMode`, порталы модалок, `findDOMNode`,
   устаревшие `defaultProps` — исправь. Никаких функциональных изменений.
3. Jest → `vitest` + `@testing-library/react`: портируй 4 существующих теста, сохрани
   их смысл (`src/components/ActivityFeed/activityModel.test.js`,
   `src/utils/scoring.test.js`, `src/utils/credits.test.js`,
   `src/pages/FilmPage/components/ReviewsSection/ReviewsSection.test.js`).
4. Скрипты: `dev`, `build`, `preview`, `test`, `lint`, `lint:fix`, `typecheck`.

ЧАСТЬ 2. TypeScript (ОПЦИОНАЛЬНО, отложено — см. 6.5).
5. `tsconfig.json` с `allowJs: true`, `checkJs: false`, `strict: true` для новых файлов;
   конвертируй в `.ts` только: `src/api/client.js`, `src/api/*.js`, `src/utils/posterUrl.js`,
   `src/utils/scoring.js`, `src/utils/constants.js` (типы `Criterion`, `BlockWeights`,
   `Rating`, `FilmCard`, `FilmDetail`, `User`, `Pagination`, `ApiError`).
6. Опиши контракты API в `src/types/api.ts` по фактическим ответам бэкенда: помни,
   что вайб-оценка — `completeness: 'vibe'` без `technicalScore`/`combinedScore`
   (не `0`), а в списках агрегаты могут быть `null`.

ЧАСТЬ 3. Качество.
7. ESLint 9 (flat config) + Prettier: правила проекта (без `any` в новом TS, hooks deps,
   no-console кроме warn/error), `npm run lint` в CI, 0 warning'ов на текущем коде —
   если есть наследие, заведи `// TODO(lint)` и список в отчёте.
8. Playwright (`@playwright/test`): 5 сценариев против локального стека (или staging):
   вход по инвайту → оценка вайб → апгрейд до полной → комментарий → дневник;
   каталог с фильтрами; страница фильма рендерит оценки; 404; гостевая главная.
   Артефакты (trace/screenshot) в CI. Скрипт `npm run e2e`.
9. Lighthouse CI (`.lighthouserc.json`): бюджеты `performance ≥ 0.85`,
   `LCP ≤ 2500 ms`, `CLS ≤ 0.1`, `total-byte-weight ≤ 900 KB` на `/`, `/catalog`,
   `/film/:id`; запуск в отдельном job против `preview`-сборки.
10. `ErrorBoundary` и `404` из P0 сохранить; после миграции проверить, что они работают.

ГРАНИЦЫ:
- Миграция не меняет поведение UI и API-контракты; визуальные регрессии недопустимы.
- Не переписывать `src/api/client.js` логику (только типизация и перенос синтаксиса).
- Не тащить Next.js/SSR — это отдельное решение (см. P1), здесь только Vite.

КРИТЕРИИ ПРИЁМКИ:
- `npm run build` ≤ 20 с, `npm run dev` стартует ≤ 2 с, HMR работает.
- Все 4 теста портированы и зелёные, `npm run lint` — 0 warning'ов,
  `npm run typecheck` — 0 ошибок.
- `npm run e2e` — 5 сценариев зелёные локально и в CI.
- LHCI в CI выдаёт отчёт и валится только при выходе за бюджет.
- Визуальная проверка ключевых экранов (главная, каталог, фильм, профиль) — без
  отличий от текущей сборки (скриншоты до/после в отчёте).

ОТЧЁТ: таблица «было/стало» по времени сборки и dev, список переименованных env,
список файлов, которые остались JS и почему, инструкция для Vercel (build command,
output dir).
````

### P10 — «Итоги года», импорт из Letterboxd, онбординг

````text
Роль: senior full-stack продуктовый инженер.
  BACKEND:  C:\Users\borod\cinephilium-backend
  FRONTEND: C:\Users\borod\cinephilium-frontend
Ветки: feat/year-review-import в обоих.

КОНТЕКСТ:
- Дневник (`src/models/Watch.js`: `watchedAt`, `isRewatch`, `tags`) и оценки (15 критериев +
  вайб) уже есть; есть ачивки и баллы (`src/utils/achievements.js`, `src/utils/points.js`).
- Карточка шаринга рисуется на клиенте (`shareCardRenderer.js`), серверных OG-картинок
  пока нет (P1 их добавляет).
- Регистрация по инвайту; переносить историю из Letterboxd/IMDb вручную — барьер.
- Движку рекомендаций нужен профиль: при малом числе оценок блок пустой.

ЦЕЛЬ: виральная персональная карточка «мой год в кино», быстрый онбординг через импорт
истории и понятный прогресс до персональных рекомендаций.

ЧАСТЬ 1. Бэкенд: итоги года.
1. `GET /api/users/me/year-review?year=YYYY` (auth) → `{ year, filmsWatched, rewatches,
   uniqueFilms, hours (по film.runtime, если есть), topGenres[5], topPeople[5]
   (режиссёры/актёры из credits), topDecades[3], averageCombined, bestFilm,
   worstFilm, mostRatedGenre, ratingsCount, firstWatch, lastWatch }`.
   Считай агрегациями по `Watch` за год (индекс `userId+watchedAt` есть) + `Rating`;
   жанры/люди — через `$lookup` на Film (или двумя запросами с `$in`, если так проще —
   тогда опиши).
2. Кэш 1 час на пользователя+год; ответ `private, max-age=300`.
3. Edge-кейсы: 0 просмотров → `{ empty: true }` + 200; год в будущем → 400; год без
   данных, но с оценками — считай по оценкам (`createdAt` внутри года), поле
   `source: 'watches'|'ratings'|'mixed'`.
4. Тесты: пустой год, только оценки, пересмотры, часы без `runtime` (не падать),
   приватность (только свои данные).

ЧАСТЬ 2. Бэкенд: импорт Letterboxd.
5. `POST /api/users/me/import/letterboxd` — принимает `multipart/form-data` (файл
   `ratings.csv` и/или `watched.csv`, до 5 МБ, лимит 1 импорт в 10 минут) или JSON
   `{ ratings: "csv-текст" }`. Парсинг CSV без внешних библиотек (простой парсер с
   кавычками) — или `csv-parse`, если он уже есть; иначе свой на 30 строк.
6. Сопоставление: `Name,Year,Rating` → поиск фильма по `titleLower` + год (±1) →
   фолбэк `GET /api/tmdb/search` → создание фильма через существующий импорт
   (`POST /api/films/import`) с баллами как у обычного добавления. Рейтинг Letterboxd
   (0.5–5) маппится в вайб 1–10 (`×2`, округление) с `completeness: 'vibe'`;
   если есть `Watched Date` — создаётся `Watch`.
7. Ответ: `{ imported, skipped, ambiguous: [{ line, name, year, candidates: [...] }],
   errors: [...] }` (не более 50 ambiguous в ответе, остальное — в отчёте задания
   импорта `ImportJob` с TTL 7 дней). Ручное разрешение:
   `POST /api/users/me/import/letterboxd/resolve` (`{ jobId, choices: [{ line, tmdbId | filmId | 'skip' }] }`).
8. Идемпотентность: повторный импорт тех же строк не создаёт дублей (по `tmdbId` +
   `watchedAt`), оценка обновляется только если пустая.
9. Тесты: парсер (кавычки, запятые в названиях, BOM, CRLF), маппинг рейтинга,
   ambiguous, лимиты размера/частоты, идемпотентность.

ЧАСТЬ 3. Фронтенд.
10. Страница `/me/year/:year` (`src/pages/YearReviewPage`): крупные цифры (фильмы, часы,
    средний балл), топ-жанры полосами, топ-люди, лучший/худший фильм с постерами,
    кнопка «Поделиться карточкой» — рендер PNG на клиенте через существующий
    `shareCardRenderer`-подход (вайб-стиль: bordeaux/serif), скачивание + копирование ссылки.
11. Ссылка на «Итоги года» в профиле и на главной (если год закончился / есть данные).
12. Страница импорта `/profile/import` (`src/pages/ImportPage`): drag-and-drop CSV,
    прогресс, отчёт (импортировано/пропущено), таблица «неоднозначные» с выбором
    кандидата из TMDB (существующий список поиска), кнопка «Завершить».
13. Онбординг: на главной/в профиле — прогресс «Оценено N из 10 фильмов, чтобы включить
    персональные рекомендации» (для N < 10), ссылка на каталог; после 10 — блок
    рекомендаций уже работает (из P4).

ГРАНИЦЫ:
- Импорт не создаёт полноценных оценок по 15 критериям (только вайб) — текста и
  критериев в CSV нет; это должно быть явно написано в UI.
- Не отправлять на сервер больше 5 МБ и не хранить файл дольше обработки.
- Приватность: импортированные просмотры подчиняются `privacy.hideProfile/hideFromFeed`
  так же, как обычные.

КРИТЕРИИ ПРИЁМКИ:
- Импорт 200 строк из реального `ratings.csv` Letterboxd проходит за < 30 с, отчёт
  содержит понятные цифры и список неоднозначных.
- Повторный импорт не создаёт дублей (проверить на тесте и руками).
- «Итоги года» открываются для года с данными и корректно показывают пустой год.
- Карточка шаринга скачивается как PNG и открывается в Telegram с осмысленным превью
  (после P1 — серверный OG).
- Тесты бэкенда зелёные, фронт собирается без warning'ов.

ОТЧЁТ: как маппится рейтинг, как решаются неоднозначности, что происходит на больших
файлах, скриншоты страниц, что осталось (IMDb-импорт, автоматический перенос дат).
````

---

## 5. Риски и точки, где нужен человек

| Риск | Где | Что делать |
|---|---|---|
| Полную оценку нельзя отменить (`F10/1A`) | `src/routes/ratings.routes.js:471-491` | Решение продукта: оставить как есть или разрешить удаление с подтверждением и кулдауном. Спросить до P3/P5. |
| SPA-индексация требует пререндера/SSR | P1 | Если `react-snap` нестабилен — ограничиться sitemap + метаданными, SSR вынести в отдельный проект после P9. |
| `sharp` на Render (память/размер) | P2 | Проверить холодный старт и RAM до мержа; при проблемах — только JPEG-оптимизация без AVIF. |
| Redis как новая инфраструктура | P7/P8 | Без `REDIS_URL` всё должно работать в памяти; Redis — ускорение, не зависимость. |
| Соцграф меняет приватность | P5 | Скрытые профили: нельзя подписаться, нельзя увидеть подписчиков. Согласовать формулировки с `privacy.js`. |
| Импорт может засорить базу | P10 | Лимиты, `ImportJob` с TTL, отчёт и ручное подтверждение неоднозначных. |
| Миграция Vite ломает env на Vercel | P9 | Фолбэк на `REACT_APP_*`, чек-лист переменных в отчёте, деплой в preview до мержа. |

---

## 6. Хронология после P0

P0 закрыт: frontend `feat/baseline-hygiene` (404, ErrorBoundary, скролл, заголовки,
`docs/PERF_BASELINE.md`), backend `feat/baseline-hygiene` (курсор ленты, кэш фасетов).

### 6.1 Шаг 0 — до любых новых веток (полдня)

1. Закоммитить на фронтенде `.github/` — сейчас workflow лежит **неотслеживаемым**,
   то есть CI не запускался ни разу. Без этого P9 некуда встраивать e2e/LHCI.
2. Удалить из корня фронтенда мусор: `gitdiff_*.txt` (13 файлов), `CINEPHILIUM_BRANCH_INVENTORY.md`.
3. Смержить `feat/baseline-hygiene` → `main` (frontend) и → `bfilm/integration` (backend),
   удалить ветки. Дальше каждая задача ветвится от обновлённой базы.
4. Зафиксировать правило перемера: Lighthouse гоняется тем же способом, что в
   `docs/PERF_BASELINE.md` (локальный бэкенд :5001, прод-прокси картинок, прогрев,
   3 прогона, медиана).

### 6.2 Порядок

Обозначения: FE — агент на фронтенде, BE — агент на бэкенде. Сроки — рабочие дни
одного аккуратного агента, календарь — при двух параллельных агентах.

| Дни | FE (последовательно) | BE (последовательно) | Гейт после шага |
|---|---|---|---|
| 1 | Шаг 0 | Шаг 0 | обе базы обновлены, CI зелёный |
| 2–4 | **P2** фронт: srcset, width/height, preload бэкдропа | **P2** бэк: `fmt` в прокси, `Film.posterColor`, backfill | перемер: вес картинок −35 %, CLS ≤ 0.02 |
| 5–8 | **P9a**: ESLint + Playwright + LHCI на текущем CRA (solo, ~3 дня) | 5–7 **P7a** логи/health/Redis-store; 8–9 **P8** кэш-заголовки | P8: 304 и `Cache-Control` на публичных GET |
| 10–13 | **P3** фронт: React Query, `/auth/me` один раз, композитный ответ фильма | 10–12 **P3** бэк: `/films/:id/page`, `?ids=`; 10–14 **P1** бэк: sitemap + `/api/og/film/:id.png` | 1 запрос на фильм, 0 при возврате в каталог |
| 14–16 | **P1** фронт: мета, JSON-LD, robots, пререндер каталога | 14–17 **P4** бэк: `/films/:id/similar`, гостевой режим, `/recommendations/profile-summary` | OG-карточка фильма в мессенджере |
| 17–19 | **P4** фронт: «Похожее», гостевая подборка, карта вкуса | 18–21 **P6** бэк: `/api/search`, `suggest`, `originalTitleLower` | p95 `/search` ≤ 200 мс |
| 20–23 | **P6** фронт: палитра ⌘K, подсказки в каталоге, пустой результат | 22–30 **P5** бэк: Follow, лента «подписки», Notification, дайджест | поиск с опечатками, лента по подпискам |
| 24–29 | **P5** фронт: кнопка подписки, переключатель ленты, колокольчик, настройки | 31–35 **P10** бэк: year-review, импорт Letterboxd, resolve | уведомления и подписки в проде |
| 30–34 | **P10** фронт: `/me/year/:year`, `/profile/import`, онбординг-прогресс | 36–38 буфер: индексы, миграции, reconcile-скрипты | импорт 200 строк < 30 с, без дублей |
| 35–38 | буфер: приёмочные правки, повторный Lighthouse, CHANGELOG/README | буфер: то же | итоговые метрики vs baseline |

Итого ~8 календарных недель; без буфера — ~7.

### 6.3 Что можно и что нельзя параллелить

Можно одновременно (разные репозитории или непересекающиеся файлы):

- **FE и BE любой задачи** — разные репозитории, контракт фиксируется в промпте заранее
  (новые поля: `posterColor`, `fmt`, `isFollowing`, `similar`).
- **P2-бэк ↔ P2-фронт**, **P4-бэк ↔ P3-фронт**, **P1-бэк ↔ P3-фронт**, **P6-бэк ↔ P5-бэк**.
- **P5-бэк ↔ P3/P4/P6-бэк** — P5 живёт в новых моделях/роутах и не правит `films.routes.js`.
- **P9a (линт/e2e/LHCI) ↔ любой бэкенд-промпт**.

Нельзя одновременно:

- **Два фронтенд-промпта** — все они правят `Header.jsx`, `App.js`, страницы.
  Фронт всегда последователен.
- **P3-бэк ↔ P4-бэк** на `films.routes.js` — вынеси `/similar` в отдельный
  `src/routes/similar.routes.js`, тогда можно.
- **P7a ↔ P8** — оба меняют `src/app.js` (порядок middleware). Сначала P7a.
- **P2-бэк ↔ P8** на `films.routes.js` (импорт и заголовки) — сначала P2-бэк.
- **P1-фронт ↔ P3-фронт** — обе правки на всех страницах; P1 после P3, иначе двойная
  переделка одной и той же разметки.
- **P5-фронт ↔ P6-фронт** — `Header.jsx` и главная.

Правило: один агент — один репозиторий — один набор файлов. Если задача трогает
`Header.jsx`, `App.js` или `films.routes.js` — это точка сериализации, второй агент ждёт.

### 6.4 Пересмотр приоритетов по факту baseline

- **P2 вперёд всех**: LCP 4,3–5,6 с и 1,4–1,7 МБ картинок — главный рычаг, TBT при этом
  0–25 мс, то есть JS не узкое место.
- **Vite отложен**: TBT уже ~0, пользовательских метрик миграция не улучшит. В цикле
  остаётся только P9a (линт, Playwright, LHCI) на текущем CRA; Vite/TS — по триггеру, 6.5.
- **P3 полезен, но меньше, чем казалось**: 45–62 запроса за навигацию — это в основном
  картинки (20–24) и API; после P2 вес упадёт, а P3 сократит API-запросы с ~15 до 1–2
  на страницу фильма и уберёт перезапросы при возврате.
- CLS 0,204 на мобильной главной — закрывается в P2 (width/height + плейсхолдеры),
  отдельной задачи не нужно.

### 6.5 Решение по Vite и TypeScript (2026-12-09)

**В этом цикле на Vite не переходим.** Vite попал в план не как ускорение, а как
разблокировка для P1: CRA 5 устарел, а `react-snap` не развивается, поэтому пререндер
на CRA хрупкий.

Почему не сейчас:

- Baseline: TBT 0–25 мс, JS не узкое место — пользователь от миграции не выигрывает ничего.
- Миграция трогает `index.html`, build-скрипты, env (`REACT_APP_*` → `VITE_*`) и настройки
  Vercel: риск сломать деплой именно в месяц, когда идут P2 и P1.
- TypeScript на 22 997 строк — не «инкрементально за 6 дней», а отдельный проект; в одну
  задачу с Vite его смешивать нельзя.
- P1 закрывается и без Vite: метаданные, JSON-LD, sitemap и серверные OG-картинки дают
  основной эффект, пререндер каталога — опция, а не обязательство.

Что делаем вместо (P9a, ~3 дня, на CRA): ESLint 9 + Prettier, Playwright (5 сценариев),
LHCI-бюджеты в CI, `npm run lint` в workflow. Этого достаточно, чтобы ловить регрессии
P2–P10, и это не конфликтует с параллельной работой над страницами.

Триггеры возврата к Vite (любой из них):

1. В P1 выясняется, что пререндер нужен, а `react-snap` на CRA не даётся.
2. Обновление зависимостей ломает `react-scripts` (webpack 5 / совместимость с Node).
3. Dev-цикл CRA становится ежедневной болью: полная пересборка > 20 с или HMR «не живёт».
4. Нужны возможности React 19, которых нет в 18.

TypeScript — отдельное решение, не привязанное к Vite. Минимальный полезный шаг:
`src/types/api.ts` + типизация `src/api/*` и `src/utils/scoring.js` (3–5 дней), делать
тогда, когда начнут ловиться ошибки контракта, которые не ловит валидатор бэкенда.
