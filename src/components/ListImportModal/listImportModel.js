// Чистая логика импорта Letterboxd для UI: валидация файла, подписи статусов
// и причин, элементы сводки. Вынесено из компонента, чтобы это можно было
// тестировать без рендера и переиспользовать в админском импорте.

export const MAX_IMPORT_BYTES = 1024 * 1024;

const PREVIEW_STATUS_LABELS = {
  matched_local: 'Найден в каталоге',
  matched_tmdb: 'Будет создан',
  already_in_list: 'Уже в списке',
  duplicate: 'Дубль в файле',
  unmatched: 'Не найден'
};

const APPLY_STATUS_LABELS = {
  added: 'Добавлен',
  matched_local: 'Найден в каталоге',
  matched_tmdb: 'Будет создан',
  already_in_list: 'Уже был',
  duplicate: 'Дубль в файле',
  unmatched: 'Не добавлен'
};

const REASON_LABELS = {
  not_found: 'TMDB не нашёл фильм',
  missing_identifiers: 'Нет tmdbID, imdbID или названия',
  tmdb_unavailable: 'TMDB временно недоступен',
  duplicate_in_import: 'Этот фильм уже есть в файле',
  not_found_in_tmdb: 'TMDB не нашёл фильм по tmdbID',
  tmdb_error: 'Ошибка запроса к TMDB',
  film_not_found: 'Фильм удалён из каталога',
  missing_tmdb_id: 'Не удалось определить tmdbID',
  already_in_list: 'Фильм уже в списке'
};

const STATUS_TONES = {
  matched_local: 'ok',
  added: 'ok',
  matched_tmdb: 'create',
  already_in_list: 'muted',
  duplicate: 'muted',
  unmatched: 'error'
};

function fileSizeOf(file) {
  return Number(file?.size);
}

/**
 * CSV определяем и по расширению, и по MIME: браузеры на Windows иногда
 * отдают пустой type или application/vnd.ms-excel вместо text/csv.
 */
export function isCsvFile(file) {
  if (!file) return false;
  const name = String(file.name || '');
  const type = String(file.type || '').toLowerCase();
  return /\.csv$/i.test(name)
    || type === 'text/csv'
    || type === 'application/vnd.ms-excel';
}

export function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return '';
  if (value < 1024) return `${value} Б`;
  if (value < MAX_IMPORT_BYTES) {
    return `${(value / 1024).toFixed(1).replace('.', ',')} КБ`;
  }
  return `${(value / MAX_IMPORT_BYTES).toFixed(1).replace('.', ',')} МБ`;
}

/** Возвращает текст ошибки или пустую строку, если файл подходит. */
export function validateImportFile(file) {
  if (!file) return 'Выберите CSV-файл';
  if (!isCsvFile(file)) return 'Нужен файл с расширением .csv';
  if (fileSizeOf(file) === 0) return 'Файл пуст';
  if (fileSizeOf(file) > MAX_IMPORT_BYTES) {
    return `Файл больше 1 МБ (${formatBytes(file.size)}). Разделите его на части.`;
  }
  return '';
}

export function statusLabel(status, phase = 'preview') {
  const labels = phase === 'apply' ? APPLY_STATUS_LABELS : PREVIEW_STATUS_LABELS;
  return labels[status] || status || '—';
}

export function statusTone(status) {
  return STATUS_TONES[status] || 'muted';
}

export function reasonLabel(reason) {
  if (!reason) return '';
  return REASON_LABELS[reason] || reason;
}

export function previewSummaryItems(summary = {}) {
  return [
    { key: 'total', label: 'Строк в файле', value: summary.total ?? 0 },
    { key: 'matched', label: 'Найдено в каталоге', value: summary.matched ?? 0 },
    { key: 'willCreate', label: 'Будет создано', value: summary.willCreate ?? 0 },
    { key: 'alreadyInList', label: 'Уже в списке', value: summary.alreadyInList ?? 0 },
    { key: 'duplicates', label: 'Дубли', value: summary.duplicates ?? 0 },
    { key: 'unmatched', label: 'Не найдено', value: summary.unmatched ?? 0 }
  ];
}

export function applySummaryItems(summary = {}) {
  return [
    { key: 'total', label: 'Строк в файле', value: summary.total ?? 0 },
    { key: 'added', label: 'Добавлено', value: summary.added ?? 0 },
    { key: 'alreadyInList', label: 'Уже было', value: summary.alreadyInList ?? 0 },
    { key: 'duplicates', label: 'Дубли', value: summary.duplicates ?? 0 },
    { key: 'unmatched', label: 'Не добавлено', value: summary.unmatched ?? 0 }
  ];
}

/** Есть ли строки, для которых имеет смысл повторить запрос к TMDB. */
export function canRetryPreview(preview) {
  const unmatched = preview?.report?.unmatched;
  return Array.isArray(unmatched)
    && unmatched.some(item => item.reason === 'tmdb_unavailable');
}
