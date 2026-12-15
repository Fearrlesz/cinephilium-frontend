// ============================================================
// API CLIENT
// ============================================================

import axios from 'axios';
import { normalizeApiUrl } from '../utils/backendUrl';

export const API_BASE_URL = normalizeApiUrl(process.env.REACT_APP_API_URL);

export const ACCESS_TOKEN_KEY = 'accessToken';
export const AUTH_LOGOUT_EVENT = 'auth:logout';
export const AUTH_CHANGED_EVENT = 'auth:changed';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  // нужно, чтобы браузер отправлял HttpOnly refresh-cookie
  withCredentials: true
});

// Отдельный клиент для обновления токена: без интерсепторов, чтобы не зациклиться.
// Таймаут как у основного клиента: на бесплатном Render инстанс просыпается
// десятки секунд, и короткий таймаут здесь означал бы «разлогинило на холодном
// старте» — ровно тот симптом, ради которого всё это чинится.
const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  withCredentials: true
});

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY) || localStorage.getItem('token');
}

export function setAccessToken(token) {
  if (!token) return;
  localStorage.setItem(ACCESS_TOKEN_KEY, token);
  // Совместимость: часть старых компонентов проверяет именно ключ 'token'.
  localStorage.setItem('token', token);
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

// Завершает сессию и на сервере (отзывает refresh-сессию), и на клиенте.
export async function logout() {
  try {
    await api.post('/auth/logout');
  } catch {
    /* сеть или уже невалидная сессия — всё равно чистим локально */
  }
  clearSession();
}

export function clearSession() {
  const hadToken = Boolean(localStorage.getItem(ACCESS_TOKEN_KEY) || localStorage.getItem('token'));
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  // старый ключ v2 больше не используется
  localStorage.removeItem('token');
  window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT));
  if (hadToken) window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

/**
 * Истёк ли access-токен. Подпись здесь не проверяется — клиенту она не нужна:
 * решение «обновить заранее или дождаться 401» не должно зависеть от секрета.
 */
export function isAccessTokenExpired(token = getAccessToken()) {
  if (!token) return true;
  try {
    const payload = JSON.parse(
      window.atob(String(token).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
    );
    return !payload.exp || payload.exp * 1000 <= Date.now() + 5000;
  } catch {
    return true;
  }
}

let refreshPromise = null;

export function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post('/auth/refresh')
      .then(response => {
        const token = response.data?.accessToken;
        if (!token) throw new Error('Сервер не вернул accessToken');
        setAccessToken(token);
        return token;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

/**
 * Молчаливое восстановление сессии на старте (F5, новая вкладка, возврат на
 * сайт). Access-токен живёт в localStorage и мог истечь, а refresh-токен — в
 * HttpOnly cookie; без этого вызова первая же страница ловит 401 и на секунду
 * показывает «вы не авторизованы», даже когда сессия ещё жива.
 *
 * Если cookie нет (аноним) — вернёт false без шума в консоли: 401 от /refresh
 * здесь ожидаем, поэтому ошибка не пробрасывается.
 */
export async function restoreSession() {
  // Без access-токена восстанавливать нечего: refresh-cookie появляется только
  // вместе с ним. Так анонимный первый заход не ждёт «холодного» бэкенда и не
  // ловит ожидаемый 401.
  if (!getAccessToken()) return false;
  if (!isAccessTokenExpired()) return true;
  try {
    await refreshAccessToken();
    return true;
  } catch {
    clearSession();
    return false;
  }
}

const AUTH_FLOW = /^\/auth\/(login|register|refresh|reset-password|logout)/;

api.interceptors.request.use(config => {
  const token = getAccessToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  response => response,
  async error => {
    const data = error.response?.data;

    // Бэкенд отдаёт { error: { code, message, details } }, а старый UI ждёт строку.
    // Нормализуем здесь, чтобы не править десятки мест в компонентах.
    if (data && typeof data === 'object' && data.error && typeof data.error === 'object') {
      // F1-fix: сохраняем машинный код до нормализации в строку. Поведение
      // существующего UI не меняется, но новый код может ловить ALREADY_FULL_RATING
      // по code, а не по тексту сообщения.
      data.errorCode = data.error.code;
      data.errorDetails = data.error.details;
      data.error = data.error.message || 'Ошибка';
    }

    const original = error.config || {};
    const status = error.response?.status;
    const url = original.url || '';
    const isAuthFlow = AUTH_FLOW.test(url);

    if (status === 401 && !original._retried && !isAuthFlow) {
      original._retried = true;
      try {
        const token = await refreshAccessToken();
        if (original.headers && typeof original.headers.set === 'function') {
          original.headers.set('Authorization', `Bearer ${token}`);
        } else {
          original.headers = { ...(original.headers || {}), Authorization: `Bearer ${token}` };
        }
        return api(original);
      } catch {
        // DECISION: раньше здесь был window.location.href = '/login'. Это и
        // делало «вылет с сайта»: истёкшая сессия или заблокированная браузером
        // сторонняя cookie уводили на страницу входа прямо со страницы фильма.
        // Теперь сессия просто чистится, а вход предлагает LoginPrompt — сайт
        // остаётся доступным.
        clearSession();
      }
    } else if (status === 401 && !isAuthFlow) {
      clearSession();
    }

    return Promise.reject(error);
  }
);

export default api;
