import {
  buildTextPatch,
  DEFAULT_WORD,
  displayWord,
  formatHours,
  formatShare,
  formatSigned,
  isIntegerYear,
  pluralRu,
  resolveShareUrl
} from './yearReviewUtils';

test('слово года по умолчанию — «Осмысление»', () => {
  expect(DEFAULT_WORD).toBe('Осмысление');
  expect(displayWord('')).toBe('Осмысление');
  expect(displayWord('  ')).toBe('Осмысление');
  expect(displayWord(null)).toBe('Осмысление');
  expect(displayWord('Тишина')).toBe('Тишина');
});

test('часы показываются только приблизительно, без данных — прочерк', () => {
  expect(formatHours(null)).toBe('—');
  expect(formatHours(undefined)).toBe('—');
  expect(formatHours(0)).toMatch(/^≈ 0/);
  expect(formatHours(12.5)).toMatch(/^≈ 12,5/);
});

test('PATCH отправляет только изменившиеся поля', () => {
  const saved = { word: 'Осмысление', note: 'Текст', noteQuote: 'Цитата' };
  expect(buildTextPatch(saved, { ...saved })).toEqual({});
  expect(buildTextPatch(saved, { ...saved, note: 'Новый текст' })).toEqual({
    note: 'Новый текст'
  });
  expect(buildTextPatch(saved, { word: '', note: 'Текст', noteQuote: 'Цитата' })).toEqual({
    word: ''
  });
});

test('ссылка шаринга достраивается до текущего origin', () => {
  expect(resolveShareUrl({ url: 'https://example.test/year-review/1' }))
    .toBe('https://example.test/year-review/1');
  expect(resolveShareUrl({ url: '/year-review/1' })).toMatch(/\/year-review\/1$/);
  expect(resolveShareUrl(null)).toBe('');
});

test('склонения, проценты и знак разницы', () => {
  expect(pluralRu(1, 'оценка', 'оценки', 'оценок')).toBe('оценка');
  expect(pluralRu(2, 'оценка', 'оценки', 'оценок')).toBe('оценки');
  expect(pluralRu(5, 'оценка', 'оценки', 'оценок')).toBe('оценок');
  expect(pluralRu(11, 'оценка', 'оценки', 'оценок')).toBe('оценок');
  expect(formatShare(0.393)).toBe('39%');
  expect(formatSigned(4.5)).toBe('+4.5');
  expect(formatSigned(-2)).toBe('−2');
  expect(formatSigned(0)).toBe('0');
});

test('год проверяется как целое число в разумных границах', () => {
  expect(isIntegerYear(2026)).toBe(true);
  expect(isIntegerYear('2026')).toBe(true);
  expect(isIntegerYear(2026.5)).toBe(false);
  expect(isIntegerYear('abc')).toBe(false);
  expect(isIntegerYear(1800)).toBe(false);
});
