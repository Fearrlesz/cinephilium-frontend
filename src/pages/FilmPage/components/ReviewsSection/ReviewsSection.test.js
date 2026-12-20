import React, { act } from 'react';
import { renderToString } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import ReviewsSection from './ReviewsSection';

// Регресс: у старой рецензии ratingId может быть null (оценку удалили).
// typeof null === 'object', поэтому без явной проверки на null чтение
// rating.combinedScore роняет всю страницу фильма в белый экран.
test('рецензия без оценки (ratingId = null) не роняет страницу фильма', () => {
  const reviews = [
    {
      _id: 'review-1',
      title: 'Рецензия без оценки',
      text: 'Текст рецензии',
      userId: { _id: 'user-1', nickname: 'critic' },
      ratingId: null,
      likes: []
    }
  ];

  expect(() =>
    renderToString(
      <MemoryRouter>
        <ReviewsSection
          reviews={reviews}
          currentUser={null}
          film={{ _id: 'film-1', title: 'Начало' }}
          userRating={null}
          onLikeReview={() => {}}
        />
      </MemoryRouter>
    )
  ).not.toThrow();
});

test('форма новой рецензии показывает правила и чекбокс спойлера', async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(
      <MemoryRouter>
        <ReviewsSection
          reviews={[]}
          currentUser={{ _id: 'user-1', nickname: 'critic' }}
          film={{ _id: 'film-1', title: 'Начало' }}
          userRating={{ completeness: 'full', combinedScore: 80 }}
          onAddReview={() => Promise.resolve({ ok: true })}
          onLikeReview={() => {}}
        />
      </MemoryRouter>
    );
  });

  const openButton = [...container.querySelectorAll('button')]
    .find(button => button.textContent.includes('Написать рецензию'));
  expect(openButton).toBeTruthy();

  await act(async () => {
    openButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.textContent).toContain('Правила рецензий');
  expect(container.textContent).toContain('Без мата, оскорблений, расизма и разжигания вражды');
  expect(container.textContent).toContain('Содержит спойлеры — скрыть текст под плашкой');
  expect(container.querySelector('#review-spoiler')).toBeTruthy();

  act(() => {
    root.unmount();
  });
  container.remove();
});
