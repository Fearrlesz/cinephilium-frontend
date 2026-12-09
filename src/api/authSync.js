import {
  AUTH_CHANGED_EVENT,
  AUTH_LOGOUT_EVENT,
  getAccessToken
} from './client';
import { queryKeys } from './queryKeys';

// Синхронизация кэша с сессией. Ставится один раз (index.js), до первого
// рендера, чтобы ранний restoreSession() уже видел подписку.
//
// ПОЧЕМУ НЕ «просто invalidateQueries(['me'])»:
// AUTH_CHANGED_EVENT летит и на refresh токена (каждые ~15 минут) — это та же
// сессия того же пользователя. Если на каждый такой сигнал сбрасывать весь
// кэш, приложение будет перезапрашивать все экраны по таймеру. Поэтому:
//   - изменился только токен, subject (userId из JWT) тот же -> ничего не делаем;
//   - субъект другой/неизвестен или это logout -> clear() всего кэша.
// clear() — не «инвалидация», а полный сброс: в бандле страницы фильма лежит
// персональное состояние зрителя (liked/inWatchlist/userRating), и после смены
// пользователя оно не должно достаться следующему. Это же требование
// «не шарить персональные данные между пользователями».
let installed = false;

function tokenSubject(token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(window.atob(payload));
    return json.userId || json.id || json.sub || null;
  } catch {
    return null;
  }
}

export function installAuthSync(queryClient) {
  if (installed) return;
  installed = true;

  const resetAll = () => {
    // removeQueries, а не setQueryData(null): null — это «свежие данные»,
    // и useQuery со staleTime: Infinity не пошёл бы за новым пользователем.
    queryClient.clear();
    queryClient.removeQueries({ queryKey: queryKeys.me });
  };

  const handleChanged = () => {
    const token = getAccessToken();
    if (!token) {
      resetAll();
      return;
    }
    const cached = queryClient.getQueryData(queryKeys.me);
    const subject = tokenSubject(token);
    const cachedId = cached?._id || cached?.id;
    if (cachedId && subject && String(cachedId) === String(subject)) {
      // Тот же пользователь, обновился только access-токен.
      return;
    }
    resetAll();
  };

  window.addEventListener(AUTH_CHANGED_EVENT, handleChanged);
  window.addEventListener(AUTH_LOGOUT_EVENT, resetAll);
}
