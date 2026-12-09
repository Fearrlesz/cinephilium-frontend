// Тесты SEO-утилит: JSON-LD, канонические URL, обрезка описаний.
// Запуск: CI=true npm test -- --watchAll=false
//
// Логика, которую легко сломать незаметно: AggregateRating нельзя выводить при
// нуле оценок (иначе Google ругается на пустой рейтинг), а описание должно
// оставаться в пределах 160 символов, не разрезая слово.

import {
  BRAND,
  absoluteUrl,
  buildMovieJsonLd,
  buildReviewJsonLd,
  filmOgImage,
  pageTitle,
  truncateDescription
} from './seo';

const film = {
  _id: '507f1f77bcf86cd799439011',
  title: 'Тёмный рыцарь',
  year: 2008,
  description: 'Бэтмен поднимает ставки в войне с преступностью в Готэме.',
  genres: ['боевик', 'драма'],
  runtime: 152,
  poster: 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
  stats: { averageCombined: 86.4, fullCount: 214 }
};

describe('buildMovieJsonLd', () => {
  it('собирает Movie с рейтингом при наличии оценок', () => {
    const jsonLd = buildMovieJsonLd(film, {
      cast: [{ name: 'Кристиан Бэйл' }, { name: 'Хит Леджер' }],
      director: 'Кристофер Нолан'
    });

    expect(jsonLd['@type']).toBe('Movie');
    expect(jsonLd.name).toBe('Тёмный рыцарь');
    expect(jsonLd.datePublished).toBe('2008');
    expect(jsonLd.duration).toBe('PT152M');
    expect(jsonLd.aggregateRating).toEqual({
      '@type': 'AggregateRating',
      ratingValue: '8.6',
      ratingCount: 214,
      bestRating: 10,
      worstRating: 1
    });
    expect(jsonLd.director).toEqual([{ '@type': 'Person', name: 'Кристофер Нолан' }]);
    expect(jsonLd.actor).toHaveLength(2);
  });

  it('не выводит AggregateRating без оценок', () => {
    const jsonLd = buildMovieJsonLd({
      ...film,
      stats: { averageCombined: 0, fullCount: 0 }
    });

    expect(jsonLd.aggregateRating).toBeUndefined();
  });

  it('не выводит AggregateRating, если fullCount отсутствует', () => {
    const jsonLd = buildMovieJsonLd({ ...film, stats: {} });
    expect(jsonLd.aggregateRating).toBeUndefined();
  });

  it('оставляет не больше пяти актёров', () => {
    const cast = Array.from({ length: 9 }, (_, index) => ({ name: `Актёр ${index}` }));
    const jsonLd = buildMovieJsonLd(film, { cast, director: null });

    expect(jsonLd.actor).toHaveLength(5);
  });
});

describe('buildReviewJsonLd', () => {
  it('вкладывает фильм как itemReviewed и оценку автора', () => {
    const jsonLd = buildReviewJsonLd(
      {
        title: 'Сильный фильм',
        text: 'Подробный разбор.',
        createdAt: '2024-03-01T10:00:00.000Z',
        rating: { combinedScore: 87.1 },
        user: { nickname: 'Кинокритик' }
      },
      film
    );

    expect(jsonLd['@type']).toBe('Review');
    expect(jsonLd.itemReviewed.name).toBe('Тёмный рыцарь');
    expect(jsonLd.author.name).toBe('Кинокритик');
    expect(jsonLd.reviewRating.ratingValue).toBe('8.7');
  });
});

describe('URL и тексты', () => {
  it('строит абсолютный URL от корня сайта', () => {
    expect(absoluteUrl('/film/1')).toMatch(/^https?:\/\/.+\/film\/1$/);
    expect(absoluteUrl('film/1')).toMatch(/^https?:\/\/.+\/film\/1$/);
  });

  it('добавляет версию к OG-картинке фильма', () => {
    const image = filmOgImage(film);
    expect(image).toContain('/api/og/film/507f1f77bcf86cd799439011.png');
    expect(image).toContain('?v=86-214');
  });

  it('не дублирует бренд в заголовке', () => {
    expect(pageTitle('Каталог')).toBe(`Каталог — ${BRAND}`);
    expect(pageTitle(`Каталог — ${BRAND}`)).toBe(`Каталог — ${BRAND}`);
  });

  it('обрезает описание до 160 символов по границе слова', () => {
    const long = `${'Слово '.repeat(60)}конец`;
    const short = truncateDescription(long, 160);

    expect(short.length).toBeLessThanOrEqual(161);
    expect(short.endsWith('…')).toBe(true);
    expect(short).not.toContain('Словоконец');
  });

  it('короткое описание не трогает', () => {
    expect(truncateDescription('Коротко', 160)).toBe('Коротко');
  });
});
