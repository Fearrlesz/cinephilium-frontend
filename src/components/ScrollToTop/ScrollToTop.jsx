import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

// Позиция скролла живёт в sessionStorage, а не в памяти компонента: при
// перезагрузке вкладки историю браузера не переиграть, а sessionStorage
// переживает F5 и остаётся в пределах одной сессии.
const STORAGE_PREFIX = 'scroll:';

function storageKey(pathname) {
  return `${STORAGE_PREFIX}${pathname}`;
}

/**
 * Скроллит страницу наверх при переходах и возвращает позицию при «назад».
 *
 * DECISION: позицию пишем прямо во время прокрутки, а не «перед уходом».
 * К моменту POP-навигации React уже отрендерил новую страницу, и window.scrollY
 * может быть уже обрезан её высотой; последнее сохранённое значение всегда
 * относится к странице, на которой пользователь реально был.
 */
export default function ScrollToTop() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const pathname = location.pathname;
  const previousPathname = useRef(pathname);

  // Сохранение позиции при прокрутке. Запись через requestAnimationFrame:
  // scroll-событие летит очень часто, а sessionStorage синхронный.
  useEffect(() => {
    const key = storageKey(pathname);
    let frame = 0;

    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        try {
          sessionStorage.setItem(key, String(window.scrollY));
        } catch (error) {
          // Приватный режим или переполненное хранилище: скролл важнее памяти.
          console.error('Не удалось сохранить позицию скролла:', error);
        }
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      // Последний кадр мог не успеть: фиксируем позицию на уходе со страницы.
      try {
        sessionStorage.setItem(key, String(window.scrollY));
      } catch (error) {
        console.error('Не удалось сохранить позицию скролла:', error);
      }
    };
  }, [pathname]);

  // Сама навигация. Первый рендер — не переход: не трогаем позицию.
  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;

    if (navigationType === 'POP') {
      const saved = Number(sessionStorage.getItem(storageKey(pathname)) || 0);
      if (!(saved > 0)) return undefined;

      // Одного кадра мало: на «назад» страница сначала рисует скелетон
      // загрузки, и scrollTo обрезается его высотой. Пробуем несколько раз,
      // пока документ не дорастёт, но отменяем всё при первом же действии
      // пользователя — иначе восстановление будет драться с его прокруткой.
      let cancelled = false;

      const cancel = () => {
        cancelled = true;
      };

      // Позицию восстанавливаем только когда документ уже дорос до неё;
      // иначе scrollTo обрежется высотой скелетона и «назад» вернёт не туда.
      // Повторяем несколько раз: страница может сначала отрисоваться коротким
      // скелетоном, а данные прийти позже. Успешный scrollTo не отменяет
      // остальные попытки — иначе последующая перерисовка снова обрежет скролл.
      const timers = [0, 120, 350, 700, 1200, 2000].map(delay => window.setTimeout(() => {
        if (cancelled) return;
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        if (maxScroll + 2 < saved) return;
        window.scrollTo(0, saved);
      }, delay));

      const options = { passive: true };
      window.addEventListener('wheel', cancel, options);
      window.addEventListener('touchmove', cancel, options);
      window.addEventListener('keydown', cancel);

      return () => {
        cancelled = true;
        timers.forEach(timer => window.clearTimeout(timer));
        window.removeEventListener('wheel', cancel);
        window.removeEventListener('touchmove', cancel);
        window.removeEventListener('keydown', cancel);
      };
    }

    window.scrollTo(0, 0);
    return undefined;
  }, [pathname, navigationType]);

  return null;
}
