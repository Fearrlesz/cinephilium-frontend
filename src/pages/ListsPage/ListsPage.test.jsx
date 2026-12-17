import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import api from '../../api/client';
import ListsPage from './ListsPage';

jest.mock('../../api/client', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn()
  }
}));

jest.mock('../../hooks/useCurrentUser', () => ({
  __esModule: true,
  default: () => ({
    user: { _id: 'user-1', nickname: 'tester' },
    isLoading: false
  })
}));

jest.mock('../../context/NotificationContext', () => ({
  __esModule: true,
  useNotification: () => ({ showNotification: jest.fn() })
}));

jest.mock('../../components/Seo/Seo', () => () => null);

const ownList = {
  _id: 'list-1',
  id: 'list-1',
  title: 'Моя подборка',
  description: '',
  isPublic: true,
  itemsCount: 1,
  canEdit: true,
  owner: { nickname: 'tester', avatar: '' },
  previewPosters: [{ filmId: 'film-0', title: 'Старый фильм', posterPath: '/old.jpg' }]
};

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
});

test('каталог: «+ Фильм» на своём списке сразу открывает быстрое добавление', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  api.get.mockImplementation(url => {
    if (url === '/lists') {
      return Promise.resolve({ data: { lists: [ownList], pagination: {} } });
    }
    if (url === '/lists/list-1') {
      return Promise.resolve({ data: { list: { ...ownList, items: [] } } });
    }
    if (url === '/search') {
      return Promise.resolve({
        data: { films: [{ _id: 'film-2', title: 'Новый фильм', year: 2001 }] }
      });
    }
    return Promise.resolve({ data: {} });
  });
  api.post.mockResolvedValue({ data: { item: { _id: 'item-2', position: 2 } } });

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  });

  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/lists']}>
          <Routes>
            <Route path="/lists" element={<ListsPage />} />
            <Route path="/list/:id" element={<div>Страница списка</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );
  });

  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

  expect(container.textContent).toContain('Моя подборка');
  const addButton = container.querySelector('.list-card-add');
  expect(addButton).not.toBeNull();

  await act(async () => {
    addButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  // Модалка поверх каталога, без ухода со страницы.
  expect(container.textContent).toContain('Добавить фильмы в «Моя подборка»');
  expect(container.textContent).toContain('Моя подборка');
  expect(container.querySelector('.add-films-modal')).not.toBeNull();

  const input = container.querySelector('.film-picker input[type="search"]');
  expect(input).not.toBeNull();

  // Ввод запроса → дебаунс → выбор фильма → POST /lists/:id/items.
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    ).set;
    setter.call(input, 'Новый');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  let option = null;
  for (let attempt = 0; attempt < 25 && !option; attempt += 1) {
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });
    option = container.querySelector('.film-picker-option');
  }
  expect(option).not.toBeNull();
  expect(option.textContent).toContain('Новый фильм');

  await act(async () => {
    option.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 0));
  });

  expect(api.post).toHaveBeenCalledWith('/lists/list-1/items', { filmId: 'film-2' });
  expect(container.textContent).toContain('Добавлено сейчас');

  act(() => {
    root.unmount();
  });
  container.remove();
});
