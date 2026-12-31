import api from './client';

/**
 * «Итоги года»: личный черновик/публикация и публичное чтение по id.
 *
 * PATCH отправляет только изменившиеся текстовые поля. Бэкенд сам нормализует
 * слово/письмо/цитату и НЕ пересчитывает снимок — это важно после публикации.
 */
export async function fetchYearReview(year) {
  const { data } = await api.get(`/year-reviews/${year}`);
  return data;
}

export async function updateYearReview(year, patch) {
  const { data } = await api.patch(`/year-reviews/${year}`, patch);
  return data;
}

export async function publishYearReview(year) {
  const { data } = await api.post(`/year-reviews/${year}/publish`);
  return data;
}

export async function fetchPublicYearReview(id) {
  const { data } = await api.get(`/year-reviews/public/id/${id}`);
  return data;
}
