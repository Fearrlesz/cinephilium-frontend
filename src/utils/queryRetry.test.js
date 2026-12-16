import { queryRetryDelay, shouldRetryQuery } from './queryRetry';

describe('shouldRetryQuery', () => {
  test('не повторяет 4xx, включая 429', () => {
    for (const status of [400, 401, 403, 404, 429]) {
      expect(shouldRetryQuery(0, { response: { status } })).toBe(false);
    }
  });

  test('408 считается временной ошибкой и повторяется один раз', () => {
    expect(shouldRetryQuery(0, { response: { status: 408 } })).toBe(true);
    expect(shouldRetryQuery(1, { response: { status: 408 } })).toBe(false);
  });

  test('повторяет 5xx и сетевые сбои один раз', () => {
    expect(shouldRetryQuery(0, { response: { status: 500 } })).toBe(true);
    expect(shouldRetryQuery(0, { response: { status: 503 } })).toBe(true);
    expect(shouldRetryQuery(0, new Error('Network Error'))).toBe(true);
    expect(shouldRetryQuery(1, { response: { status: 500 } })).toBe(false);
  });

  test('не повторяет отменённые запросы', () => {
    expect(shouldRetryQuery(0, { code: 'ERR_CANCELED' })).toBe(false);
    expect(shouldRetryQuery(0, { name: 'CanceledError' })).toBe(false);
    expect(shouldRetryQuery(0, { name: 'AbortError' })).toBe(false);
  });
});

describe('queryRetryDelay', () => {
  test('растёт с попытками и упирается в потолок', () => {
    expect(queryRetryDelay(0)).toBe(800);
    expect(queryRetryDelay(1)).toBe(1600);
    expect(queryRetryDelay(10)).toBe(5000);
  });
});
