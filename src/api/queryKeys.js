// Единый словарь ключей кэша. Все запросы обязаны брать ключи отсюда:
// инвалидация после действий пользователя опирается на префиксы
// (['film', id] инвалидирует и карточку, и «страницу фильма»), а случайный
// самописный ключ ломает эту связь.

/**
 * Приводит параметры запроса к стабильному виду: порядок ключей объекта не
 * должен создавать новый ключ кэша при каждом рендере.
 */
export function normalizeParams(params = {}) {
  const clean = {};
  Object.keys(params)
    .sort()
    .forEach(key => {
      const value = params[key];
      if (value === undefined || value === null || value === '') return;
      clean[key] = value;
    });
  return clean;
}

export const queryKeys = {
  // Сессия: один /auth/me на сессию, инвалидируется событиями авторизации.
  me: ['me'],

  // Карточка фильма и её «страница» (бандл: фильм + состояние зрителя).
  film: id => ['film', String(id)],
  filmPage: id => ['filmPage', String(id)],

  // Пагинируемые списки фильма. Ключ НЕ содержит номер страницы: страницы
  // живут внутри useInfiniteQuery, а инвалидация по ['comments', id] должна
  // сбрасывать весь список целиком.
  filmUsers: id => ['filmUsers', String(id)],
  comments: filmId => ['comments', String(filmId)],
  reviews: filmId => ['reviews', String(filmId)],

  // Каталог: параметры фильтров/сортировки + страница.
  catalog: (params = {}) => ['catalog', normalizeParams(params)],

  // Единый поиск. limit входит в ключ: палитра (8) и каталог (6) не должны
  // делить кэш и получать чужой размер выдачи.
  search: (params = {}) => ['search', normalizeParams(params)],
  // Подбор фильма в список/любимые: свой префикс, чтобы не пересекаться с
  // палитрой и каталогом, но переиспользовать кэш между открытиями пикера.
  filmPicker: (params = {}) => ['filmPicker', normalizeParams(params)],

  // Справочники и подборки.
  facets: ['facets'],
  top: (sort = 'rating') => ['top', sort || 'rating'],
  // Лента: ключ включает фильтр, иначе «Все» и «Подписки» перетирали бы кэш.
  events: filter => ['events', filter || 'all'],
  recommendations: ['recommendations'],
  // Расширенная страница: канал входит в ключ, чтобы «Близко» и «Удивить»
  // не перетирали друг друга. Префикс ['recommendations'] по-прежнему
  // инвалидирует обе ветки.
  recommendationsChannel: (channel = 'personal', limit = 30) =>
    ['recommendations', String(channel), Number(limit)],
  // Гостевая подборка: отдельный ключ, чтобы вход/выход не смешивал кэши.
  recommendationsGuest: ['recommendationsGuest'],
  // «Похожее» на странице фильма.
  filmSimilar: id => ['filmSimilar', String(id)],
  // «Дуэль вкусов»: сравнение своей оценки с оценкой выбранного зрителя.
  filmDuel: (filmId, viewerId, opponentId) => [
    'filmDuel',
    String(filmId),
    String(viewerId),
    String(opponentId)
  ],
  // «Карта вкуса» в профиле — свои агрегаты, не публичный профиль.
  profileSummary: ['profileSummary'],

  // «Итоги года»: личный черновик/публикация по году и публичная страница по id.
  yearReview: year => ['yearReview', String(year)],
  yearReviewPublic: id => ['yearReviewPublic', String(id)],

  // Люди.
  person: id => ['person', String(id)],
  critic: ['critic'],

  // Социальный граф: списки подписчиков/подписок и личные уведомления.
  follows: (id, kind) => ['follows', String(id), kind || 'followers'],
  notifications: ['notifications'],

  // Профиль: публичный и свой, по вкладкам.
  profile: id => ['profile', String(id)],
  profileTab: (id, tab, page = 1) => ['profileTab', String(id), tab, page],

  // Бесконечные списки вкладок профиля: ключ — сам эндпоинт (в нём уже есть
  // :id и ?sort=), размер страницы входит в ключ, чтобы 12 и 15 не делили кэш.
  profileList: (endpoint, pageSize = 12) => ['profileList', String(endpoint), pageSize],

  // Коллекции/подборки пользователя.
  myCollections: ['myCollections'],
  filmCollections: id => ['filmCollections', String(id)],

  // Списки фильмов: каталог, карточка списка, любимые слоты профиля.
  lists: (params = {}) => ['lists', normalizeParams(params)],
  listsFeatured: ['listsFeatured'],
  listsOfficial: (limit = 50) => ['listsOfficial', Number(limit)],
  list: id => ['list', String(id)],
  filmLists: id => ['filmLists', String(id)],
  userFavorites: id => ['favorites', String(id)]
};
