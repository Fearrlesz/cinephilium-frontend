// ============================================================
// SCROLL LOCK — единый счётчик блокировки прокрутки body
// ============================================================
// Раньше каждая модалка запоминала `body.style.overflow` и возвращала его
// при размонтировании. При вложенных модалках (оценка → уведомление →
// карточка оценки) порядок закрытия не совпадал с порядком открытия, и
// последняя закрытая модалка возвращала `hidden` — страница «замерзала»:
// не скроллилась ни мышью, ни пальцем и не оживала при переходе в каталог.
//
// Счётчик гарантирует: исходный overflow возвращается ровно тогда, когда
// закрылась последняя модалка, независимо от порядка.

let activeLocks = 0;
let previousOverflow = '';

/**
 * Заблокировать прокрутку body. Возвращает idempotent-функцию разблокировки.
 */
export function lockBodyScroll() {
  if (typeof document === 'undefined') return () => {};

  if (activeLocks === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  activeLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);
    if (activeLocks === 0 && typeof document !== 'undefined') {
      document.body.style.overflow = previousOverflow;
    }
  };
}

const OVERLAY_SELECTOR = '.modal-overlay, .follow-modal-overlay, .sp-overlay';

/**
 * Аварийный сброс на смене маршрута. Если на странице всё ещё есть открытая
 * модалка (например, глобальное уведомление), не трогаем блокировку: её
 * снимет штатный cleanup. Иначе возвращаем прокрутку, даже если счётчик
 * разошёлся из-за нестандартного закрытия оверлея.
 */
export function resetBodyScrollLock() {
  if (typeof document === 'undefined') return;
  if (document.querySelector(OVERLAY_SELECTOR)) return;
  activeLocks = 0;
  previousOverflow = '';
  document.body.style.overflow = '';
}
