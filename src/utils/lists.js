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

export function listCreatedAt(list) {
  const time = Date.parse(list?.createdAt || list?.updatedAt || '');
  return Number.isFinite(time) ? time : 0;
}

export function listItemsCount(list) {
  const value = list?.itemsCount ?? list?.items?.length ?? 0;
  const count = Number(value);
  return Number.isFinite(count) ? count : 0;
}

export function listMatchesVisibility(list, visibility) {
  if (!visibility || visibility === 'all') return true;
  if (visibility === 'public') return Boolean(list?.isPublic);
  if (visibility === 'private') return !list?.isPublic;
  return true;
}

const listTitleCollator = new Intl.Collator('ru', { sensitivity: 'base', numeric: true });

function compareListTitles(a, b) {
  return listTitleCollator.compare(String(a?.title || ''), String(b?.title || ''));
}

// Клиентские фильтры и сортировка каталога списков: сервер отдаёт до 50
// списков, поэтому поиск, видимость и порядок считаем на месте без запросов.
export function filterAndSortLists(
  lists,
  { query = '', visibility = 'all', sort = 'default' } = {}
) {
  const source = Array.isArray(lists) ? lists : [];
  const filtered = source.filter(
    list => listMatchesVisibility(list, visibility) && listMatchesQuery(list, query)
  );
  if (sort === 'default') return filtered;

  const sorted = [...filtered];
  if (sort === 'title') {
    sorted.sort(compareListTitles);
  } else if (sort === 'new') {
    sorted.sort((a, b) => listCreatedAt(b) - listCreatedAt(a) || compareListTitles(a, b));
  } else if (sort === 'films-desc') {
    sorted.sort((a, b) => listItemsCount(b) - listItemsCount(a) || compareListTitles(a, b));
  } else if (sort === 'films-asc') {
    sorted.sort((a, b) => listItemsCount(a) - listItemsCount(b) || compareListTitles(a, b));
  }
  return sorted;
}

export function listItemMatchesQuery(item, rawQuery) {
  const query = String(rawQuery || '').trim().toLowerCase();
  if (!query) return true;

  const film = item?.film || {};
  const haystack = [
    film.title,
    film.year,
    item?.note
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return haystack.includes(query);
}
