import {
  MAX_IMPORT_BYTES,
  applySummaryItems,
  canRetryPreview,
  decodeCsvBuffer,
  formatBytes,
  isCsvFile,
  previewSummaryItems,
  reasonLabel,
  statusLabel,
  statusTone,
  validateImportFile
} from './listImportModel';

function csvFile(overrides = {}) {
  return { name: 'letterboxd.csv', type: 'text/csv', size: 512, ...overrides };
}

test('CSV принимается по расширению, MIME или Excel-типу Windows', () => {
  expect(isCsvFile(csvFile())).toBe(true);
  expect(isCsvFile(csvFile({ name: 'WATCHED.CSV', type: '' }))).toBe(true);
  expect(isCsvFile(csvFile({ name: 'export', type: 'application/vnd.ms-excel' }))).toBe(true);
  expect(isCsvFile(csvFile({ name: 'list.txt', type: 'text/plain' }))).toBe(false);
  expect(isCsvFile(null)).toBe(false);
});

test('валидация файла отсекает пустой, не-CSV и слишком большой файл', () => {
  expect(validateImportFile(null)).toBe('Выберите CSV-файл');
  expect(validateImportFile(csvFile({ name: 'list.txt', type: '' }))).toMatch(/\.csv/);
  expect(validateImportFile(csvFile({ size: 0 }))).toBe('Файл пуст');
  expect(validateImportFile(csvFile({ size: MAX_IMPORT_BYTES + 1 }))).toMatch(/1 МБ/);
  expect(validateImportFile(csvFile({ size: MAX_IMPORT_BYTES }))).toBe('');
});

test('размер файла показывается в читаемых единицах', () => {
  expect(formatBytes(512)).toBe('512 Б');
  expect(formatBytes(2048)).toBe('2,0 КБ');
  expect(formatBytes(MAX_IMPORT_BYTES * 2)).toBe('2,0 МБ');
  expect(formatBytes(Number.NaN)).toBe('');
});

test('статусы и причины переводятся на русский', () => {
  expect(statusLabel('matched_local')).toBe('Найден в каталоге');
  expect(statusLabel('added', 'apply')).toBe('Добавлен');
  expect(statusLabel('already_in_list', 'apply')).toBe('Уже был');
  expect(statusLabel('unknown_status')).toBe('unknown_status');
  expect(reasonLabel('tmdb_unavailable')).toBe('TMDB временно недоступен');
  expect(reasonLabel('')).toBe('');
  expect(reasonLabel('custom_reason')).toBe('custom_reason');
});

test('CSV в UTF-8, UTF-16 и Windows-1251 декодируется в читаемую кириллицу', () => {
  // «Фильм» в UTF-8: D0 A4 D0 B8 D0 BB D1 8C D0 BC.
  const utf8 = new Uint8Array([
    0xef, 0xbb, 0xbf,
    0x46, 0x69, 0x6c, 0x6d, 0x2c,
    0xd0, 0xa4, 0xd0, 0xb8, 0xd0, 0xbb, 0xd1, 0x8c, 0xd0, 0xbc
  ]);
  expect(decodeCsvBuffer(utf8)).toBe('Film,Фильм');

  // «Фильм» в Windows-1251: D4 E8 EB FC EC.
  const cp1251 = new Uint8Array([0x46, 0x69, 0x6c, 0x6d, 0x2c, 0xd4, 0xe8, 0xeb, 0xfc, 0xec]);
  expect(decodeCsvBuffer(cp1251)).toBe('Film,Фильм');

  // «Фильм» в UTF-16LE с BOM: 24 04 38 04 3B 04 4C 04 3C 04.
  const utf16le = new Uint8Array([
    0xff, 0xfe,
    0x46, 0x00, 0x69, 0x00, 0x6c, 0x00, 0x6d, 0x00, 0x2c, 0x00,
    0x24, 0x04, 0x38, 0x04, 0x3b, 0x04, 0x4c, 0x04, 0x3c, 0x04
  ]);
  expect(decodeCsvBuffer(utf16le)).toBe('Film,Фильм');
});

test('тон статуса отделяет успех, создание и ошибку', () => {
  expect(statusTone('matched_local')).toBe('ok');
  expect(statusTone('added')).toBe('ok');
  expect(statusTone('matched_tmdb')).toBe('create');
  expect(statusTone('unmatched')).toBe('error');
  expect(statusTone('duplicate')).toBe('muted');
});

test('сводки preview и apply содержат все счётчики и нули по умолчанию', () => {
  const preview = previewSummaryItems({ total: 10, matched: 4, willCreate: 2 });
  expect(preview.map(item => item.key)).toEqual([
    'total', 'matched', 'willCreate', 'alreadyInList', 'duplicates', 'unmatched'
  ]);
  expect(preview.find(item => item.key === 'total').value).toBe(10);
  expect(preview.find(item => item.key === 'unmatched').value).toBe(0);

  const apply = applySummaryItems({ total: 3, added: 2 });
  expect(apply.map(item => item.key)).toEqual([
    'total', 'added', 'alreadyInList', 'duplicates', 'unmatched'
  ]);
  expect(apply.find(item => item.key === 'added').value).toBe(2);
});

test('повтор поиска предлагается только при сбое TMDB', () => {
  expect(canRetryPreview(null)).toBe(false);
  expect(canRetryPreview({ report: {} })).toBe(false);
  expect(canRetryPreview({
    report: { unmatched: [{ row: 1, reason: 'not_found' }] }
  })).toBe(false);
  expect(canRetryPreview({
    report: {
      unmatched: [
        { row: 1, reason: 'not_found' },
        { row: 2, reason: 'tmdb_unavailable' }
      ]
    }
  })).toBe(true);
});
