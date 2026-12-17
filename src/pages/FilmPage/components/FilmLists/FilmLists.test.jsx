import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import api from '../../../../api/client';
import FilmLists from './FilmLists';

jest.mock('../../../../api/client', () => ({
  __esModule: true,
  default: { get: jest.fn() }
}));

async function renderFilmLists(filmId = 'film-1') {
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
          <FilmLists filmId={filmId} />
        </MemoryRouter>
      </QueryClientProvider>
    );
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

test('страница фильма: списки показываются карточками с галереей постеров', async () => {
  api.get.mockResolvedValue({
    data: {
      lists: [
        {
          _id: 'list-1',
          id: 'list-1',
          title: 'Лучшие драмы',
          description: 'Подборка редакции',
          isOfficial: true,
          isPublic: true,
          itemsCount: 7,
          owner: { nickname: 'editor', avatar: '' },
          previewPosters: [
            { filmId: 'f1', title: 'Первый', posterPath: '/p1.jpg' },
            { filmId: 'f2', title: 'Второй', posterPath: '/p2.jpg' }
          ]
        }
      ]
    }
  });

  const { container, unmount } = await renderFilmLists();

  expect(api.get).toHaveBeenCalledWith('/lists', {
    params: { filmId: 'film-1', limit: 8 }
  });
  expect(container.textContent).toContain('Входит в списки');
  expect(container.textContent).toContain('Лучшие драмы');

  const slots = container.querySelectorAll('.list-card-poster');
  expect(slots).toHaveLength(4);
  expect(slots[0].querySelector('img').getAttribute('src')).toContain('/p1.jpg');
  expect(slots[1].querySelector('img').getAttribute('src')).toContain('/p2.jpg');
  expect(slots[2].classList.contains('is-empty')).toBe(true);
  expect(container.querySelector('.film-lists-all').getAttribute('href')).toBe('/lists');

  unmount();
});

test('страница фильма: пустой блок не исчезает и ведёт ко всем спискам', async () => {
  api.get.mockResolvedValue({ data: { lists: [] } });
  const { container, unmount } = await renderFilmLists();

  expect(container.textContent).toContain('Списки фильмов');
  expect(container.textContent).toContain('не входит ни в один список');
  expect(container.querySelector('.list-card')).toBeNull();

  unmount();
});
