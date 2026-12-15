import {
  itemFilmId,
  listAuthor,
  listId,
  listMatchesQuery,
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
});
