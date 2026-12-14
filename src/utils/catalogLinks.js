// Ссылки в каталог с уже применённым фильтром.
//
// Каталог читает фильтры из query-параметров (см. CatalogPage):
//   ?genre=…&yearFrom=…&yearTo=…
// На странице фильма год и жанр должны вести не в «пустой» каталог, а сразу
// в выдачу по этому значению — поэтому собираем URL здесь, а не дублируем
// формат параметров в двух компонентах.

export function catalogYearHref(year) {
  const value = String(year ?? '').trim();
  if (!value) return '/catalog';
  const params = new URLSearchParams({ yearFrom: value, yearTo: value });
  return `/catalog?${params.toString()}`;
}

export function catalogGenreHref(genre) {
  const value = String(genre ?? '').trim();
  if (!value) return '/catalog';
  return `/catalog?${new URLSearchParams({ genre: value }).toString()}`;
}
