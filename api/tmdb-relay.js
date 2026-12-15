// Серверный релей к TMDB API для бэкенда на Layero.
//
// Layero находится в РФ и не может достучаться до api.themoviedb.org (DNS
// отдаёт 127.0.0.1). Vercel-функция живёт за пределами этой блокировки:
// принимает путь вида ?p=/search/movie?query=... и проксирует GET в TMDB,
// сохраняя заголовок Authorization и query-параметры (включая api_key).
// Ключ TMDB здесь не хранится: его передаёт бэкенд.

const TMDB_BASE = 'https://api.themoviedb.org/3';
const UPSTREAM_TIMEOUT_MS = 8000;

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: { code: 'METHOD_NOT_ALLOWED', message: 'Только GET' } });
    return;
  }

  const raw = new URL(req.url, 'https://relay.local').searchParams.get('p');
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\') || raw.includes('..')) {
    sendJson(res, 400, { error: { code: 'BAD_PATH', message: 'Некорректный путь TMDB' } });
    return;
  }

  let target;
  try {
    target = new URL(TMDB_BASE + raw);
  } catch {
    sendJson(res, 400, { error: { code: 'BAD_PATH', message: 'Некорректный путь TMDB' } });
    return;
  }

  if (target.origin !== 'https://api.themoviedb.org') {
    sendJson(res, 400, { error: { code: 'BAD_PATH', message: 'Некорректный путь TMDB' } });
    return;
  }

  const headers = { accept: 'application/json' };
  if (typeof req.headers.authorization === 'string' && req.headers.authorization) {
    headers.Authorization = req.headers.authorization;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const upstream = await fetch(target, { headers, signal: controller.signal });
    const body = Buffer.from(await upstream.arrayBuffer());

    res.statusCode = upstream.status;
    res.setHeader(
      'Content-Type',
      upstream.headers.get('content-type') || 'application/json; charset=utf-8'
    );
    res.setHeader('Cache-Control', 'no-store');
    const retryAfter = upstream.headers.get('retry-after');
    if (retryAfter) res.setHeader('Retry-After', retryAfter);
    res.end(body);
  } catch (error) {
    const aborted = controller.signal.aborted || error?.name === 'AbortError';
    sendJson(res, aborted ? 504 : 502, {
      error: {
        code: aborted ? 'TMDB_RELAY_TIMEOUT' : 'TMDB_RELAY_UNAVAILABLE',
        message: 'Не удалось обратиться к TMDB через релей'
      }
    });
  } finally {
    clearTimeout(timeout);
  }
};
