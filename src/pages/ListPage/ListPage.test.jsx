import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import api from '../../api/client';
import ListPage from './ListPage';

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

// Регрессия: раньше useMemo для items/existingFilmIds вызывался после ранних
// return'ов. При переходе «загрузка → данные» число хуков менялось, React
// падал с "Rendered more hooks than during the previous render", и страница
// только что созданного списка не открывалась.
test('страница списка открывается после загрузки данных', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  let resolveListRequest;
  api.get.mockImplementation(() => new Promise(resolve => {
    resolveListRequest = resolve;
  }));

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } }
  });

  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/list/list-1']}>
          <Routes>
            <Route path="/list/:id" element={<ListPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );
  });

  expect(container.textContent).toContain('Загружаем список');

  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  expect(typeof resolveListRequest).toBe('function');

  await act(async () => {
    resolveListRequest({
      data: {
        list: {
          _id: 'list-1',
          id: 'list-1',
          title: 'Новый список',
          description: '',
          isPublic: true,
          canEdit: false,
          items: []
        }
      }
    });
    await new Promise(resolve => setTimeout(resolve, 50));
  });

  expect(container.textContent).toContain('Новый список');
  expect(container.textContent).not.toContain('Не удалось загрузить список');

  act(() => {
    root.unmount();
  });
  container.remove();
});
