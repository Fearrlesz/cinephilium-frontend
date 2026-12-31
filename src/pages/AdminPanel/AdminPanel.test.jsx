import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import api from '../../api/client';
import AdminPanel from './AdminPanel';

jest.mock('../../api/client', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn()
  }
}));

jest.mock('../../context/NotificationContext', () => ({
  __esModule: true,
  useNotification: () => ({ showNotification: jest.fn() })
}));

jest.mock('../../components/ListImportModal/ListImportModal', () => () => null);

const review = {
  _id: 'review-1',
  title: 'Старый заголовок',
  text: `Блядский мат ${'x'.repeat(400)}`,
  isSpoiler: false,
  createdAt: '2026-12-01T10:00:00.000Z',
  userId: { _id: 'u1', nickname: 'critic' },
  filmId: { _id: 'f1', title: 'Фильм', year: 2020 }
};

function setNativeValue(element, value) {
  const prototype = element instanceof HTMLTextAreaElement
    ? HTMLTextAreaElement.prototype
    : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value').set;
  setter.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

function findButton(container, label) {
  return [...container.querySelectorAll('button')]
    .find(button => button.textContent.trim() === label);
}

async function flush() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 20));
  });
}

async function mountPanel() {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(
      <MemoryRouter>
        <AdminPanel />
      </MemoryRouter>
    );
    await new Promise(resolve => setTimeout(resolve, 20));
  });
  await flush();

  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    }
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.setItem('token', 'test-token');
  api.get.mockImplementation(url => {
    if (url === '/auth/me') {
      return Promise.resolve({ data: { _id: 'admin-1', nickname: 'admin', isAdmin: true } });
    }
    if (url === '/admin/pending/comments') {
      return Promise.resolve({ data: { comments: [], pagination: {} } });
    }
    if (url === '/admin/pending/reviews') {
      return Promise.resolve({ data: { reviews: [{ ...review }], pagination: {} } });
    }
    if (url === '/admin/invites') return Promise.resolve({ data: [] });
    if (url === '/admin/contact-requests') return Promise.resolve({ data: [] });
    return Promise.resolve({ data: {} });
  });
  api.patch.mockImplementation((url, body) => Promise.resolve({
    data: { ...review, ...body }
  }));
  api.put.mockResolvedValue({ data: {} });
});

test('очередь рецензий: метаданные, бейдж спойлера и кнопки модерации', async () => {
  const { container, unmount } = await mountPanel();

  expect(container.textContent).toContain('Рецензии на модерации');
  expect(container.textContent).toContain('critic');
  expect(container.textContent).toContain('Фильм');
  expect(container.textContent).toContain('2020');
  expect(container.textContent).toContain('Старый заголовок');
  expect(findButton(container, 'Одобрить')).toBeTruthy();
  expect(findButton(container, 'Редактировать')).toBeTruthy();
  expect(findButton(container, 'Пометить спойлером')).toBeTruthy();
  expect(findButton(container, 'Отклонить')).toBeTruthy();

  unmount();
});

test('редактирование: заголовок, текст и флаг спойлера уходят в PATCH', async () => {
  const { container, unmount } = await mountPanel();

  await act(async () => {
    findButton(container, 'Редактировать').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  const titleInput = container.querySelector('.admin-review-editor input[type="text"]');
  const textArea = container.querySelector('.admin-review-editor textarea');
  const spoilerCheckbox = container.querySelector('#admin-review-spoiler-review-1');
  expect(titleInput).toBeTruthy();
  expect(textArea).toBeTruthy();
  expect(spoilerCheckbox).toBeTruthy();

  const fixedText = `Чистый текст без мата ${'y'.repeat(400)}`;
  await act(async () => {
    setNativeValue(titleInput, '  Чистый заголовок  ');
    setNativeValue(textArea, fixedText);
    spoilerCheckbox.click();
  });

  await act(async () => {
    findButton(container, 'Сохранить правки').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 20));
  });

  expect(api.patch).toHaveBeenCalledWith('/admin/reviews/review-1', {
    title: 'Чистый заголовок',
    text: fixedText,
    isSpoiler: true
  });
  expect(container.textContent).toContain('Чистый заголовок');
  expect(container.textContent).toContain('Спойлер');

  unmount();
});

test('письма «Итогов года»: очередь показывает текст и отправляет одобрение', async () => {
  const baseGet = api.get.getMockImplementation();
  api.get.mockImplementation(url => {
    if (url === '/admin/pending/year-reviews') {
      return Promise.resolve({
        data: {
          reviews: [
            {
              _id: 'yr-1',
              year: 2026,
              word: 'Осмысление',
              noteQuote: 'Год, который всё поменял',
              note: 'После титров осталось эхо.',
              noteStatus: 'pending',
              noteUpdatedAt: '2026-12-20T10:00:00.000Z',
              userId: { _id: 'u1', nickname: 'viewer' }
            }
          ],
          pagination: {}
        }
      });
    }
    return baseGet(url);
  });

  const { container, unmount } = await mountPanel();
  const sections = container.querySelectorAll('section.admin-reviews-section');
  const yearSection = sections[sections.length - 1];

  expect(yearSection.textContent).toContain('Итоги 2026 года');
  expect(yearSection.textContent).toContain('Слово года: Осмысление');
  expect(yearSection.textContent).toContain('Год, который всё поменял');
  expect(yearSection.textContent).toContain('После титров осталось эхо.');

  await act(async () => {
    const approve = [...yearSection.querySelectorAll('button')]
      .find(button => button.textContent.trim() === 'Одобрить');
    approve.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 20));
  });

  expect(api.put).toHaveBeenCalledWith('/admin/year-reviews/yr-1/approve');
  expect(yearSection.textContent).toContain('Очередь пуста');

  unmount();
});

test('отклонение: причина из пресета уходит в PUT и карточка исчезает', async () => {
  const { container, unmount } = await mountPanel();

  await act(async () => {
    findButton(container, 'Отклонить').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(container.textContent).toContain('Почему отклоняем?');

  const chip = [...container.querySelectorAll('.admin-reason-chip')]
    .find(button => button.textContent.trim() === 'Мат и оскорбления');
  expect(chip).toBeTruthy();

  await act(async () => {
    chip.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  await act(async () => {
    findButton(container, 'Отклонить рецензию').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 20));
  });

  expect(api.put).toHaveBeenCalledWith('/admin/reviews/review-1/reject', {
    reason: 'Мат и оскорбления'
  });
  expect(container.textContent).toContain('Очередь пуста');

  unmount();
});
