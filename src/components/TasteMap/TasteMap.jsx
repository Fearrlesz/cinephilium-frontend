import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchProfileSummary } from '../../api/recommendations';
import { queryKeys } from '../../api/queryKeys';
import { BLOCK_NAMES, CRITERIA_CONFIG, GENRE_LABELS } from '../../utils/constants';
import { BLOCK_COLORS, formatDelta, formatScore } from '../../utils/scoring';
import './TasteMap.css';

const ROLE_WORDS = { director: 'режиссёр', actor: 'актёр' };

// Источники canonical-весов из resolveCanonicalWeights. Ключи приходят с
// бэкенда, человеческий текст живёт здесь.
const CANONICAL_SOURCES = {
  settings: 'весам из настроек',
  'trimmed-window': 'урезанному среднему последних полных оценок',
  'weighted-median-window': 'взвешенной медиане последних полных оценок',
  'median-all': 'медиане всех полных оценок',
  default: 'дефолтной схеме'
};

function plotLabel(preset) {
  return GENRE_LABELS[preset] || preset;
}

/**
 * «Заявляю ↔ делаю»: декларативные веса блоков (среднее по полным оценкам)
 * против canonicalWeights, с которыми реально работает движок рекомендаций.
 *
 * DECISION: не рисуем два отдельных блока — иначе пользователь сравнивает
 * числа глазами. Ряд на блок: верхняя полоса — заявляю, нижняя — делает
 * Кадрик, справа дельта в процентных пунктах.
 */
