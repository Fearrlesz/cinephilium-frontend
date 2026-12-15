import {
  MAX_IMPORT_BYTES,
  applySummaryItems,
  canRetryPreview,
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
