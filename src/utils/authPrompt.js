// Одноразовое предложение входа.
//
// Правило продукта: сайт смотрят без аккаунта. Окно входа показывается один
// раз (при первом заходе) и по требованию — когда человек жмёт действие,
// которому нужен аккаунт. Оно никогда не уводит со страницы и не блокирует
// каталог, фильмы, рецензии и поиск.

export const LOGIN_PROMPT_EVENT = 'auth:login-prompt';
export const LOGIN_PROMPT_SEEN_KEY = 'cinephilium:login-prompt-seen';

export function openLoginPrompt(reason = 'default') {
  window.dispatchEvent(new CustomEvent(LOGIN_PROMPT_EVENT, { detail: { reason } }));
}

export function hasSeenLoginPrompt() {
  try {
    return localStorage.getItem(LOGIN_PROMPT_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markLoginPromptSeen() {
  try {
    localStorage.setItem(LOGIN_PROMPT_SEEN_KEY, '1');
  } catch {
    /* приватный режим с запретом localStorage — окно просто покажется снова */
  }
}

export function subscribeLoginPrompt(handler) {
  const listener = event => handler(event.detail?.reason || 'default');
  window.addEventListener(LOGIN_PROMPT_EVENT, listener);
  return () => window.removeEventListener(LOGIN_PROMPT_EVENT, listener);
}
