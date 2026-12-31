import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import YearReviewReport from './YearReviewReport';

const film = {
  filmId: 'f1',
  title: 'Тихий свет',
  year: 2024,
  posterPath: '/poster.jpg',
  posterColor: '#223344',
  genres: ['драма'],
  combinedScore: 91.2,
  technicalScore: 88.8,
  vibe: 9.6,
  fullRatedAt: '2026-03-01T12:00:00.000Z'
};

const snapshot = {
  eligible: true,
  year: 2026,
  numbers: {
    films: 42,
    fullRatings: 12,
    views: 45,
    watches: 40,
    impliedViews: 5,
    hours: 86.5,
    runtimeCoveragePercent: 80,
    runtimeKnownViews: 36,
    runtimeUnknownViews: 9
  },
  activity: {
    fullRatings: 12,
    usersCount: 120,
    percentile: { shown: true, topPercent: 7, rank: 8, users: 120 }
  },
  filmOfYear: film,
  podium: [film],
  topFilms: [film],
  genreOfYear: {
    genre: 'драма',
    count: 7,
    share: 0.58,
    averageCombined: 78.4,
    films: [film],
    runnersUp: [{ genre: 'триллер', count: 2, share: 0.17, averageCombined: 70 }]
  },
  people: [
    {
      key: 'd:1',
      name: 'Анна Режиссёр',
      role: 'режиссёр',
      count: 3,
      averageCombined: 82.1,
      films: [film]
    }
  ],
  era: {
    top: { decade: 2020, label: '2020-е', count: 8, share: 0.67, films: [film] },
    decades: [{ decade: 2020, label: '2020-е', count: 8, share: 0.67, films: [film] }]
  },
  categories: {
    exception: {
      key: 'exception',
      title: 'Исключение из правила',
      film,
      ruleGenre: 'драма',
      deltaFromRuleAverage: 12.8
    },
    director: {
      key: 'director',
      title: 'Режиссёр под микроскопом',
      director: { key: 'd:1', name: 'Анна Режиссёр', count: 2, averageCombined: 85.5, films: [film] },
      count: 2,
      averageCombined: 85.5,
      films: [film]
    },
    twoLanguages: {
      key: 'twoLanguages',
      title: 'На двух языках с залом',
      film,
      userScore: 91.2,
      audienceScore: 74.1,
      audienceCount: 20,
      delta: 17.1,
      direction: 'above'
    },
    axis: {
      key: 'axis',
      title: 'Ось года',
      film: { ...film, combinedScore: 80 },
      watches: 3,
      rewatches: 2
    },
    loveForgives: {
      key: 'loveForgives',
      title: 'Что прощает любовь',
      film,
      vibe: 9.6,
      technicalScore: 78,
      technicalTen: 7.8,
      gap: 1.8
    }
  },
  noHeart: {
    state: 'liked_later',
    candidate: { ...film, paradox: true },
    paradox: true,
    likedAt: '2026-12-20T10:00:00.000Z'
  }
};

function renderReport(props = {}) {
  return renderToString(
    <MemoryRouter>
      <YearReviewReport
        snapshot={snapshot}
        word="Осмысление"
        note={'Первый абзац.\n\nВторой абзац.'}
        noteQuote="Год, который всё поменял"
        {...props}
      />
    </MemoryRouter>
  ).replace(/<!-- -->/g, '');
}

test('снимок показывает цифры, персентиль, фильм года и базовые карточки', () => {
  const html = renderReport();

  expect(html).toContain('Год в цифрах');
  expect(html).toContain('2026 год');
  expect(html).toContain('42');
  expect(html).toContain('45');
  expect(html).toMatch(/≈ 86,5/);
  expect(html).toContain('80%');
  expect(html).toContain('верхних');
  expect(html).toContain('7%');
  expect(html).toContain('Тихий свет');
  expect(html).toContain('Фильм года');
  expect(html).toContain('Жанр года');
  expect(html).toContain('драма');
  expect(html).toContain('Анна Режиссёр');
  expect(html).toContain('2020-е');
});

test('глубокие категории и карточка без сердечка с датой', () => {
  const html = renderReport();

  expect(html).toContain('Исключение из правила');
  expect(html).toContain('Режиссёр под микроскопом');
  expect(html).toContain('На двух языках с залом');
  expect(html).toContain('Ось года');
  expect(html).toContain('Что прощает любовь');
  expect(html).toContain('Сердечко появилось позже');
  expect(html).toContain('Парадокс');
  expect(html).toContain('Осмысление');
  expect(html).toContain('Год, который всё поменял');
  expect(html).toContain('Первый абзац.');
});

test('скрытое на модерации письмо не показывается публично', () => {
  const html = renderReport({ noteVisible: false });

  expect(html).not.toContain('Год, который всё поменял');
  expect(html).not.toContain('Первый абзац.');
  expect(html).not.toContain('После титров');
});

test('в карточке «Люди года» один и тот же фильм не повторяется', () => {
  const second = { ...film, filmId: 'f2', title: 'Второй фильм' };
  const html = renderReport({
    snapshot: {
      ...snapshot,
      filmOfYear: null,
      podium: [],
      topFilms: [],
      genreOfYear: null,
      era: null,
      categories: {},
      noHeart: null,
      people: [
        { key: 'p1', name: 'Первый человек', role: 'режиссёр', count: 2, averageCombined: 90, films: [film, second] },
        { key: 'p2', name: 'Второй человек', role: 'актёр', count: 1, averageCombined: 80, films: [film, second] },
        { key: 'p3', name: 'Третий человек', role: 'актёр', count: 1, averageCombined: 70, films: [film] }
      ]
    }
  });
  expect((html.match(/class="yr-poster-tile"/g) || []).length).toBe(2);
  expect(html).toContain('Первый человек');
  expect(html).toContain('Второй человек');
  expect(html).toContain('Второй фильм');
  expect(html).not.toContain('Третий человек');
});

test('редкость показывается и на маленькой базе участников', () => {
  const html = renderReport({
    snapshot: {
      ...snapshot,
      activity: {
        fullRatings: 12,
        usersCount: 2,
        percentile: { shown: false, topPercent: null, rank: null, users: 2 }
      }
    }
  });
  expect(html).toContain('От 20 полных оценок за год');
  expect(html).toContain('хотя бы 3');
  expect(html).not.toContain('наберётся 100');
});

test('завершающее обращение администратора показывается в конце и не дублируется', () => {
  const closing = {
    word: 'Осмысление',
    note: 'Привет, это я, admin/.\n\nОбнял.',
    author: { id: 'a1', nickname: 'admin/' }
  };
  const html = renderReport({ closing, note: '', noteQuote: '' });
  expect(html).toContain('Обращение к зрителю');
  expect(html).toContain('Привет, это я, admin/.');
  expect(html).toContain('Обнял.');
  expect(html).toContain('admin/');

  const own = renderReport({ closing, note: closing.note, noteQuote: '' });
  expect((own.match(/Привет, это я/g) || []).length).toBe(1);
});

test('состояние «сердечко есть у всех» не рисует кандидата', () => {
  const html = renderReport({
    snapshot: {
      ...snapshot,
      noHeart: { state: 'all_liked', candidate: null, paradox: false }
    }
  });
  expect(html).toContain('Сердечко стоит у каждого оценённого фильма года');
});
