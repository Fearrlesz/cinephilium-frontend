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
  expect(html).toContain('Ваши веса блоков');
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
    extremes: { strongest: null, weakest: null },
    vibeTechGap: null
  });

  expect(html).toContain('Полных оценок пока нет');
  expect(html).not.toContain('Ваши веса блоков');
  expect(html).not.toContain('сильнейший критерий');
});
