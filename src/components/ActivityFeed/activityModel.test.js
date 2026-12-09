import { buildActivity, normalizeEvents } from './activityModel';

function event(overrides = {}) {
  return {
    _id: 'event-1',
    type: 'rating',
    user: 'Мария',
    userId: 'user-1',
    film: 'Дюна',
    filmId: 'film-1',
    score: 87,
    contentId: 'rating-1',
    metadata: {},
    time: '2 часа назад',
    createdAt: '2026-12-09T10:00:00.000Z',
    ...overrides
  };
}

test('normalizeEvents убирает вайб, если по этой же оценке есть rating', () => {
  const events = [
    event({ _id: 'r', type: 'rating', contentId: 'rating-1' }),
    event({ _id: 'v', type: 'vibe', contentId: 'rating-1', score: null }),
    event({ _id: 'v2', type: 'vibe', contentId: 'rating-2', score: null })
  ];

  const result = normalizeEvents(events);
  expect(result.map(item => item._id)).toEqual(['r', 'v2']);
});

test('normalizeEvents режет ленту до десяти слайдов', () => {
  const events = Array.from({ length: 14 }, (_, index) => event({ _id: `e${index}`, contentId: `c${index}` }));
  expect(normalizeEvents(events)).toHaveLength(10);
});

test('rating: балл и грейд без /100, ссылки на фильм и профиль', () => {
  const card = buildActivity(event({ score: 87, filmYear: 2024, filmPosterPath: '/dune.jpg' }));

  expect(card.type).toBe('rating');
  expect(card.title).toBe('Фильм оценён');
  expect(card.metric).toEqual({ kind: 'rating', value: '87', grade: expect.objectContaining({ letter: 'A' }) });
  expect(card.href).toBe('/film/film-1');
  expect(card.actor.profileHref).toBe('/user/user-1');
  expect(card.actor.initial).toBe('М');
  expect(card.year).toBe(2024);
  expect(card.posterKind).toBe('film');
});

test('vibe: шкала 1–10 из metadata, а не из score', () => {
  const card = buildActivity(event({
    type: 'vibe', score: null, metadata: { vibe: 8 }
  }));

  expect(card.metric).toEqual({ kind: 'vibe', value: '8', unit: '/10' });
  expect(card.kicker).toBe('Вайб');
});

test('review: заголовок рецензии становится заголовком карточки, спойлер — флагом', () => {
  const card = buildActivity(event({
    type: 'review', score: null, reviewTitle: 'Тихая мощь', reviewIsSpoiler: true
  }));

  expect(card.title).toBe('«Тихая мощь»');
  expect(card.flag).toBe('Спойлер');
  expect(card.metric).toBeNull();
  expect(card.cta).toBe('Читать рецензию');
});

test('comment: фрагмент показывается, пустой — нейтральная подпись', () => {
  const withText = buildActivity(event({ type: 'comment', score: null, commentExcerpt: 'Сильный финал' }));
  const empty = buildActivity(event({ type: 'comment', score: null }));

  expect(withText.title).toBe('«Сильный финал»');
  expect(empty.title).toBe('Новый комментарий');
});

test('achievement: не притворяется фильмом, ведёт в профиль', () => {
  const card = buildActivity(event({
    type: 'achievement',
    film: 'Новое достижение!',
    filmId: null,
    score: null,
    metadata: { achievements: ['Первый вайб', 'Десять оценок', 'Рецензент'] }
  }));

  expect(card.filmTitle).toBe('');
  expect(card.posterKind).toBe('seal');
  expect(card.note).toBe('Первый вайб · Десять оценок +1');
  expect(card.href).toBe('/user/user-1');
  expect(card.cta).toBe('В профиль');
});

test('служебные id не превращаются в ссылки', () => {
  const card = buildActivity(event({
    type: 'film_add', filmId: 'system', userId: 'undefined', score: null
  }));

  expect(card.href).toBeNull();
  expect(card.actor.profileHref).toBeNull();
});

test('событие без фильма получает заглушку постера, а не печать достижения', () => {
  const legacy = buildActivity(event({ film: '', filmId: null, score: 80 }));

  expect(legacy.filmTitle).toBe('');
  expect(legacy.posterKind).toBe('film');
});
