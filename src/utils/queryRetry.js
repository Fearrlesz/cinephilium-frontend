// Политика повторов для React Query с оглядкой на бесплатный Layero.
//
// 429 RATE_LIMIT_EXCEEDED нельзя повторять автоматически: второй запрос
// прилетит в то же окно лимита и только продлит перегрузку. Остальные 4xx
// (кроме 408) тоже бессмысленно повторять, а сетевые сбои, 408 и 5xx
// пробуем один раз.
export function shouldRetryQuery(failureCount, error) {
  if (failureCount >= 1) return false;

  if (error?.code === 'ERR_CANCELED'
    || error?.name === 'CanceledError'
    || error?.name === 'AbortError') {
    return false;
  }

  if (!error?.response) return true;

  const status = Number(error.response.status);
  if (status === 408 || status >= 500) return true;
  return false;
}

export function queryRetryDelay(attemptIndex) {
  return Math.min(800 * (2 ** attemptIndex), 5000);
}
