import React from 'react';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import TasteMap from './TasteMap';
import { queryKeys } from '../../api/queryKeys';
import { CRITERIA_CONFIG } from '../../utils/constants';

// Регресс контракта с бэкендом: карта должна показывать все 15 критериев,
// веса блоков и «только в Cinephilium»-метрики, а не только жанры.

const criteria = CRITERIA_CONFIG.flatMap((block) =>
  block.criteria.map((criterion, index) => ({
    key: criterion.key,
    block: block.key,
    count: 4,
    average: criterion.key === 'plot' ? 9 : criterion.key === 'boldness' ? 3 : 7,
    spread: 0.5,
    vsAverage: criterion.key === 'plot' ? 2.1 : criterion.key === 'boldness' ? -3.9 : 0.1,
    index
  }))
);

const summary = {
  ratingsCount: 100,
  fullRatingsCount: 74,
  criteriaRatingsCount: 4,
  averageScore: 66.67,
  averageVibe: 8.1,
  genres: [{ genre: 'драма', count: 39, share: 0.39, averageVibe: 7.4 }],
  people: [{ name: 'Кристофер Нолан', role: 'режиссёр', count: 6 }],
  decades: [{ decade: 2020, label: '2020-е', count: 26, share: 0.26 }],
  criteria,
  blocks: [
    { key: 'scenario', average: 8, weight: 25, count: 4 },
    { key: 'characters', average: 7, weight: 20, count: 4 },
    { key: 'visual', average: 7.5, weight: 25, count: 4 },
    { key: 'sound', average: 6.5, weight: 15, count: 4 },
    { key: 'style', average: 6, weight: 15, count: 4 }
  ],
  weightsCount: 4,
  weightProfile: {
    declared: [
      { key: 'scenario', weight: 30 },
      { key: 'characters', weight: 20 },
      { key: 'visual', weight: 25 },
      { key: 'sound', weight: 15 },
      { key: 'style', weight: 10 }
    ],
    canonical: [
      { key: 'scenario', weight: 27.5 },
      { key: 'characters', weight: 18.2 },
      { key: 'visual', weight: 24.1 },
      { key: 'sound', weight: 20.4 },
      { key: 'style', weight: 9.8 }
    ],
    delta: [
      { key: 'scenario', declared: 30, canonical: 27.5, delta: 2.5 },
      { key: 'characters', declared: 20, canonical: 18.2, delta: 1.8 },
      { key: 'visual', declared: 25, canonical: 24.1, delta: 0.9 },
      { key: 'sound', declared: 15, canonical: 20.4, delta: -5.4 },
      { key: 'style', declared: 10, canonical: 9.8, delta: 0.2 }
    ],
    source: 'trimmed-window',
    confidence: 0.77,
    fallback: false,
    fullRatings: 4,
    windowSize: 4,
    note: 'урезанное среднее по последним 4 полным оценкам'
  },
  vibeTechGap: 1,
  consistency: { stdDev: 11.79, min: 50, max: 75 },
  extremes: {
    strongest: { key: 'plot', block: 'scenario', average: 9, vsAverage: 2.1 },
    weakest: { key: 'boldness', block: 'style', average: 3, vsAverage: -3.9 }
  },
  freshness: { recentCount: 2, olderCount: 34, recentAverage: 75, olderAverage: 62, drift: 13, spanDays: 200 },
  genrePresets: [{ preset: 'drama', count: 12 }],
  vibeOnlyShare: 0.26,
  generousGenre: { genre: 'мультфильм', averageVibe: 9.2, count: 11 },
  strictGenre: { genre: 'история', averageVibe: 4.3, count: 3 },
  minRatings: 10,
  remainingForPersonal: 0
};

function renderTasteMap(data) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(queryKeys.profileSummary, data);
  return renderToString(
    <QueryClientProvider client={client}>
      <TasteMap />
    </QueryClientProvider>
  );
}

test('карта рисует все 15 критериев, веса блоков и уникальные метрики', () => {
  const html = renderTasteMap(summary);

  expect(html).toContain('15 критериев');
  expect(html).toContain('Сюжетная архитектура');
  expect(html).toContain('Художественный риск');
  expect(html).toContain('Заявляю ↔ делаю');
  expect(html).toContain('ваши веса против тех, с которыми считает Кадрик');
  expect(html).toContain('уверенность 77%');
  expect(html).toContain('п.п.');
  expect(html).toContain('25%');
  expect(html).toContain('Только в Cinephilium');
  expect(html).toContain('вайб против техники');
  expect(html).toContain('разброс оценок');
  expect(html).toContain('оценок за 90 дней');
  expect(html).toContain('только вайбом');
  expect(html).toContain('66.7');
  expect(html).not.toContain('Полных оценок пока нет');
});

test('без полных оценок карта честно просит оценить критерии', () => {
  const html = renderTasteMap({
    ...summary,
    criteriaRatingsCount: 0,
    weightsCount: 0,
    criteria: summary.criteria.map((entry) => ({ ...entry, average: null, count: 0 })),
    blocks: summary.blocks.map((entry) => ({ ...entry, average: null, weight: null, count: 0 })),
    weightProfile: null,
    extremes: { strongest: null, weakest: null },
    vibeTechGap: null
  });

  expect(html).toContain('Полных оценок пока нет');
  expect(html).not.toContain('ваши веса против тех, с которыми считает Кадрик');
  expect(html).not.toContain('сильнейший критерий');
});

