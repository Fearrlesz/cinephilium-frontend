import { useEffect, useRef } from 'react';
import { lockBodyScroll } from '../utils/scrollLock';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',');

function visibleFocusable(node) {
  return Array.from(node.querySelectorAll(FOCUSABLE)).filter(element => (
    element.getClientRects().length > 0
  ));
}

/**
 * Общий контракт модалок: Escape закрывает, Tab не выходит за пределы
 * диалога, фокус возвращается на элемент, который открыл модалку.
 * Без этого клавиатурный пользователь проваливается на страницу за оверлеем.
 */
export default function useModal(onClose, active = true) {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) return undefined;

    const node = ref.current;
    const previousFocus = document.activeElement;
    // Счётчик вместо запоминания overflow: при вложенных модалках
    // (оценка → уведомление → карточка) закрытие происходит не в порядке
    // открытия. Раньше последняя закрытая модалка возвращала `hidden`,
    // и страница навсегда теряла прокрутку. См. utils/scrollLock.js.
    const releaseScroll = lockBodyScroll();

    // autoFocus внутри модалки должен победить, поэтому не перебиваем фокус,
    // если он уже оказался внутри диалога.
    const frame = requestAnimationFrame(() => {
      if (!node) return;
      if (node.contains(document.activeElement) && document.activeElement !== document.body) return;
      const targets = visibleFocusable(node);
      if (targets.length > 0) targets[0].focus();
      else {
        node.setAttribute('tabindex', '-1');
        node.focus();
      }
    });

    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab' || !node) return;

      const targets = visibleFocusable(node);
      if (targets.length === 0) {
        event.preventDefault();
        node.focus();
        return;
      }

      const first = targets[0];
      const last = targets[targets.length - 1];
      const outside = !node.contains(document.activeElement);

      if (event.shiftKey && (outside || document.activeElement === first)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (outside || document.activeElement === last)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKeyDown);
      releaseScroll();
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, [active]);

  return ref;
}
