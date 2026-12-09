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