test('рисует T/M-квадрант, жанровую матрицу, слепые зоны и гибкость вкуса', () => {
  const html = renderTasteMap({
    ...summary,
    techVibe: {
      points: [
        { filmId: 'f1', title: 'Титан', genre: 'драма', vibe: 8, tech: 70, recency: 1 },
        { filmId: 'f2', title: 'Солярис', genre: 'фантастика', vibe: 9, tech: 80, recency: 0.5 }
      ],
      count: 2,
      truncated: false,
      vibeLever: {
        perVibePoint: 3,
        exceedsTechCount: 1,
        exceedsTechShare: 0.5,
        examples: [{ filmId: 'f1', title: 'Титан', vibe: 8, tech: 70, gap: 10 }]
      }
    },
    genreWeightMatrix: {
      rows: [
        {
          genre: 'драма',
          preset: 'drama',
          count: 4,
          shrunk: false,
          weights: [
            { key: 'scenario', weight: 30 },
            { key: 'characters', weight: 20 },
            { key: 'visual', weight: 20 },
            { key: 'sound', weight: 20 },
            { key: 'style', weight: 10 }
          ],
          presetWeights: [
            { key: 'scenario', weight: 25 },
            { key: 'characters', weight: 20 },
            { key: 'visual', weight: 20 },
            { key: 'sound', weight: 15 },
            { key: 'style', weight: 20 }
          ],
          delta: [
            { key: 'scenario', delta: 5 },
            { key: 'characters', delta: 0 },
            { key: 'visual', delta: 0 },
            { key: 'sound', delta: 5 },
            { key: 'style', delta: -10 }
          ]
        },
        {
          genre: 'комедия',
          preset: 'comedy',
          count: 1,
          shrunk: true,
          weights: [{ key: 'scenario', weight: 27.5 }],
          presetWeights: [{ key: 'scenario', weight: 30 }],
          delta: [{ key: 'scenario', delta: -2.5 }]
        }
      ],
      minRatings: 3
    },
    weightEntropy: {
      count: 4,
      rowEntropy: 0.75,
      flexibility: 0.5,
      distinctSchemes: 3,
      manualOverrides: 1,
      manualOverrideShare: 0.25,
      meanPresetShift: 8.2,
      meanCanonicalShift: 4.1,
      frozenBySettings: false,
      lastRatingShift: {
        maxShift: 7.7,
        deltas: [{ key: 'scenario', before: 32, after: 24.3, delta: -7.7 }]
      }
    }
  });

  // renderToString вставляет комментарии между текстовыми узлами — склеиваем.
  const plain = html.replace(/<!-- -->/g, '');

  expect(plain).toContain('Техника и вайб');
  expect(plain).toContain('Титан');
  expect(plain).toContain('+1 к вайбу = +3.0');
  expect(plain).toContain('вайб перекрывает технику в 50% полных оценок');
  expect(plain).toContain('Жанровая матрица');
  expect(plain).toContain('сжато');
  expect(plain).toContain('+5');
  expect(plain).toContain('−10');
  expect(plain).toContain('Слепые зоны');
  expect(plain).toContain('скорость сама по себе');
  expect(plain).toContain('Гибкость вкуса');
  expect(plain).toContain('гибкий');
  expect(plain).toContain('25%');
  expect(plain).toContain('Последняя полная оценка сдвинула canonical на 7.7 п.п.');

  // Разделы сгруппированы по вкладкам: обзор → жанры и веса → критерии.
  const order = [
    'Техника и вайб</h3>',
    'Гибкость вкуса</h3>',
    'Слепые зоны</h3>',
    'Жанровая матрица</h3>',
    'Заявляю ↔ делаю</h3>',
    '15 критериев</h3>'
  ].map((marker) => plain.indexOf(marker));
  expect(order.every((position) => position >= 0)).toBe(true);
  expect(order).toEqual([...order].sort((a, b) => a - b));
});

test('по умолчанию карта компактная: главное видно сразу, детали скрыты', () => {
  const html = renderTasteMap({
    ...summary,
    techVibe: {
      points: [{ filmId: 'f1', title: 'Титан', genre: 'драма', vibe: 8, tech: 70, recency: 1 }],
      count: 1,
      truncated: false,
      vibeLever: { perVibePoint: 3 }
    },
    weightEntropy: { flexibility: 0.5 }
  });

  expect(html).toContain('Подробная карта');
  expect(html).toContain('Скрыть');
  expect(html).toContain('taste-facts');
  expect(html).toContain('главный приоритет');
  expect(html).toContain('Сценарий — самый весомый блок');
  expect(html).toContain('taste-details" hidden=""');
  expect(html).toContain('taste-tab-overview');
  expect(html).toContain('role="tabpanel"');
});

test('заглушка canonical подписана честно, а не как ваш вкус', () => {
  const html = renderTasteMap({
    ...summary,
    weightProfile: {
      ...summary.weightProfile,
      canonical: summary.weightProfile.canonical.map((entry) => ({ ...entry, weight: 20 })),
      source: 'default',
      confidence: 0,
      fallback: true
    }
  });

  expect(html).toContain('Заявляю ↔ делаю');
  expect(html).toContain('дефолтную схему');
  expect(html).toContain('Это ещё не ваш вкус');
  expect(html).not.toContain('уверенность 0%');
});