function WeightComparison({ profile }) {
  const declaredByKey = new Map((profile.declared || []).map((entry) => [entry.key, entry.weight]));
  const canonicalByKey = new Map((profile.canonical || []).map((entry) => [entry.key, entry.weight]));
  const deltaByKey = new Map((profile.delta || []).map((entry) => [entry.key, entry.delta]));
  const clampPercent = (value) => Math.max(0, Math.min(100, value || 0));

  return (
    <div className="taste-weights-section taste-dual-section">
      <div className="taste-section-head">
        <h3 className="taste-column-title">Заявляю ↔ делаю</h3>
        <span className="taste-section-note">ваши веса против тех, с которыми считает Кадрик</span>
      </div>

      <ul className="taste-dual">
        {CRITERIA_CONFIG.map((block, index) => {
          const declared = declaredByKey.get(block.key);
          const canonical = canonicalByKey.get(block.key);
          const delta = deltaByKey.get(block.key);
          const colors = BLOCK_COLORS[block.key];
          return (
            <li key={block.key} className="taste-dual-row">
              <span className="taste-dual-label">{BLOCK_NAMES[index] || block.name}</span>

              <span className="taste-dual-tracks">
                <span
                  className="taste-dual-track"
                  title={`Заявляю: ${Number.isFinite(declared) ? `${Math.round(declared)}%` : '—'}`}
                >
                  <span
                    className="taste-dual-fill taste-dual-fill--declared"
                    style={{ width: `${clampPercent(declared)}%` }}
                  />
                </span>
                <span
                  className="taste-dual-track"
                  title={`Кадрик считает: ${Number.isFinite(canonical) ? `${canonical.toFixed(1)}%` : '—'}`}
                >
                  <span
                    className="taste-dual-fill"
                    style={{ width: `${clampPercent(canonical)}%`, background: colors?.solid }}
                  />
                </span>
              </span>

              <span className="taste-dual-values">
                <span className="taste-dual-numbers">
                  {Number.isFinite(declared) ? `${Math.round(declared)}%` : '—'}
                  <span className="taste-dual-arrow" aria-hidden="true">→</span>
                  {Number.isFinite(canonical) ? `${canonical.toFixed(1)}%` : '—'}
                </span>
                {Number.isFinite(delta) && Math.abs(delta) >= 0.1 && (
                  <span className={`taste-dual-delta ${delta > 0 ? 'is-up' : 'is-down'}`}>
                    {formatDelta(delta)} п.п.
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <div className="taste-dual-legend">
        <span><i className="taste-dual-swatch taste-dual-swatch--declared" aria-hidden="true" /> заявляю</span>
        <span><i className="taste-dual-swatch" aria-hidden="true" /> Кадрик считает</span>
      </div>

      <p className={`taste-dual-meta${profile.fallback ? ' is-fallback' : ''}`}>
        {profile.fallback
          ? 'Полных оценок с корректными весами пока мало — Кадрик берёт дефолтную схему 30/25/20/15/10. Это ещё не ваш вкус.'
          : `Кадрик сводит веса по ${CANONICAL_SOURCES[profile.source] || profile.source}, уверенность ${Math.round((profile.confidence || 0) * 100)}%.`}
      </p>
    </div>
  );
}

// Только цвета контракта: cyan / azure / фиолетовый звука / розовый стиля.
// Возвращаем CSS-переменные, чтобы палитра карты не расходилась с токенами.
const GENRE_PALETTE = [
  'var(--cyan)', 'var(--pink)', 'var(--block-sound-c1)', 'var(--azure)',
  'var(--cyan-bright)', 'var(--azure-bright)', 'var(--block-visual-c2)', 'var(--block-style-c2)'
];

function genreColor(genre) {
  if (!genre) return 'var(--ink-muted)';
  let hash = 0;
  for (let index = 0; index < genre.length; index += 1) {
    hash = (hash * 31 + genre.charCodeAt(index)) >>> 0;
  }
  return GENRE_PALETTE[hash % GENRE_PALETTE.length];
}

function formatWeight(value) {
  if (!Number.isFinite(value)) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/**
 * T/M-квадрант: X — техника на canonicalWeights, Y — вайб. Одна точка — одна
 * полная оценка. Вайб-рычаг считает, сколько итоговых баллов даёт +1 вайба.
 */
function TechVibeQuadrant({ data, threshold }) {
  if (!data?.points?.length) return null;

  const points = data.points;
  const averageTech = points.reduce((sum, point) => sum + point.tech, 0) / points.length;
  const averageVibe = points.reduce((sum, point) => sum + point.vibe, 0) / points.length;
  const plot = { left: 62, right: 446, top: 18, bottom: 274 };
  const x = (tech) => plot.left + (Math.max(0, Math.min(100, tech)) / 100) * (plot.right - plot.left);
  const y = (vibe) => plot.bottom - ((Math.max(1, Math.min(10, vibe)) - 1) / 9) * (plot.bottom - plot.top);
  const provisional = points.length < (threshold || 10);
  const lever = data.vibeLever || {};
  const genres = [...new Set(points.map((point) => point.genre).filter(Boolean))].slice(0, 8);
  const meanX = x(averageTech);
  const meanY = y(averageVibe);

  return (
    <div className="taste-quadrant-section">
      <div className="taste-section-head">
        <h3 className="taste-column-title">Техника и вайб</h3>
        <span className="taste-section-note">
          одна точка — один фильм · по горизонтали техника (0–100), по вертикали вайб (1–10)
          {provisional ? ' · предварительно' : ''}
        </span>
      </div>

      <div className="taste-quadrant-layout">
        <svg
          className="taste-scatter"
          viewBox="0 0 460 322"
          role="img"
          aria-label={`График «техника и вайб»: ${points.length} фильмов, в среднем техника ${averageTech.toFixed(1)} и вайб ${averageVibe.toFixed(1)}`}
        >
          <line x1={plot.left} y1={plot.bottom} x2={plot.right} y2={plot.bottom} className="taste-scatter-axis" />
          <line x1={plot.left} y1={plot.top} x2={plot.left} y2={plot.bottom} className="taste-scatter-axis" />
          {[0, 25, 50, 75, 100].map((tick) => (
            <g key={`x-${tick}`}>
              <line
                x1={x(tick)}
                y1={plot.top}
                x2={x(tick)}
                y2={plot.bottom}
                className="taste-scatter-grid"
              />
              <text x={x(tick)} y={plot.bottom + 20} textAnchor="middle" className="taste-scatter-tick">
                {tick}
              </text>
            </g>
          ))}
          {[1, 4, 7, 10].map((tick) => (
            <g key={`y-${tick}`}>
              <line
                x1={plot.left}
                y1={y(tick)}
                x2={plot.right}
                y2={y(tick)}
                className="taste-scatter-grid"
              />
              <text x={plot.left - 12} y={y(tick) + 4} textAnchor="end" className="taste-scatter-tick">
                {tick}
              </text>
            </g>
          ))}
          <line x1={meanX} y1={plot.top} x2={meanX} y2={plot.bottom} className="taste-scatter-mean" />
          <line x1={plot.left} y1={meanY} x2={plot.right} y2={meanY} className="taste-scatter-mean" />

          <text x={plot.left + 10} y={meanY - 10} className="taste-scatter-quadrant-label">вайбовые</text>
          <text x={plot.right - 10} y={meanY - 10} textAnchor="end" className="taste-scatter-quadrant-label">восторженные</text>
          <text x={plot.left + 10} y={meanY + 22} className="taste-scatter-quadrant-label">скептики</text>
          <text x={plot.right - 10} y={meanY + 22} textAnchor="end" className="taste-scatter-quadrant-label">технари</text>

          {points.map((point) => (
            <circle
              key={`${point.filmId || point.title}-${point.vibe}-${point.tech}`}
              cx={x(point.tech)}
              cy={y(point.vibe)}
              r={4 + (Number.isFinite(point.recency) ? point.recency : 0) * 3.2}
              fillOpacity="0.88"
              stroke="var(--surface)"
              strokeWidth="1.5"
              style={{ fill: genreColor(point.genre) }}
            >
              <title>{`${point.title}: техника ${formatScore(point.tech)} · вайб ${formatScore(point.vibe)}`}</title>
            </circle>
          ))}

          <text x={(plot.left + plot.right) / 2} y="314" textAnchor="middle" className="taste-scatter-axis-label">
            техника →
          </text>
          <text x="20" y={(plot.top + plot.bottom) / 2} textAnchor="middle" transform={`rotate(-90 20 ${(plot.top + plot.bottom) / 2})`} className="taste-scatter-axis-label">
            вайб →
          </text>
        </svg>

        <div className="taste-quadrant-side">
          <p className="taste-quadrant-average">
            В среднем: техника <strong>{averageTech.toFixed(1)}</strong> · вайб <strong>{averageVibe.toFixed(1)}</strong>
          </p>
          <p className="taste-quadrant-lever">
            <strong>+1 к вайбу = +{Number(lever.perVibePoint ?? 3).toFixed(1)}</strong>{' '}
            к итоговому баллу
          </p>
          {Number.isFinite(lever.exceedsTechShare) && (
            <p className="taste-quadrant-share">
              вайб перекрывает технику в {Math.round(lever.exceedsTechShare * 100)}% полных оценок
            </p>
          )}
          {lever.examples?.length > 0 && (
            <ul className="taste-quadrant-examples">
              {lever.examples.map((example) => (
                <li key={example.filmId || example.title}>
                  <span>
                    <strong>{example.title}</strong>
                    {' — '}вайб {formatScore(example.vibe)} против техники {formatScore(example.tech)}
                  </span>
                  <span className="taste-quadrant-gap">+{formatScore(example.gap)}</span>
                </li>
              ))}
            </ul>
          )}
          {genres.length > 0 && (
            <ul className="taste-quadrant-legend" aria-label="Жанры на графике">
              {genres.map((genre) => (
                <li key={genre}>
                  <i style={{ background: genreColor(genre) }} aria-hidden="true" />
                  {genre}
                </li>
              ))}
            </ul>
          )}
          {data.truncated && (
            <p className="taste-quadrant-truncated">
              на графике последние {points.length} из {data.count} оценок
            </p>
          )}
        </div>
      </div>

      <p className="taste-quadrant-note">
        Как читать: <strong>технари</strong> — высокая техника при сдержанном вайбе,{' '}
        <strong>вайбовые</strong> — наоборот. <strong>Восторженные</strong> — оба показателя выше
        среднего, <strong>скептики</strong> — оба ниже. Пунктирные линии — ваши средние.
      </p>
    </div>
  );
}

/**
 * Жанровая матрица: фактические веса блоков внутри жанра и дельта от
 * жанрового пресета. Серым — пресет, цветом — ваш вес.
 */
function GenreWeightMatrix({ matrix }) {
  if (!matrix?.rows?.length) return null;
  const hasShrunk = matrix.rows.some((row) => row.shrunk);

  return (
    <div className="taste-matrix-section">
      <div className="taste-section-head">
        <h3 className="taste-column-title">Жанровая матрица</h3>
        <span className="taste-section-note">вес блоков в вашем жанре против пресета</span>
      </div>

      <p className="taste-matrix-hint">Таблица шире экрана — прокрутите её вбок.</p>
      <div className="taste-matrix-scroll">
        <div className="taste-matrix">
          <span className="taste-matrix-corner" aria-hidden="true" />
          {CRITERIA_CONFIG.map((block, index) => (
            <span key={block.key} className="taste-matrix-col">{BLOCK_NAMES[index] || block.name}</span>
          ))}

          {matrix.rows.map((row) => {
            const weightByKey = new Map((row.weights || []).map((entry) => [entry.key, entry.weight]));
            const presetByKey = new Map((row.presetWeights || []).map((entry) => [entry.key, entry.weight]));
            const deltaByKey = new Map((row.delta || []).map((entry) => [entry.key, entry.delta]));
            return (
              <React.Fragment key={row.genre}>
                <span className="taste-matrix-genre">
                  {row.genre}
                  <span className="taste-matrix-count">
                    {row.count} {row.count === 1 ? 'оценка' : 'оценок'}
                    {row.shrunk ? ' · сжато' : ''}
                  </span>
                </span>
                {CRITERIA_CONFIG.map((block, index) => {
                  const weight = weightByKey.get(block.key);
                  const preset = presetByKey.get(block.key);
                  const delta = deltaByKey.get(block.key);
                  const colors = BLOCK_COLORS[block.key];
                  const clampPercent = (value) => Math.max(0, Math.min(100, value || 0));
                  return (
                    <span key={`${row.genre}-${block.key}`} className="taste-matrix-cell">
                      <span className="taste-matrix-bars" aria-hidden="true">
                        <span
                          className="taste-matrix-preset"
                          style={{ width: `${clampPercent(preset)}%` }}
                        />
                        <span
                          className="taste-matrix-actual"
                          style={{ width: `${clampPercent(weight)}%`, background: colors?.solid }}
                        />
                      </span>
                      <span className="taste-matrix-value" title={`${row.genre} · ${BLOCK_NAMES[index] || block.name}: ${formatWeight(weight)}%`}>
                        {formatWeight(weight)}%
                      </span>
                      {Number.isFinite(delta) && Math.abs(delta) >= 0.1 && (
                        <span className={`taste-matrix-delta ${delta > 0 ? 'is-up' : 'is-down'}`}>
                          {formatDelta(delta)}
                        </span>
                      )}
                    </span>
                  );
                })}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      <div className="taste-matrix-legend">
        <span><i className="taste-matrix-swatch taste-matrix-swatch--preset" aria-hidden="true" /> пресет жанра</span>
        <span><i className="taste-matrix-swatch taste-matrix-swatch--actual" aria-hidden="true" /> ваш вес</span>
        <span>дельта — в п.п.</span>
      </div>

      {hasShrunk && (
        <p className="taste-matrix-note">
          Жанры с числом оценок меньше {matrix.minRatings} подтянуты к пресету: один фильм в жанре
          ещё не жанровый вкус.
        </p>
      )}
    </div>
  );
}

// «Не оценивается: …» из подсказок критериев — готовый слой шкалы, не статистика.
const BLIND_SPOTS = CRITERIA_CONFIG.flatMap((block) =>
  block.criteria.map((criterion) => {
    const hint = criterion.hint || '';
    const marker = 'Не оценивается:';
    const start = hint.indexOf(marker);
    const clause = start >= 0 ? hint.slice(start + marker.length).trim().replace(/\.$/, '') : '';
    return clause ? { key: criterion.key, name: criterion.name, text: clause } : null;
  }).filter(Boolean)
);

function BlindSpots() {
  if (BLIND_SPOTS.length === 0) return null;
  return (
    <div className="taste-blind-section">
      <div className="taste-section-head">
        <h3 className="taste-column-title">Слепые зоны</h3>
        <span className="taste-section-note">что вы принципиально не штрафуете</span>
      </div>
      <ul className="taste-blind-list">
        {BLIND_SPOTS.map((spot) => (
          <li key={spot.key} className="taste-blind-item">
            <span className="taste-blind-what">{spot.text}</span>
            <span className="taste-blind-where">{spot.name}</span>
          </li>
        ))}
      </ul>
      <p className="taste-blind-note">
        Это не статистика, а устройство шкалы: эти вещи вынесены за скобки оценки — Кадрику не за что их штрафовать.
      </p>
    </div>
  );
}

function flexibilityLabel(value) {
  if (!Number.isFinite(value)) return '—';
  if (value < 0.25) return 'стабильный';
  if (value < 0.6) return 'гибкий';
  return 'переменчивый';
}

function flexibilityNote(value) {
  if (!Number.isFinite(value)) return 'Пока мало данных, чтобы судить об устойчивости весов.';
  if (value < 0.25) return 'Веса почти не меняются от фильма к фильму.';
  if (value < 0.6) return 'Веса слегка меняются под конкретный фильм.';
  return 'Веса сильно зависят от фильма.';
}

const TASTE_TABS = [
  { id: 'overview', label: 'Обзор' },
  { id: 'genres', label: 'Жанры и веса' },
  { id: 'criteria', label: '15 критериев' }
];

/**
 * Весовая энтропия и гибкость: насколько схемы весов гуляют между фильмами и
 * как последняя полная оценка двигает canonicalWeights.
 */
function WeightEntropy({ data }) {
  if (!data) return null;
  const flexibility = Number.isFinite(data.flexibility) ? data.flexibility : null;
  const label = flexibilityLabel(flexibility);
  const deltas = data.lastRatingShift?.deltas || [];
  const maxDelta = deltas.reduce(
    (best, entry) => (!best || Math.abs(entry.delta) > Math.abs(best.delta) ? entry : best),
    null
  );
  const maxDeltaLabel = maxDelta
    ? (BLOCK_NAMES[CRITERIA_CONFIG.findIndex((block) => block.key === maxDelta.key)] || maxDelta.key)
    : null;

  return (
    <div className="taste-entropy-section">
      <div className="taste-section-head">
        <h3 className="taste-column-title">Гибкость вкуса</h3>
        <span className="taste-section-note">насколько веса гуляют от фильма к фильму</span>
      </div>

      <div className="taste-flex">
        <div className="taste-flex-head">
          <span className="taste-flex-label">{label}</span>
          <span className="taste-flex-value">{flexibility != null ? Math.round(flexibility * 100) : '—'}</span>
        </div>
        <div className="taste-flex-track" role="img" aria-label={`Гибкость вкуса: ${label}`}>
          <span
            style={{
              width: `${flexibility != null ? Math.max(2, Math.round(flexibility * 100)) : 0}%`
            }}
          />
        </div>
        <div className="taste-flex-scale">
          <span>стабильный</span>
          <span>гибкий</span>
          <span>переменчивый</span>
        </div>
      </div>

      <dl className="taste-flex-stats">
        <div>
          <dt>разных схем</dt>
          <dd>{data.distinctSchemes ?? '—'}</dd>
        </div>
        <div>
          <dt>ручных весов</dt>
          <dd>{Math.round((data.manualOverrideShare || 0) * 100)}%</dd>
        </div>
        <div>
          <dt>сдвиг от пресета</dt>
          <dd>{Number.isFinite(data.meanPresetShift) ? `${formatScore(data.meanPresetShift)} п.п.` : '—'}</dd>
        </div>
        <div>
          <dt>энтропия строки</dt>
          <dd>{Number.isFinite(data.rowEntropy) ? data.rowEntropy.toFixed(2) : '—'}</dd>
        </div>
      </dl>

      <p className="taste-flex-note">
        {data.frozenBySettings
          ? 'Веса зафиксированы в настройках — оценки больше не сдвигают canonical.'
          : data.lastRatingShift
            ? `Последняя полная оценка сдвинула canonical на ${formatScore(data.lastRatingShift.maxShift)} п.п.${maxDelta && maxDeltaLabel ? ` (сильнее всего — ${maxDeltaLabel})` : ''}.`
            : 'Нужны хотя бы две полные оценки, чтобы оценить стабильность canonical.'}
      </p>
    </div>
  );
}

/**
 * «Карта вкуса» — агрегаты собственных оценок, без графиков и библиотек.
 *
 * Показывается только владельцу профиля (эндпоинт авторизованный) и только
 * когда набралось достаточно оценок: на трёх фильмах «топ жанров» врёт сильнее,
 * чем молчит. До порога — честный прогресс.
 *
 * DECISION: все 15 критериев и веса блоков показываем отдельными барами —
 * это то, чего нет в обычном «среднем балле». Ключи и названия берём из
 * CRITERIA_CONFIG, а не дублируем в ответе бэкенда.
 */
function TasteMap({ enabled = true }) {
  const summaryQuery = useQuery({
    queryKey: queryKeys.profileSummary,
    queryFn: fetchProfileSummary,
    enabled,
    staleTime: 5 * 60_000,
    retry: false
  });

  // По умолчанию карта компактная: сначала главное, детали — по кнопке.
  // Скрытие временное (в рамках страницы), чтобы быстро добраться до оценок.
  const [hidden, setHidden] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');

  const summary = summaryQuery.data;

  const criteriaByKey = useMemo(() => {
    const map = new Map();
    for (const entry of summary?.criteria || []) {
      map.set(entry.key, entry);
    }
    return map;
  }, [summary]);

  const blockByKey = useMemo(() => {
    const map = new Map();
    for (const entry of summary?.blocks || []) {
      map.set(entry.key, entry);
    }
    return map;
  }, [summary]);

  // Ошибку карты не показываем: профиль важнее, а карта — украшение.
  if (summaryQuery.isError) return null;

  if (hidden) {
    return (
      <div className="taste-restore" role="region" aria-label="Карта вкуса скрыта">
        <span className="taste-restore-text">Карта вкуса скрыта — оценки и вкладки ниже.</span>
        <button type="button" className="taste-btn" onClick={() => setHidden(false)}>
          Показать карту
        </button>
      </div>
    );
  }

  if (summaryQuery.isPending) {
    return (
      <section className="taste-block" aria-label="Карта вкуса">
        <div className="taste-head">
          <h2 className="taste-title">Карта вкуса</h2>
          <span className="taste-sub">считаем по вашим оценкам</span>
        </div>
        <div className="taste-skeleton">
          <span /><span /><span />
        </div>
      </section>
    );
  }

  if (!summary) return null;

  const count = summary.ratingsCount || 0;
  const threshold = summary.minRatings || 10;

  if (count < threshold) {
    const left = summary.remainingForPersonal ?? Math.max(threshold - count, 0);
    const percent = Math.min(Math.round((count / threshold) * 100), 100);
    return (
      <section className="taste-block" aria-label="Карта вкуса">
        <div className="taste-head">
          <h2 className="taste-title">Карта вкуса</h2>
          <span className="taste-sub">персональные рекомендации — с {threshold} оценок</span>
        </div>
        <p className="taste-progress-text">
          Осталось <strong>{left}</strong>{' '}
          {left === 1 ? 'оценка' : left >= 2 && left <= 4 ? 'оценки' : 'оценок'} до персональных
          рекомендаций.
        </p>
        <div
          className="taste-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={threshold}
          aria-valuenow={count}
          aria-label={`Оценено ${count} из ${threshold}`}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
      </section>
    );
  }

  const genres = summary.genres || [];
  const people = summary.people || [];
  const decades = summary.decades || [];
  const criteriaRatings = summary.criteriaRatingsCount || 0;
  const maxGenre = Math.max(...genres.map((entry) => entry.count), 1);
  const maxPerson = Math.max(...people.map((entry) => entry.count), 1);
  const maxDecade = Math.max(...decades.map((entry) => entry.count), 1);

  // «Главное»: четыре факта простым языком, чтобы карту можно было понять
  // без графиков. Детали остаются под кнопкой «Подробная карта».
  const blockWeights = new Map();
  for (const entry of summary.weightProfile?.declared || []) {
    if (Number.isFinite(entry.weight)) blockWeights.set(entry.key, entry.weight);
  }
  for (const entry of summary.blocks || []) {
    if (!blockWeights.has(entry.key) && Number.isFinite(entry.weight)) {
      blockWeights.set(entry.key, entry.weight);
    }
  }
  const topBlock = CRITERIA_CONFIG
    .map((block, index) => ({
      name: BLOCK_NAMES[index] || block.name,
      weight: blockWeights.get(block.key)
    }))
    .filter((block) => Number.isFinite(block.weight))
    .sort((a, b) => b.weight - a.weight)[0];

  const facts = [];
  if (topBlock) {
    facts.push({
      key: 'priority',
      label: 'главный приоритет',
      value: `${Math.round(topBlock.weight)}%`,
      note: `${topBlock.name} — самый весомый блок в вашей формуле оценки.`
    });
  }
  if (Number.isFinite(summary.vibeTechGap)) {
    const gap = summary.vibeTechGap;
    facts.push({
      key: 'vibe-tech',
      label: 'вайб против техники',
      value: formatDelta(gap),
      note: gap > 0.05
        ? 'Первое впечатление обычно теплее строгой оценки по критериям.'
        : gap < -0.05
          ? 'Критерии для вас важнее первого впечатления.'
          : 'Вайб и техника почти совпадают.'
    });
  }
  const flexibility = summary.weightEntropy?.flexibility;
  if (Number.isFinite(flexibility)) {
    facts.push({
      key: 'flexibility',
      label: 'гибкость вкуса',
      value: flexibilityLabel(flexibility),
      note: flexibilityNote(flexibility),
      isWord: true
    });
  }
  if (genres[0]) {
    facts.push({
      key: 'top-genre',
      label: 'чаще всего оцениваете',
      value: genres[0].genre,
      note: `${genres[0].count} из ${count} оценок — этот жанр встречается чаще других.`,
      isWord: true
    });
  }

  const handleTabKeyDown = (event) => {
    const keys = { ArrowRight: 1, ArrowLeft: -1 };
    if (!(event.key in keys) && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const currentIndex = TASTE_TABS.findIndex((item) => item.id === activeTab);
    let nextIndex = currentIndex;
    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TASTE_TABS.length - 1;
    else nextIndex = (currentIndex + keys[event.key] + TASTE_TABS.length) % TASTE_TABS.length;
    setActiveTab(TASTE_TABS[nextIndex].id);
    const buttons = event.currentTarget.parentElement.querySelectorAll('[role="tab"]');
    buttons[nextIndex]?.focus();
  };

  const metrics = [];
  if (Number.isFinite(summary.vibeTechGap)) {
    const gap = summary.vibeTechGap;
    metrics.push({
      key: 'vibe-tech',
      label: 'вайб против техники',
      value: formatDelta(gap),
      note: gap > 0.05
        ? 'вайб чаще выше оценок по критериям'
        : gap < -0.05
          ? 'критерии чаще выше первого впечатления'
          : 'вайб и техника совпадают'
    });
  }
  if (summary.extremes?.strongest) {
    const strongest = summary.extremes.strongest;
    const config = CRITERIA_CONFIG.flatMap((block) => block.criteria).find((item) => item.key === strongest.key);
    metrics.push({
      key: 'strongest',
      label: 'сильнейший критерий',
      value: formatScore(strongest.average),
      note: config?.name || strongest.key
    });
  }
  if (summary.extremes?.weakest) {
    const weakest = summary.extremes.weakest;
    const config = CRITERIA_CONFIG.flatMap((block) => block.criteria).find((item) => item.key === weakest.key);
    metrics.push({
      key: 'weakest',
      label: 'строже всего',
      value: formatScore(weakest.average),
      note: config?.name || weakest.key
    });
  }
  if (summary.consistency) {
    metrics.push({
      key: 'consistency',
      label: 'разброс оценок',
      value: `±${formatScore(summary.consistency.stdDev)}`,
      note: `от ${formatScore(summary.consistency.min)} до ${formatScore(summary.consistency.max)}`
    });
  }
  if (summary.freshness?.recentCount > 0) {
    metrics.push({
      key: 'freshness',
      label: 'оценок за 90 дней',
      value: String(summary.freshness.recentCount),
      note: Number.isFinite(summary.freshness.drift)
        ? `сдвиг вкуса ${formatDelta(summary.freshness.drift)} к прошлому`
        : 'сравнивать пока не с чем'
    });
  }
  if (summary.vibeOnlyShare > 0) {
    metrics.push({
      key: 'vibe-share',
      label: 'только вайбом',
      value: `${Math.round(summary.vibeOnlyShare * 100)}%`,
      note: 'оценок без 15 критериев'
    });
  }

  return (
    <section className="taste-block" aria-label="Карта вкуса">
      <div className="taste-head">
        <div className="taste-head-main">
          <h2 className="taste-title">Карта вкуса</h2>
          <span className="taste-sub">
            {summary.ratingsCount} {summary.ratingsCount === 1 ? 'оценка' : 'оценок'}
            {Number.isFinite(summary.averageScore) ? ` · средний балл ${summary.averageScore.toFixed(1)}` : ''}
          </span>
        </div>
        <div className="taste-head-actions">
          <button
            type="button"
            className="taste-btn taste-btn--primary"
            aria-expanded={expanded}
            aria-controls="taste-details"
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? 'Свернуть карту' : 'Подробная карта'}
          </button>
          <button
            type="button"
            className="taste-btn"
            onClick={() => setHidden(true)}
            title="Скрыть карту и перейти к оценкам"
          >
            Скрыть
          </button>
        </div>
      </div>

      <p className="taste-intro">
        Это портрет вашего вкуса по вашим оценкам: что вы цените в кино, где строже или мягче
        и насколько устойчивы ваши требования. Сначала — главное, детали — по кнопке
        «Подробная карта».
      </p>

      {facts.length > 0 && (
        <dl className="taste-facts">
          {facts.map((fact) => (
            <div key={fact.key} className="taste-fact">
              <dt>{fact.label}</dt>
              <dd>
                <span className={`taste-fact-value${fact.isWord ? ' taste-fact-value--word' : ''}`}>
                  {fact.value}
                </span>
                <span className="taste-fact-note">{fact.note}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div id="taste-details" className="taste-details" hidden={!expanded}>
        <details className="taste-guide">
          <summary>Как читать карту</summary>
          <ul>
            <li><strong>Техника и вайб</strong> — каждый фильм точкой: чем правее, тем выше техническая оценка, чем выше, тем сильнее вайб.</li>
            <li><strong>Жанровая матрица</strong> — как внутри жанра перевешивают блоки критериев относительно пресета.</li>
            <li><strong>Заявляю ↔ делаю</strong> — ваши веса из оценок против весов, с которыми реально считает рекомендации Кадрик.</li>
            <li><strong>Слепые зоны</strong> — то, что шкала принципиально не штрафует.</li>
            <li><strong>Гибкость и 15 критериев</strong> — насколько веса меняются от фильма к фильму и ваши средние по каждому критерию.</li>
          </ul>
        </details>

        <div className="taste-tabs" role="tablist" aria-label="Разделы карты вкуса">
          {TASTE_TABS.map((item) => (
            <button
              key={item.id}
              id={`taste-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === item.id}
              aria-controls={`taste-panel-${item.id}`}
              tabIndex={activeTab === item.id ? 0 : -1}
              className={`taste-tab${activeTab === item.id ? ' is-active' : ''}`}
              onClick={() => setActiveTab(item.id)}
              onKeyDown={handleTabKeyDown}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div
          role="tabpanel"
          id="taste-panel-overview"
          aria-labelledby="taste-tab-overview"
          hidden={activeTab !== 'overview'}
          className="taste-tabpanel"
        >
          <TechVibeQuadrant data={summary.techVibe} threshold={threshold} />
          <WeightEntropy data={summary.weightEntropy} />

          {metrics.length > 0 && (
            <div className="taste-metrics-section">
              <div className="taste-section-head">
                <h3 className="taste-column-title">Только в Cinephilium</h3>
                <span className="taste-section-note">то, чего не видно по среднему баллу</span>
              </div>
              <dl className="taste-metrics">
                {metrics.map((metric) => (
                  <div key={metric.key} className="taste-metric">
                    <dt>{metric.label}</dt>
                    <dd>{metric.value}</dd>
                    <span className="taste-metric-note">{metric.note}</span>
                  </div>
                ))}
              </dl>
            </div>
          )}

          <BlindSpots />
        </div>

        <div
          role="tabpanel"
          id="taste-panel-genres"
          aria-labelledby="taste-tab-genres"
          hidden={activeTab !== 'genres'}
          className="taste-tabpanel"
        >
          <GenreWeightMatrix matrix={summary.genreWeightMatrix} />

          {summary.weightProfile ? (
            <WeightComparison profile={summary.weightProfile} />
          ) : summary.weightsCount > 0 && (
            <div className="taste-weights-section">
              <div className="taste-section-head">
                <h3 className="taste-column-title">Ваши веса блоков</h3>
                <span className="taste-section-note">так устроена ваша формула оценки</span>
              </div>
              <ul className="taste-weights">
                {CRITERIA_CONFIG.map((block, index) => {
                  const data = blockByKey.get(block.key);
                  if (!Number.isFinite(data?.weight)) return null;
                  const colors = BLOCK_COLORS[block.key];
                  return (
                    <li key={block.key} className="taste-weight-row">
                      <span className="taste-weight-label">{BLOCK_NAMES[index] || block.name}</span>
                      <span className="taste-weight-track">
                        <span style={{ width: `${Math.round(data.weight)}%`, background: colors?.solid }} />
                      </span>
                      <span className="taste-weight-value">{Math.round(data.weight)}%</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="taste-columns">
            <div className="taste-column">
              <h3 className="taste-column-title">Жанры</h3>
              <ul className="taste-bars">
                {genres.map((entry) => (
                  <li key={`genre-${entry.genre}`} className="taste-bar-row">
                    <span className="taste-bar-label">{entry.genre}</span>
                    <span className="taste-bar-track">
                      <span style={{ width: `${Math.round((entry.count / maxGenre) * 100)}%` }} />
                    </span>
                    <span className="taste-bar-value">{entry.count}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="taste-column">
              <h3 className="taste-column-title">Люди</h3>
              <ul className="taste-bars">
                {people.map((entry) => (
                  <li key={`person-${entry.name}`} className="taste-bar-row">
                    <span className="taste-bar-label">
                      {entry.name}
                      <span className="taste-bar-role">{ROLE_WORDS[entry.role] || entry.role}</span>
                    </span>
                    <span className="taste-bar-track">
                      <span style={{ width: `${Math.round((entry.count / maxPerson) * 100)}%` }} />
                    </span>
                    <span className="taste-bar-value">{entry.count}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="taste-column">
              <h3 className="taste-column-title">Десятилетия</h3>
              <ul className="taste-bars">
                {decades.map((entry) => (
                  <li key={`decade-${entry.decade}`} className="taste-bar-row">
                    <span className="taste-bar-label">{entry.label}</span>
                    <span className="taste-bar-track">
                      <span style={{ width: `${Math.round((entry.count / maxDecade) * 100)}%` }} />
                    </span>
                    <span className="taste-bar-value">{entry.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {(summary.generousGenre || summary.strictGenre || summary.genrePresets?.length > 0) && (
            <p className="taste-footnote">
              {summary.generousGenre && (
                <>Щедрее всего — <strong>{summary.generousGenre.genre}</strong>{' '}
                (средняя {summary.generousGenre.averageVibe?.toFixed(1)}).</>
              )}{' '}
              {summary.strictGenre && (
                <>Строже всего — <strong>{summary.strictGenre.genre}</strong>{' '}
                (средняя {summary.strictGenre.averageVibe?.toFixed(1)}).</>
              )}{' '}
              {summary.genrePresets?.length > 0 && (
                <> Чаще всего оцениваете в пресете «{plotLabel(summary.genrePresets[0].preset)}».</>
              )}
            </p>
          )}
        </div>

        <div
          role="tabpanel"
          id="taste-panel-criteria"
          aria-labelledby="taste-tab-criteria"
          hidden={activeTab !== 'criteria'}
          className="taste-tabpanel"
        >
          <div className="taste-criteria-section">
            <div className="taste-section-head">
              <h3 className="taste-column-title">15 критериев</h3>
              {criteriaRatings > 0 && (
                <span className="taste-section-note">
                  по {criteriaRatings} {criteriaRatings === 1 ? 'полной оценке' : 'полным оценкам'}
                </span>
              )}
            </div>

            {criteriaRatings === 0 ? (
              <p className="taste-empty">
                Полных оценок пока нет. Оцените фильм по 15 критериям — и здесь появится
                профиль ваших требований: что вы прощаете, а что не готовы прощать.
              </p>
            ) : (
              <div className="taste-criteria">
                {CRITERIA_CONFIG.map((block, index) => {
                  const data = blockByKey.get(block.key);
                  const colors = BLOCK_COLORS[block.key];
                  return (
                    <div key={block.key} className="taste-crit-block">
                      <div className="taste-crit-head">
                        <span className="taste-crit-title">
                          <span className="taste-crit-dot" style={{ background: colors?.solid }} aria-hidden="true" />
                          {BLOCK_NAMES[index] || block.name}
                        </span>
                        <span className="taste-crit-block-value">
                          {Number.isFinite(data?.average) ? formatScore(data.average) : '—'}
                          {Number.isFinite(data?.weight) && (
                            <span className="taste-crit-weight">{Math.round(data.weight)}%</span>
                          )}
                        </span>
                      </div>
                      <ul className="taste-bars taste-bars-criteria">
                        {block.criteria.map((criterion) => {
                          const entry = criteriaByKey.get(criterion.key);
                          const value = Number.isFinite(entry?.average) ? entry.average : null;
                          return (
                            <li key={criterion.key} className="taste-bar-row taste-bar-row-criterion">
                              <span className="taste-bar-label" title={criterion.name}>{criterion.name}</span>
                              <span className="taste-bar-track">
                                <span
                                  style={{
                                    width: `${value != null ? Math.round(value * 10) : 0}%`,
                                    background: colors?.solid
                                  }}
                                />
                              </span>
                              <span className="taste-bar-value">{value != null ? formatScore(value) : '—'}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default TasteMap;
