// Общие мелочи для списков фильмов: id, автор, склонение и поиск.
// Одинаковые правила нужны карточке списка, каталогу и модалке
// «Добавить в список» на странице фильма.

export function pluralFilms(count) {
  const n = Math.abs(Number(count) || 0);
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'фильм';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'фильма';
  return 'фильмов';
}

export function listId(list) {
  return String(list?._id || list?.id || '');
}

export function listAuthor(list) {
  return list?.displayCurator || list?.curator || list?.owner || null;
}

export function listMatchesQuery(list, rawQuery) {
  const query = String(rawQuery || '').trim().toLowerCase();
  if (!query) return true;

  const author = listAuthor(list);
  const haystack = [
    list?.title,
    list?.description,
    author?.nickname,
    list?.curator?.nickname,
    list?.owner?.nickname
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return haystack.includes(query);
}

export function itemFilmId(item) {
  return String(
    item?.film?._id
    || item?.film?.id
    || item?.filmId?._id
    || item?.filmId
    || ''
  );
}
