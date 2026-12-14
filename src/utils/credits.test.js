import {
  normalizeCredit,
  normalizeCredits,
  normalizeStudio,
  normalizeStudios,
  splitCredits,
  groupCrewByDepartment
} from './credits';

// Обратная совместимость: старые фильмы приходят со строками, новые — с
// объектами титров. Оба варианта обязаны давать один и тот же рендер.
describe('normalizeCredit', () => {
  test('строка превращается в объект без id', () => {
    expect(normalizeCredit('  Лана Вачовски  ')).toEqual({
      id: null,
      name: 'Лана Вачовски',
      profilePath: '',
      character: '',
      job: '',
      department: '',
      order: null,
      creditType: null
    });
  });

  test('объект: id берётся из personId, иначе из tmdbPersonId', () => {
    expect(normalizeCredit({ personId: '507f1f77bcf86cd799439011', tmdbPersonId: 2, name: 'Лана' }).id)
      .toBe('507f1f77bcf86cd799439011');
    expect(normalizeCredit({ personId: null, tmdbPersonId: 2, name: 'Лана' }).id).toBe('2');
  });

  test('пустые значения не создают кредит', () => {
    expect(normalizeCredit(null)).toBeNull();
    expect(normalizeCredit(undefined)).toBeNull();
    expect(normalizeCredit('   ')).toBeNull();
    expect(normalizeCredit({ name: '' })).toBeNull();
  });

  test('normalizeCredits отбрасывает мусор', () => {
    expect(normalizeCredits(['Кеану', null, { name: 'Лана' }])).toHaveLength(2);
    expect(normalizeCredits(null)).toEqual([]);
  });
});

describe('splitCredits', () => {
  test('старые строки без creditType попадают в cast', () => {
    const { cast, crew } = splitCredits(['Кеану Ривз', 'Лана Вачовски']);
    expect(cast.map(person => person.name)).toEqual(['Кеану Ривз', 'Лана Вачовски']);
    expect(crew).toEqual([]);
  });

  test('crew определяется по job, cast сортируется по order', () => {
    const { cast, crew } = splitCredits([
      { name: 'Актёр 2', character: 'B', order: 2, creditType: 'cast' },
      { name: 'Актёр 1', character: 'A', order: 1, creditType: 'cast' },
      { name: 'Режиссёр', job: 'Director', department: 'Directing', creditType: 'crew' }
    ]);

    expect(cast.map(person => person.name)).toEqual(['Актёр 1', 'Актёр 2']);
    expect(crew.map(person => person.name)).toEqual(['Режиссёр']);
  });
});

describe('groupCrewByDepartment', () => {
  test('сохраняет порядок отделов и не теряет пустой отдел', () => {
    const { crew } = splitCredits([
      { name: 'Композитор', job: 'Original Music Composer', department: 'Sound' },
      { name: 'Режиссёр', job: 'Director', department: 'Directing' },
      { name: 'Без отдела', job: 'Crew' }
    ]);

    const groups = groupCrewByDepartment(crew);

    expect(groups.map(group => group.label)).toEqual(['Звук', 'Режиссура', 'Группа']);
  });
});

describe('normalizeStudio', () => {
  test('id студии берётся из studioId или tmdbId', () => {
    expect(normalizeStudio({ studioId: null, tmdbId: 174, name: 'Warner Bros.' }).id).toBe('174');
    expect(normalizeStudio('Warner Bros.')).toEqual({
      id: null,
      name: 'Warner Bros.',
      logoPath: '',
      country: ''
    });
  });

  test('normalizeStudios убирает повторы по id или имени', () => {
    const studios = normalizeStudios([
      { tmdbId: 174, name: 'Warner Bros.' },
      { tmdbId: 174, name: 'Warner Bros.' },
      'Warner Bros.',
      { name: 'Legendary Pictures' }
    ]);

    expect(studios.map(studio => studio.name)).toEqual([
      'Warner Bros.',
      'Legendary Pictures'
    ]);
  });
});
