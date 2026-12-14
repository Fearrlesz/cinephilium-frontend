import { catalogGenreHref, catalogYearHref } from './catalogLinks';

// Каталог читает фильтры из query-параметров. Ссылки со страницы фильма
// должны открывать уже отфильтрованную выдачу, а не пустой каталог.
describe('catalogLinks', () => {
  test('год превращается в диапазон yearFrom/yearTo', () => {
    expect(catalogYearHref(2011)).toBe('/catalog?yearFrom=2011&yearTo=2011');
    expect(catalogYearHref('2011')).toBe('/catalog?yearFrom=2011&yearTo=2011');
  });

  test('жанр кодируется и читается обратно', () => {
    const url = new URL(catalogGenreHref('фантастика'), 'http://example.com');
    expect(url.pathname).toBe('/catalog');
    expect(url.searchParams.get('genre')).toBe('фантастика');
  });

  test('пустые значения ведут в каталог без фильтра', () => {
    expect(catalogYearHref('')).toBe('/catalog');
    expect(catalogGenreHref(null)).toBe('/catalog');
  });
});
