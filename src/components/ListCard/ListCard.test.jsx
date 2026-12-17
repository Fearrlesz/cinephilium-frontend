import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import ListCard from './ListCard';

const baseList = {
  _id: 'list-1',
  id: 'list-1',
  title: 'Кинопрошлое',
  description: 'Подборка старых фильмов',
  isPublic: true,
  itemsCount: 5,
  owner: { nickname: 'tester', avatar: '' },
  canEdit: false
};

function renderCard(list, props = {}) {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  act(() => {
    root.render(
      <MemoryRouter>
        <ListCard list={list} {...props} />
      </MemoryRouter>
    );
  });

  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    }
  };
}

test('галерея карточки: первые 4 постера списка по порядку, пятый отбрасывается', () => {
  const previewPosters = [1, 2, 3, 4, 5].map(index => ({
    filmId: `film-${index}`,
    title: `Фильм ${index}`,
    posterPath: `/poster-${index}.jpg`
  }));
  const { container, unmount } = renderCard({ ...baseList, previewPosters });

  const slots = Array.from(container.querySelectorAll('.list-card-poster'));
  expect(slots).toHaveLength(4);
  expect(slots.map(slot => slot.getAttribute('data-slot'))).toEqual(['0', '1', '2', '3']);

  slots.forEach((slot, index) => {
    const img = slot.querySelector('img');
    expect(img).not.toBeNull();
    expect(img.getAttribute('src')).toContain(`/poster-${index + 1}.jpg`);
  });
  expect(container.textContent).not.toContain('Фильм 5');
  expect(container.querySelector('.list-card-gallery-count').textContent).toContain('5 фильмов');

  unmount();
});

test('галерея карточки: при нехватке фильмов и без previewPosters остаются четыре слота', () => {
  const withTwo = renderCard({
    ...baseList,
    itemsCount: 2,
    previewPosters: [
      { filmId: 'a', title: 'Первый', posterPath: '' },
      { filmId: 'b', title: 'Второй', posterPath: '/poster-b.jpg' }
    ]
  });

  const slotsWithTwo = withTwo.container.querySelectorAll('.list-card-poster');
  expect(slotsWithTwo).toHaveLength(4);
  expect(slotsWithTwo[0].textContent).toContain('Первый');
  expect(slotsWithTwo[1].querySelector('img')).not.toBeNull();
  expect(slotsWithTwo[2].classList.contains('is-empty')).toBe(true);
  expect(slotsWithTwo[3].classList.contains('is-empty')).toBe(true);
  expect(withTwo.container.querySelector('.list-card-gallery-count').textContent).toContain('2 фильма');
  withTwo.unmount();

  const legacy = renderCard({ ...baseList, itemsCount: 0 });
  const slots = legacy.container.querySelectorAll('.list-card-poster');
  expect(slots).toHaveLength(4);
  expect(Array.from(slots).every(slot => slot.classList.contains('is-empty'))).toBe(true);
  expect(legacy.container.querySelector('.list-card-gallery-count').textContent).toContain('0 фильмов');
  legacy.unmount();
});

test('кнопка быстрого добавления показывается только с onAdd и передаёт список', () => {
  const onAdd = jest.fn();
  const readOnly = renderCard(baseList);
  expect(readOnly.container.querySelector('.list-card-add')).toBeNull();
  expect(readOnly.container.textContent).not.toContain('Приватный');
  readOnly.unmount();

  const owned = renderCard({ ...baseList, isPublic: false, canEdit: true }, { onAdd });
  const button = owned.container.querySelector('.list-card-add');
  expect(button).not.toBeNull();
  expect(owned.container.textContent).toContain('Приватный');
  expect(owned.container.textContent).toContain('Мой список');

  act(() => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(onAdd).toHaveBeenCalledTimes(1);
  expect(onAdd.mock.calls[0][0].id).toBe('list-1');
  owned.unmount();
});
