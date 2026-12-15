import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import { getErrorMessage } from '../../utils/apiError';

const CONSENT_VERSION = '1.0';
const POLL_INTERVAL_MS = 2500;
const FIRST_POLL_DELAY_MS = 1200;

const STATUS_TEXT = {
  pending: 'Откройте Telegram и нажмите «Старт» в боте — он проверит подписку на канал.',
  awaiting_subscription: 'Подпишитесь на канал и нажмите «Я подписался» в боте — после этого он попросит никнейм или сразу войдёт в аккаунт.',
  awaiting_nickname: 'Подписка подтверждена. Придумайте никнейм и отправьте его боту следующим сообщением.',
  ready: 'Готово, входим…'
};

function TelegramIcon() {
  return (
    <svg className="auth-telegram-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M21.7 3.3c.3-.1.6.2.5.5l-3 14.4c-.1.4-.5.5-.8.3l-4.3-3.2-2.1 2c-.2.2-.6.1-.6-.2l-.6-3.9-4-1.3c-.4-.1-.4-.6-.1-.8l14.9-7.8z"
      />
    </svg>
  );
}

/**
 * Вход и регистрация через Telegram-бота по подписке на канал.
 *
 * Сценарий: POST /auth/telegram/start → deep-link на бота (открываем в новой
 * вкладке) → бот проверяет подписку и либо узнаёт аккаунт по telegramId, либо
 * спрашивает никнейм → статус опрашивается, пока не придёт ready с accessToken.
 */
