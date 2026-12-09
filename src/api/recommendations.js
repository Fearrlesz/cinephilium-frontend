import api from './client';

/**
 * Личные рекомендации. Все ответы — только по текущему пользователю:
 * бэкенд считает их из его оценок, watchlist, лайков и реакций «не моё».
 */

export function fetchRecommendations({ limit = 8, channel = 'personal' } = {}) {
  return api
    .get('/recommendations', { params: { limit, channel } })
    .then((response) => response.data);
}

export function fetchRecommendationDetail(filmId) {
  return api.get(`/recommendations/explain/${filmId}`).then((response) => response.data);
}

export function sendRecommendationFeedback(filmId, action) {
  return api
    .post('/recommendations/feedback', { filmId, action })
    .then((response) => response.data);
}

export function undoRecommendationFeedback(filmId) {
  return api.delete(`/recommendations/feedback/${filmId}`).then((response) => response.data);
}

export function fetchRecommendationFeedback() {
  return api.get('/recommendations/feedback').then((response) => response.data);
}

/**
 * Гостевая подборка. Публичный эндпоинт: ни токена, ни пользовательских полей
 * в ответе нет — только фильмы, score и причина «почему показали».
 */
export function fetchGuestRecommendations({ limit = 12 } = {}) {
  return api
    .get('/recommendations/guest', { params: { limit } })
    .then((response) => response.data);
}

/**
 * «Карта вкуса»: агрегаты собственных оценок (жанры, люди, десятилетия).
 * Только для авторизованного — гость получит 401.
 */
export function fetchProfileSummary() {
  return api.get('/recommendations/profile-summary').then((response) => response.data);
}

/**
 * «Похожее» на фильм. Токен не обязателен: с ним бэкенд вычитает уже
 * оценённые и просмотренные фильмы.
 */
export function fetchSimilarFilms(filmId, { limit = 12 } = {}) {
  return api
    .get(`/films/${filmId}/similar`, { params: { limit } })
    .then((response) => response.data);
}
