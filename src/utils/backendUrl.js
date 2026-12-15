// Прод-бэкенд переехал с Render на Layero. В окружении Vercel могли остаться
// старые переменные с адресом Render — подменяем их, чтобы деплой не ходил
// на недоступный из РФ домен.
export const LAYERO_BACKEND_ORIGIN = 'https://cinephilium-backend.layero.app';
export const LAYERO_API_URL = `${LAYERO_BACKEND_ORIGIN}/api`;

const LEGACY_RENDER_BACKEND_RE = /^https?:\/\/cinephilium-backend\.onrender\.com(\/api)?\/?$/i;

export function normalizeApiUrl(value) {
  const raw = String(value || '').trim().replace(/\/+$/, '');
  if (!raw || LEGACY_RENDER_BACKEND_RE.test(raw)) return LAYERO_API_URL;
  if (raw.toLowerCase() === LAYERO_BACKEND_ORIGIN.toLowerCase()) return LAYERO_API_URL;
  return raw;
}

export function normalizeBackendOrigin(value) {
  const raw = String(value || '').trim().replace(/\/+$/, '');
  if (!raw || LEGACY_RENDER_BACKEND_RE.test(raw)) return LAYERO_BACKEND_ORIGIN;
  return raw.replace(/\/api\/?$/, '');
}
