import {
  filterAndSortLists,
  itemFilmId,
  listAuthor,
  listId,
  listItemMatchesQuery,
  listMatchesQuery,
  listMatchesVisibility,
  pluralFilms
} from './lists';

// Общие правила списков: одинаковое склонение и поиск нужны каталогу,
// карточке и модалке «Добавить в список».
describe('lists utils', () => {
  test('pluralFilms склоняет по русским правилам', () => {
    expect(pluralFilms(1)).toBe('фильм');
    expect(pluralFilms(2)).toBe('фильма');
    expect(pluralFilms(4)).toBe('фильма');
    expect(pluralFilms(5)).toBe('фильмов');
    expect(pluralFilms(11)).toBe('фильмов');
    expect(pluralFilms(12)).toBe('фильмов');
    expect(pluralFilms(21)).toBe('фильм');
    expect(pluralFilms(22)).toBe('фильма');
    expect(pluralFilms(101)).toBe('фильм');
    expect(pluralFilms(0)).toBe('фильмов');
  });

  test('listId понимает _id и id', () => {
    expect(listId({ _id: 'abc' })).toBe('abc');
    expect(listId({ id: 42 })).toBe('42');
    expect(listId(null)).toBe('');
  });

  test('listAuthor предпочитает куратора владельцу', () => {
    const owner = { nickname: 'owner' };
    const curator = { nickname: 'curator' };
    const display = { nickname: 'display' };
    expect(listAuthor({ displayCurator: display, curator, owner })).toBe(display);
    expect(listAuthor({ curator, owner })).toBe(curator);
    expect(listAuthor({ owner })).toBe(owner);
    expect(listAuthor({})).toBeNull();
  });

  test('listMatchesQuery ищет по названию, описанию и автору', () => {
    const list = {
      title: 'Советское кино',
      description: 'Лучшие фильмы эпохи',
      owner: { nickname: 'Кинолюб' }
    };
    expect(listMatchesQuery(list, 'совет')).toBe(true);
    expect(listMatchesQuery(list, 'эпох')).toBe(true);
    expect(listMatchesQuery(list, 'кинолюб')).toBe(true);
    expect(listMatchesQuery(list, '')).toBe(true);
    expect(listMatchesQuery(list, 'триллер')).toBe(false);
  });

  test('itemFilmId достаёт id из записи списка', () => {
    expect(itemFilmId({ film: { _id: 'a' } })).toBe('a');
    expect(itemFilmId({ filmId: { _id: 'b' } })).toBe('b');
    expect(itemFilmId({ filmId: 'c' })).toBe('c');
    expect(itemFilmId({})).toBe('');
  });

  test('listMatchesVisibility отделяет публичные списки от приватных', () => {
    expect(listMatchesVisibility({ isPublic: true }, 'all')).toBe(true);
    expect(listMatchesVisibility({ isPublic: false }, 'private')).toBe(true);
    expect(listMatchesVisibility({ isPublic: false }, 'public')).toBe(false);
    expect(listMatchesVisibility({ isPublic: true }, 'public')).toBe(true);
  });

  test('filterAndSortLists фильтрует по строке и видимости', () => {
    const lists = [
      { title: 'Нуар', isPublic: true, itemsCount: 4 },
      { title: 'Моё кино', isPublic: false, itemsCount: 2 },
      { title: 'Нуар и триллер', isPublic: true, itemsCount: 7 }
    ];
    expect(filterAndSortLists(lists, { visibility: 'private' }).map(l => l.title))
      .toEqual(['Моё кино']);
    expect(filterAndSortLists(lists, { query: 'нуар' }).map(l => l.title))
      .toEqual(['Нуар', 'Нуар и триллер']);
  });

  test('filterAndSortLists сортирует по названию, числу фильмов и дате', () => {
    const lists = [
      { title: 'Бета', itemsCount: 2, createdAt: '2026-01-02T00:00:00Z' },
      { title: 'Альфа', itemsCount: 5, createdAt: '2026-01-01T00:00:00Z' },
      { title: 'Гамма', itemsCount: 1, createdAt: '2026-01-03T00:00:00Z' }
    ];
    expect(filterAndSortLists(lists, { sort: 'title' }).map(l => l.title))
      .toEqual(['Альфа', 'Бета', 'Гамма']);
    expect(filterAndSortLists(lists, { sort: 'films-desc' }).map(l => l.title))
      .toEqual(['Альфа', 'Бета', 'Гамма']);
    expect(filterAndSortLists(lists, { sort: 'films-asc' }).map(l => l.title))
      .toEqual(['Гамма', 'Бета', 'Альфа']);
    expect(filterAndSortLists(lists, { sort: 'new' }).map(l => l.title))
      .toEqual(['Гамма', 'Бета', 'Альфа']);
    expect(filterAndSortLists(lists).map(l => l.title))
      .toEqual(['Бета', 'Альфа', 'Гамма']);
  });

  test('listItemMatchesQuery ищет по названию, году и заметке', () => {
    const item = { film: { title: 'Сталкер', year: 1979 }, note: 'Медленное кино' };
    expect(listItemMatchesQuery(item, 'сталк')).toBe(true);
    expect(listItemMatchesQuery(item, '1979')).toBe(true);
    expect(listItemMatchesQuery(item, 'медлен')).toBe(true);
    expect(listItemMatchesQuery(item, '')).toBe(true);
    expect(listItemMatchesQuery(item, 'комедия')).toBe(false);
  });
});
