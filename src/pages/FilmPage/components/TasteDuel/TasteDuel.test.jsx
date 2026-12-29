import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import api from '../../../../api/client';
import TasteDuel from './TasteDuel';

jest.mock('../../../../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn() }
}));

const comparison = {
  basis: 'full',
  agreement: 72,
  compared: 16,
  exact: 0,
  vibe: { a: 9, b: 5, diff: 4, winner: 'a' },
  technical: { a: 81, b: 60, diff: 21, winner: 'a' },
  combined: { a: 84, b: 64, diff: 20, winner: 'a' },
  leader: { side: 'a', diff: 20, basis: 'combined' },
  blocks: [
    { key: 'scenario', label: 'Сюжет', a: 8.7, b: 6, diff: 2.7, winner: 'a' },
    { key: 'characters', label: 'Персонажи', a: 8, b: 6, diff: 2, winner: 'a' },
    { key: 'visual', label: 'Визуал', a: 8, b: 5, diff: 3, winner: 'a' },
    { key: 'sound', label: 'Звук', a: 8, b: 6, diff: 2, winner: 'a' },
    { key: 'style', label: 'Стиль', a: 8, b: 6, diff: 2, winner: 'a' }
  ],
  criteria: [
    { block: 'scenario', key: 'plot', a: 10, b: 6, diff: 4, winner: 'a' },
    { block: 'scenario', key: 'ideas', a: 8, b: 6, diff: 2, winner: 'a' },
    { block: 'visual', key: 'tone', a: 8, b: 2, diff: 6, winner: 'a' }
  ]
};

const readyFullPayload = {
  film: { _id: 'film-1', title: 'Возможная любовь' },
  a: {
    user: { _id: 'u1', nickname: 'Зритель А' },
    rating: { completeness: 'full', vibe: 9, technicalScore: 81, combinedScore: 84 }
  },
  b: {
    user: { _id: 'u2', nickname: 'Зритель Б' },
    rating: { completeness: 'full', vibe: 5, technicalScore: 60, combinedScore: 64 }
  },
  ready: true,
  missing: [],
  comparison,
  cardUrl: 'https://api.test/api/og/duel/film-1/u1/u2.png'
};

const film = { _id: 'film-1', title: 'Возможная любовь' };
const currentUser = { _id: 'u1', nickname: 'Зритель А' };
const userRating = { completeness: 'full', vibe: 9, technicalScore: 81, combinedScore: 84 };
const filmUsers = [
  { user: { _id: 'u2', nickname: 'Зритель Б' }, rating: { completeness: 'full', finalScore: 64, vibe: 5 } },
  { user: { _id: 'u1', nickname: 'Зритель А' }, rating: { completeness: 'full', finalScore: 84, vibe: 9 } },
  { user: { _id: 'u3', nickname: 'Зритель В' }, rating: { completeness: 'vibe', finalScore: 0, vibe: 7 } }
];

async function renderTasteDuel(props = {}) {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  });

  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <TasteDuel
            film={film}
            currentUser={currentUser}
            userRating={userRating}
            filmUsers={filmUsers}
            onRate={jest.fn()}
            {...props}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );
  });
  // Два тика: первый резолвит запрос сравнения, второй — перерисовку ответа.
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    }
  };
}

beforeEach(() => {
  api.get.mockReset();
});

