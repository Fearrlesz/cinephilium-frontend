import { createRequestSpacer } from '../utils/requestSpacer';

// Один общий «регулятор частоты» для публичных чтений каталога и поиска:
// бесплатный Layero не любит параллельные пачки запросов и холодный старт.
// 300 мс между стартами достаточно, чтобы интерфейс оставался отзывчивым,
// но не устраивать шторм при вводе поиска или смене фильтров.
export const PUBLIC_REQUEST_INTERVAL_MS = 300;

export const publicRequestSpacer = createRequestSpacer({
  minIntervalMs: PUBLIC_REQUEST_INTERVAL_MS
});

export function schedulePublicRequest(task, options = {}) {
  return publicRequestSpacer(task, options);
}