function TelegramLogin({
  config,
  isRegister,
  consentPersonal,
  consentCookies,
  onConsentPersonalChange,
  onConsentCookiesChange,
  onClearError,
  onSuccess
}) {
  const [starting, setStarting] = useState(false);
  const [pending, setPending] = useState(null);
  const [status, setStatus] = useState('pending');
  const [error, setError] = useState('');
  const [popupBlocked, setPopupBlocked] = useState(false);
  const onSuccessRef = useRef(onSuccess);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  // Опрос статуса, пока пользователь общается с ботом. Таймер перезапускается
  // только при смене токена; ошибки сети/холодного старта Render игнорируем до
  // истечения срока ссылки, а 410 (истекла/использована) останавливает опрос.
  useEffect(() => {
    if (!pending?.token) return undefined;

    let cancelled = false;
    let timer = null;
    const expiresMs = new Date(pending.expiresAt).getTime();

    const scheduleNext = (delay) => {
      if (!cancelled) timer = setTimeout(poll, delay);
    };

    const poll = async () => {
      if (cancelled) return;

      if (Number.isFinite(expiresMs) && Date.now() >= expiresMs) {
        setError('Время ожидания истекло. Начните вход через Telegram заново.');
        setPending(null);
        setStatus('pending');
        return;
      }

      try {
        const response = await api.get('/auth/telegram/status', {
          params: { token: pending.token }
        });
        if (cancelled) return;

        const data = response.data || {};
        if (data.status === 'ready' && data.accessToken) {
          setPending(null);
          setStatus('pending');
          onSuccessRef.current?.(data);
          return;
        }
        setStatus(data.status || 'pending');
      } catch (err) {
        if (cancelled) return;
        const httpStatus = err?.response?.status;
        const errorCode = err?.response?.data?.errorCode;
        if (httpStatus === 410 || errorCode === 'TELEGRAM_LOGIN_EXPIRED' || errorCode === 'TELEGRAM_LOGIN_USED') {
          setError(getErrorMessage(err, 'Ссылка для входа устарела. Начните заново.'));
          setPending(null);
          setStatus('pending');
          return;
        }
        // Сеть или холодный старт бэкенда — просто пробуем ещё раз.
      }

      scheduleNext(POLL_INTERVAL_MS);
    };

    timer = setTimeout(poll, FIRST_POLL_DELAY_MS);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [pending]);

  if (!config?.enabled) return null;

  const channelLabel = config.channelLabel || '';
  const botUsername = config.botUsername || '';
  const channelPhrase = channelLabel ? `канал ${channelLabel}` : 'канал сообщества';

  const handleStart = async () => {
    setError('');
    onClearError?.();

    if (!consentPersonal || !consentCookies) {
      setError('Нужно согласие на обработку персональных данных и использование cookie');
      return;
    }

    // Окно открываем синхронно в обработчике клика: после await браузер может
    // счесть это не пользовательским действием и заблокировать вкладку
    // (особенно если бэкенд на Render просыпается 20–30 секунд).
    let popup = null;
    try {
      popup = window.open('', '_blank');
    } catch {
      popup = null;
    }

    setStarting(true);
    setPopupBlocked(false);
    try {
      const response = await api.post('/auth/telegram/start', {
        consent: {
          personalData: true,
          cookies: true,
          version: CONSENT_VERSION
        }
      });
      const data = response.data || {};
      if (!data.token || !data.url) throw new Error('Сервер не вернул ссылку для входа через Telegram');

      if (popup && !popup.closed) {
        try { popup.opener = null; } catch { /* cross-origin уже недоступен */ }
        popup.location.href = data.url;
      } else {
        setPopupBlocked(true);
      }

      setStatus('pending');
      setPending({ token: data.token, url: data.url, expiresAt: data.expiresAt });
    } catch (err) {
      if (popup && !popup.closed) {
        try { popup.close(); } catch { /* ignore */ }
      }
      setError(getErrorMessage(err, 'Не удалось начать вход через Telegram'));
    } finally {
      setStarting(false);
    }
  };

  const cancelPending = () => {
    setPending(null);
    setStatus('pending');
    setError('');
  };

  return (
    <div className="auth-telegram">
      {error && <div className="auth-error">{error}</div>}

      {!pending ? (
        <>
          <label className="auth-check">
            <input
              type="checkbox"
              checked={consentPersonal}
              onChange={(e) => onConsentPersonalChange(e.target.checked)}
            />
            <span>
              Согласен на{' '}
              <Link to="/privacy#personal-data" target="_blank" rel="noopener noreferrer">
                обработку персональных данных
              </Link>
            </span>
          </label>
          <label className="auth-check">
            <input
              type="checkbox"
              checked={consentCookies}
              onChange={(e) => onConsentCookiesChange(e.target.checked)}
            />
            <span>
              Согласен на{' '}
              <Link to="/privacy#cookies" target="_blank" rel="noopener noreferrer">
                использование cookie
              </Link>
            </span>
          </label>

          <button
            type="button"
            className="auth-telegram-btn"
            onClick={handleStart}
            disabled={starting}
          >
            <TelegramIcon />
            {starting
              ? 'Открываем Telegram…'
              : isRegister
                ? 'Зарегистрироваться через Telegram'
                : 'Войти через Telegram'}
          </button>

          <p className="auth-hint">
            {isRegister
              ? `Новый аккаунт создаётся в боте @${botUsername} после подписки на ${channelPhrase}. Бот проверит подписку и попросит придумать никнейм.`
              : `Вход без пароля через бота @${botUsername}: подпишитесь на ${channelPhrase} и подтвердите вход в Telegram.`}
          </p>
        </>
      ) : (
        <div className="auth-telegram-pending" role="status" aria-live="polite">
          <p className="auth-telegram-pending-title">Подтвердите вход в Telegram</p>
          <p className="auth-telegram-status">{STATUS_TEXT[status] || STATUS_TEXT.pending}</p>
          {popupBlocked && (
            <p className="auth-telegram-status">
              Браузер заблокировал новую вкладку — откройте Telegram по ссылке ниже.
            </p>
          )}
          <a
            className="auth-telegram-link"
            href={pending.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Открыть Telegram
          </a>
          <button type="button" className="auth-telegram-cancel" onClick={cancelPending}>
            Отменить
          </button>
        </div>
      )}
    </div>
  );
}

export default TelegramLogin;
