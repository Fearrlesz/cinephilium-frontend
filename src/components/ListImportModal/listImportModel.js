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

// Windows-1251, байты 0x80–0xBF. Байты 0xC0–0xFF — подряд идущие А…я (U+0410…U+044F).
const CP1251_HIGH = (
  '\u0402\u0403\u201A\u0453\u201E\u2026\u2020\u2021' +
  '\u20AC\u2030\u0160\u2039\u0152\u040A\u040B\u040F' +
  '\u0452\u2018\u2019\u201C\u201D\u2022\u2013\u2014' +
  '\u0098\u2122\u0161\u203A\u0153\u045A\u045B\u045F' +
  '\u00A0\u040E\u045E\u0408\u00A4\u0490\u00A6\u00A7' +
  '\u0401\u00A9\u0404\u00AB\u00AC\u00AD\u00AE\u0407' +
  '\u00B0\u00B1\u0406\u0456\u0491\u00B5\u00B6\u00B7' +
  '\u0451\u2116\u0454\u00BB\u0458\u0405\u0455\u00BF'
);

function decodeCp1251(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i];
    if (byte < 0x80) out += String.fromCharCode(byte);
    else if (byte < 0xc0) out += CP1251_HIGH[byte - 0x80];
    else out += String.fromCharCode(0x0410 + (byte - 0xc0));
  }
  return out;
}

function decodeUtf16(bytes, start, littleEndian) {
  let out = '';
  for (let i = start; i + 1 < bytes.length; i += 2) {
    const code = littleEndian
      ? bytes[i] | (bytes[i + 1] << 8)
      : (bytes[i] << 8) | bytes[i + 1];
    out += String.fromCharCode(code);
  }
  return out;
}

/** Строгий UTF-8: null, если байты не являются корректным UTF-8. */
function decodeUtf8Strict(bytes, start) {
  let out = '';
  for (let i = start; i < bytes.length; i += 1) {
    const first = bytes[i];
    if (first < 0x80) {
      out += String.fromCharCode(first);
      continue;
    }
    let extra;
    let codePoint;
    if (first >= 0xc2 && first <= 0xdf) {
      extra = 1;
      codePoint = first & 0x1f;
    } else if (first >= 0xe0 && first <= 0xef) {
      extra = 2;
      codePoint = first & 0x0f;
    } else if (first >= 0xf0 && first <= 0xf4) {
      extra = 3;
      codePoint = first & 0x07;
    } else {
      return null;
    }
    if (i + extra >= bytes.length) return null;
    for (let offset = 1; offset <= extra; offset += 1) {
      const next = bytes[i + offset];
      if ((next & 0xc0) !== 0x80) return null;
      codePoint = (codePoint << 6) | (next & 0x3f);
    }
    if (extra === 2 && codePoint < 0x800) return null;
    if (extra === 3 && (codePoint < 0x10000 || codePoint > 0x10ffff)) return null;
    if (codePoint >= 0xd800 && codePoint <= 0xdfff) return null;
    out += String.fromCodePoint(codePoint);
    i += extra;
  }
  return out;
}

/**
 * Декодирует байты CSV в строку.
 *
 * Excel на Windows сохраняет CSV в cp1251 (ANSI), а «Юникод-текст» — в UTF-16.
 * file.text() всегда читает как UTF-8, поэтому русские названия и заметки
 * превращаются в кракозябры. Определяем кодировку по BOM и валидности UTF-8,
 * а если UTF-8 невалиден — это однобайтовая кириллица Windows-1251.
 */
export function decodeCsvBuffer(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return decodeUtf8Strict(bytes, 3) ?? decodeCp1251(bytes.subarray(3));
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return decodeUtf16(bytes, 2, true);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return decodeUtf16(bytes, 2, false);
  }
  const utf8 = decodeUtf8Strict(bytes, 0);
  return utf8 !== null ? utf8 : decodeCp1251(bytes);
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
