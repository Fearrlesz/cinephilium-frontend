import { createRequestSpacer } from './requestSpacer';

describe('createRequestSpacer', () => {
  test('пропускает старты не чаще minIntervalMs', async () => {
    let now = 1000;
    const waits = [];
    const schedule = createRequestSpacer({
      minIntervalMs: 300,
      now: () => now,
      sleep: async ms => {
        waits.push(ms);
        now += ms;
      }
    });
    const starts = [];

    await schedule(async () => { starts.push(now); });
    now += 50;
    await schedule(async () => { starts.push(now); });
    await schedule(async () => { starts.push(now); });

    expect(starts).toEqual([1000, 1300, 1600]);
    expect(waits).toEqual([250, 300]);
  });

  test('отменённый сигнал не запускает задачу', async () => {
    const schedule = createRequestSpacer({ minIntervalMs: 300 });
    const controller = new AbortController();
    controller.abort();
    const task = jest.fn();

    await expect(schedule(task, { signal: controller.signal }))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(task).not.toHaveBeenCalled();
  });

  test('отмена во время ожидания снимает задачу с очереди', async () => {
    let now = 0;
    let pendingSleep;
    const schedule = createRequestSpacer({
      minIntervalMs: 300,
      now: () => now,
      sleep: (ms, signal) => {
        now += ms;
        return new Promise((resolve, reject) => {
          pendingSleep = { resolve, reject };
          signal.addEventListener('abort', () => {
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          });
        });
      }
    });

    await schedule(async () => {});
    const controller = new AbortController();
    const task = jest.fn();
    const pending = schedule(task, { signal: controller.signal });
    controller.abort();
    pendingSleep.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(task).not.toHaveBeenCalled();
  });

  test('reset сбрасывает расписание', async () => {
    let now = 0;
    const schedule = createRequestSpacer({
      minIntervalMs: 300,
      now: () => now,
      sleep: async ms => { now += ms; }
    });
    const starts = [];
    await schedule(async () => { starts.push(now); });
    schedule.reset();
    await schedule(async () => { starts.push(now); });
    expect(starts).toEqual([0, 0]);
  });
});
