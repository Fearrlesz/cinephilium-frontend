// Чистые помощники «Итогов года»: форматирование и сборка PATCH.
// Вынесены отдельно, чтобы их можно было проверить без DOM.

export const DEFAULT_WORD = 'Осмысление';
export const WORD_MAX = 40;
export const NOTE_MAX = 4000;
export const QUOTE_MAX = 180;

export function displayWord(value) {
  const clean = String(value ?? '').trim();
  return clean || DEFAULT_WORD;
}

export function pluralRu(count, one, few, many) {
  const value = Math.abs(Number(count) || 0);
  const mod10 = value % 10;
  const mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

function finiteOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function formatCount(value) {
  const number = finiteOrNull(value);
  if (number === null) return '—';
  return number.toLocaleString('ru-RU');
}

export function formatScore(value) {
  const number = finiteOrNull(value);
  if (number === null) return '—';
  return Number.isInteger(number) ? String(number) : number.toFixed(1);
}

export function formatShare(share) {
  const number = finiteOrNull(share);
  if (number === null) return '—';
  return `${Math.round(number * 100)}%`;
}

export function formatHours(hours) {
  const number = finiteOrNull(hours);
  if (number === null) return '—';
  const formatted = number.toLocaleString('ru-RU', { maximumFractionDigits: 1 });
  return `≈ ${formatted} ч`;
}

export function formatSigned(value) {
  const number = finiteOrNull(value);
  if (number === null) return '—';
  if (number === 0) return '0';
  return `${number > 0 ? '+' : '−'}${formatScore(Math.abs(number))}`;
}

export function formatReviewDate(value, { withTime = false } = {}) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const options = withTime
    ? { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'long', year: 'numeric' };
  return date.toLocaleString('ru-RU', options);
}

export function resolveShareUrl(share) {
  if (!share?.url) return '';
  if (/^https?:\/\//i.test(share.url)) return share.url;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${share.url.startsWith('/') ? '' : '/'}${share.url}`;
  }
  return share.url;
}

export function resolveOgImage(share) {
  if (!share?.ogImageUrl) return '';
  if (/^https?:\/\//i.test(share.ogImageUrl)) return share.ogImageUrl;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${share.ogImageUrl.startsWith('/') ? '' : '/'}${share.ogImageUrl}`;
  }
  return share.ogImageUrl;
}

/**
 * Собирает PATCH только из реально изменённых полей. Пустой word отправляем
 * как есть: бэкенд превратит его в «Осмысление», и форма получит это значение.
 */
export function buildTextPatch(saved, draft) {
  const patch = {};
  if (!saved || !draft) return patch;
  for (const field of ['word', 'note', 'noteQuote']) {
    const before = String(saved[field] ?? '');
    const after = String(draft[field] ?? '');
    if (before !== after) patch[field] = after;
  }
  return patch;
}

export function isIntegerYear(value) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1900 && number <= 2200;
}

export function currentYear() {
  return new Date().getFullYear();
}