test('дуэль вкусов: рисует инфографику двух полных оценок', async () => {
  api.get.mockResolvedValue({ data: readyFullPayload });

  const { container, unmount } = await renderTasteDuel();

  expect(api.get).toHaveBeenCalledWith('/films/film-1/compare/u2');
  const text = container.textContent;
  expect(text).toContain('Дуэль вкусов');
  expect(text).toContain('Зритель Б');
  expect(text).toContain('72%');
  expect(text).toContain('Выше на 20');
  expect(text).toContain('лидер — вы');
  expect(text).toContain('84');
  expect(text).toContain('64');
  expect(text).toContain('/ 100');
  expect(text).toContain('Сюжет');
  expect(text).toContain('8.7');
  expect(text).toContain('метрик совпало: 0 из 16');
  expect(container.querySelectorAll('.duel-block')).toHaveLength(5);
  expect(container.querySelectorAll('.duel-axis')).toHaveLength(3);

  // Полный разбор критериев раскрывается по кнопке.
  const toggle = container.querySelector('.duel-criteria__toggle');
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  await act(async () => {
    toggle.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(container.textContent).toContain('Сюжетная архитектура');
  expect(container.textContent).toContain('Тональная целостность');

  unmount();
});

test('дуэль вкусов: модалка шаринга показывает OG-карточку и кнопку скачивания', async () => {
  api.get.mockResolvedValue({ data: readyFullPayload });

  const { container, unmount } = await renderTasteDuel();

  const openButton = container.querySelector('.duel-share-open');
  expect(openButton).not.toBeNull();
  await act(async () => {
    openButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  const dialog = container.querySelector('.taste-duel-share__modal');
  expect(dialog).not.toBeNull();
  const image = dialog.querySelector('img');
  expect(image.getAttribute('src')).toBe(readyFullPayload.cardUrl);
  expect(dialog.textContent).toContain('Скачать PNG');
  expect(dialog.textContent).toContain('Скопировать ссылку');

  unmount();
});

test('дуэль вкусов: выбор соперника и сравнение по вайбу', async () => {
  api.get.mockImplementation(url => {
    if (url.endsWith('/u2')) return Promise.resolve({ data: readyFullPayload });
    if (url.endsWith('/u3')) {
      return Promise.resolve({
        data: {
          film,
          a: { user: currentUser, rating: userRating },
          b: { user: { _id: 'u3', nickname: 'Зритель В' }, rating: { completeness: 'vibe', vibe: 7 } },
          ready: true,
          missing: [],
          comparison: {
            basis: 'vibe',
            agreement: 78,
            compared: 1,
            exact: 0,
            vibe: { a: 9, b: 7, diff: 2, winner: 'a' },
            technical: null,
            combined: null,
            blocks: null,
            criteria: null,
            leader: { side: 'a', diff: 2, basis: 'vibe' }
          },
          cardUrl: 'https://api.test/api/og/duel/film-1/u1/u3.png'
        }
      });
    }
    return Promise.reject(new Error(`unexpected ${url}`));
  });

  const { container, unmount } = await renderTasteDuel();

  // Полная оценка идёт первой в списке соперников — сравнение стартует с неё.
  expect(api.get).toHaveBeenCalledWith('/films/film-1/compare/u2');

  const chips = container.querySelectorAll('.duel-opponent');
  expect(chips).toHaveLength(2);
  expect(chips[1].textContent).toContain('Зритель В');

  await act(async () => {
    chips[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

  expect(api.get).toHaveBeenCalledWith('/films/film-1/compare/u3');
  expect(container.textContent).toContain('78%');
  expect(container.textContent).toContain('Вайб по шкале 1–10');
  expect(container.textContent).toContain('Полный разбор 15 критериев откроется');
  expect(container.querySelectorAll('.duel-block')).toHaveLength(0);

  unmount();
});

test('дуэль вкусов: гостю и зрителю без оценки показывается призыв', async () => {
  const onRate = jest.fn();
  const guest = await renderTasteDuel({ currentUser: null, userRating: null, onRate });
  expect(guest.container.textContent).toContain('Войти и оценить');
  expect(api.get).not.toHaveBeenCalled();
  guest.unmount();

  const noRating = await renderTasteDuel({ userRating: null, onRate });
  expect(noRating.container.textContent).toContain('Оцените фильм');
  expect(api.get).not.toHaveBeenCalled();
  const button = noRating.container.querySelector('.duel-btn--primary');
  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(onRate).toHaveBeenCalled();
  noRating.unmount();
});

test('дуэль вкусов: ошибка профиля показывается текстом бэкенда', async () => {
  api.get.mockRejectedValue({
    response: { data: { error: 'Профиль скрыт', errorCode: 'PROFILE_HIDDEN' } }
  });

  const { container, unmount } = await renderTasteDuel();

  expect(container.textContent).toContain('Сравнение недоступно');
  expect(container.textContent).toContain('Профиль скрыт');

  unmount();
});
