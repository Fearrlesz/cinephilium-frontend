# Baseline производительности фронтенда

Дата замера: 2026-12-09.
Ветка: `feat/baseline-hygiene` (до неё — `main`).
Node: v24.22.1. Lighthouse: 13.7.0. Chrome: 158.0.8127.108.

Это точка отсчёта «до»: числа снимались на прод-сборке текущего кода, а не на
дев-сервере. Любое последующее ускорение сравнивается с этими значениями.

## Как снимались числа

1. `GENERATE_SOURCEMAP=false npm run build` — прод-сборка CRA.
2. `npx serve -s build -l 5000` — статика на `http://localhost:5000`.
3. API — локальный бэкенд на `http://localhost:5001` (`node src/server.js`,
   переменная `CORS_ORIGIN=http://localhost:5000`), данные — боевая база Atlas.
   Публичный API на Render не отдаёт `Access-Control-Allow-Origin` для
   localhost, поэтому браузерные замеры против него невозможны.
4. Картинки — через боевой прокси `https://cinephilium-backend.onrender.com`
   (`REACT_APP_BACKEND_URL`): `image.tmdb.org` с машины замера напрямую
   недоступен, а прокси отдаёт те же байты, что и в проде.
5. Перед серией — прогрев API (`films`, `events`, `top`, `facets`, страница
   фильма), чтобы первый прогон не мерил холодный запрос к Atlas.
6. `npx lighthouse <url> --only-categories=performance` — мобильный профиль по
   умолчанию (эмуляция Moto G, Slow 4G, CPU 4x); десктоп — `--preset=desktop`.
   По одному прогону на страницу: числа шумят на ±5–10% (на мобильной главной
   разброс между прогонами дошёл до 63–68 по Performance и 0,204–0,29 по CLS),
   для сравнения «до/после» прогонять одинаковым способом.

Страницы: `/`, `/catalog`, `/film/6aa95d937b2ab4f8a68cff3a`
(«Аватар: Пламя и пепел», 2025).

## Результаты

| Страница | Профиль | Performance | LCP | CLS | TBT | FCP | Speed Index |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | mobile | 68 | 5,57 с | 0,204 | 25 мс | 2,13 с | 2,27 с |
| `/` | desktop | 93 | 1,41 с | 0,097 | 0 мс | 0,50 с | 0,70 с |
| `/catalog` | mobile | 83 | 4,32 с | 0 | 5 мс | 2,12 с | 2,34 с |
| `/catalog` | desktop | 98 | 1,12 с | 0,003 | 0 мс | 0,53 с | 0,80 с |
| `/film/<id>` | mobile | 77 | 5,57 с | 0 | 7 мс | 2,21 с | 2,33 с |
| `/film/<id>` | desktop | 97 | 1,28 с | 0,003 | 0 мс | 0,51 с | 0,86 с |

Сеть за навигацию:

| Страница | Профиль | Запросов | Картинок | Вес картинок | Общий вес |
| --- | --- | --- | --- | --- | --- |
| `/` | mobile | 62 | 20 | 1 379 КБ | 1 988 КБ |
| `/` | desktop | 62 | 20 | 1 379 КБ | 1 988 КБ |
| `/catalog` | mobile | 45 | 21 | 1 702 КБ | 2 312 КБ |
| `/catalog` | desktop | 60 | 21 | 1 702 КБ | 2 316 КБ |
| `/film/<id>` | mobile | 53 | 22 | 509 КБ | 1 163 КБ |
| `/film/<id>` | desktop | 55 | 24 | 539 КБ | 1 193 КБ |

Кроме картинок в общий вес входят шрифты, JS, CSS и JSON API. Два «упавших»
запроса в каждом прогоне — ожидаемые 401 от `/api/recommendations` и
`/api/auth/refresh` для гостя, а не ошибки страницы.

## Размеры бандла (gzip)

| Файл | Размер |
| --- | --- |
| `static/js/main.*.js` | 152,3 КБ |
| `static/css/main.*.css` | 26,9 КБ |
| `static/js/665.*.chunk.js` + `static/css/665.*.chunk.css` | 2,2 КБ + 1,2 КБ (PersonPage, lazy) |
| `static/js/549.*.chunk.js` + `static/css/549.*.chunk.css` | 2,1 КБ + 1,1 КБ (StudioPage, lazy) |

Итого: ~186 КБ gzip на первую загрузку плюс ленивые чанки профилей персоны и
студии.

## Что видно из чисел

- Мобильный LCP упирается в 4,3–5,6 с на всех трёх страницах. Главная и каталог
  ждут постеры, страница фильма — данные и постеры; FCP ~2,1 с задаёт
  белый экран до первого рендера.
- CLS 0,204 на мобильной главной — лучший кандидат на дешёвое исправление:
  карточки ленты/подборок «прыгают» до загрузки картинок.
- Вес картинок 1,4–1,7 МБ на главной и в каталоге — основная часть трафика;
  размеры постеров и `srcset` дадут больше, чем любая оптимизация JS.
- TBT почти везде 0–25 мс: JS-исполнение не является узким местом, сеть и
  рендер важнее.
- 45–62 запроса за навигацию — второй по важности повод для сокращения:
  каталог и главная тянут заметно больше, чем нужно для первого экрана.

## Воспроизведение

```powershell
# бэкенд
cd C:\Users\borod\cinephilium-backend
$env:PORT='5001'; $env:CORS_ORIGIN='http://localhost:5000'
node src/server.js

# фронтенд
cd C:\Users\borod\cinephilium-frontend
$env:GENERATE_SOURCEMAP='false'
$env:REACT_APP_API_URL='http://localhost:5001/api'
$env:REACT_APP_BACKEND_URL='https://cinephilium-backend.onrender.com'
npm run build
npx serve -s build -l 5000

# замеры
npx lighthouse http://localhost:5000/ --only-categories=performance --output=json --output-path=.perf/mobile-home.json --quiet
npx lighthouse http://localhost:5000/ --preset=desktop --only-categories=performance --output=json --output-path=.perf/desktop-home.json --quiet
```

Сырые отчёты лежат в `.perf/` (не коммитятся).
