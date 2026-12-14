import { lockBodyScroll, resetBodyScrollLock } from './scrollLock';

// Регрессия на «зависшую» прокрутку: модалки закрываются не в порядке
// открытия, и раньше последняя закрытая возвращала body.style.overflow=hidden.
describe('scrollLock', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.body.style.overflow = '';
    resetBodyScrollLock();
  });

  test('вложенные блокировки снимаются в любом порядке', () => {
    const releaseFirst = lockBodyScroll();
    const releaseSecond = lockBodyScroll();
    expect(document.body.style.overflow).toBe('hidden');

    releaseFirst();
    expect(document.body.style.overflow).toBe('hidden');

    releaseSecond();
    expect(document.body.style.overflow).toBe('');
  });

  test('повторный release не ломает счётчик', () => {
    const release = lockBodyScroll();
    release();
    release();

    const nextRelease = lockBodyScroll();
    expect(document.body.style.overflow).toBe('hidden');
    nextRelease();
    expect(document.body.style.overflow).toBe('');
  });

  test('reset не разблокирует страницу при открытом оверлее', () => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    document.body.appendChild(overlay);

    const release = lockBodyScroll();
    resetBodyScrollLock();
    expect(document.body.style.overflow).toBe('hidden');

    release();
    expect(document.body.style.overflow).toBe('');
  });

  test('reset снимает залипшую блокировку без оверлея', () => {
    lockBodyScroll();

    resetBodyScrollLock();
    expect(document.body.style.overflow).toBe('');
  });
});
