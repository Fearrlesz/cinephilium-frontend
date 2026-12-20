import React from 'react';
import { renderToString } from 'react-dom/server';
import { ReviewRejectionReason } from './ProfileTabs';

// Причина отклонения показывается только при наличии текста и только
// у отклонённой рецензии (условие status === 'rejected' снаружи).
test('ReviewRejectionReason выводит причину отклонения', () => {
  const html = renderToString(
    <ReviewRejectionReason reason="Мат и оскорбления в тексте" />
  );
  expect(html).toContain('profile-review-reason');
  expect(html).toContain('Причина отклонения:');
  expect(html).toContain('Мат и оскорбления в тексте');
});

test('ReviewRejectionReason ничего не рисует без причины', () => {
  expect(renderToString(<ReviewRejectionReason reason="" />)).toBe('');
  expect(renderToString(<ReviewRejectionReason reason={null} />)).toBe('');
});
