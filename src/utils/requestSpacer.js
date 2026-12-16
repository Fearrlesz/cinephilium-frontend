// Ограничитель частоты обращений к публичному API.
//
// Бесплатный инстанс Layero спит при простое и имеет 0.25 vCPU / 256 МБ.
// Каталог, подсказки и поиск фильмов не должны уходить пачкой: пропускаем
// старты запросов не чаще одного раза в minIntervalMs. Ожидание отменяется
// вместе с AbortSignal запроса, чтобы смена фильтров не копила очередь.

export function createAbortError() {
  if (typeof DOMException === 'function') {
    return new DOMException('Запрос отменён', 'AbortError');
  }
  const error = new Error('Запрос отменён');
  error.name = 'AbortError';
  return error;
}

function waitWithSignal(ms, signal) {
  if (ms <= 0) {
    if (signal?.aborted) return Promise.reject(createAbortError());
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(createAbortError());
    }

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function createRequestSpacer({
  minIntervalMs = 300,
  now = () => Date.now(),
  sleep = waitWithSignal
} = {}) {
  let nextSlotAt = 0;

  async function schedule(task, { signal } = {}) {
    if (signal?.aborted) throw createAbortError();

    const current = now();
    const slotAt = Math.max(current, nextSlotAt);
    nextSlotAt = slotAt + minIntervalMs;

    const waitMs = slotAt - current;
    if (waitMs > 0) await sleep(waitMs, signal);
    if (signal?.aborted) throw createAbortError();

    return task(signal);
  }

  schedule.reset = () => {
    nextSlotAt = 0;
  };

  return schedule;
}
