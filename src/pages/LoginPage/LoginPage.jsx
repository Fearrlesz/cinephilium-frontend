import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { setAccessToken, getAccessToken } from '../../api/client';
import { getErrorMessage } from '../../utils/apiError';
import { useNotification } from '../../context/NotificationContext';
import { validatePassword, validateNickname } from '../../utils/ratingUtils';
import TelegramLogin from '../../components/TelegramLogin/TelegramLogin';
import '../../components/AuthLayout/AuthLayout.css';

const PASSWORD_MIN = 8;
const CONSENT_VERSION = '1.0';

function LoginPage({ initialStage = 'login' }) {
  // login    — вход по никнейму
  // register — регистрация по инвайт-коду от администратора
  // DECISION: stage derives from the route prop, not initial state. React Router
  // reuses the same LoginPage instance when switching /login <-> /register, so
  // useState(initialStage) would keep the old stage and the register button
  // would silently render the login form.
  const stage = initialStage;
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [inviteRequired, setInviteRequired] = useState(true);
  const [telegramConfig, setTelegramConfig] = useState({ enabled: false });
  const [consentPersonal, setConsentPersonal] = useState(false);
  const [consentCookies, setConsentCookies] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { showNotification } = useNotification();

  useEffect(() => {
    if (getAccessToken()) navigate('/');
  }, [navigate]);

  useEffect(() => {
    let cancelled = false;
    api.get('/auth/config')
      .then(response => {
        if (cancelled) return;
        setInviteRequired(response.data?.inviteRequired !== false);
        setTelegramConfig(
          response.data?.telegramLogin?.enabled
            ? response.data.telegramLogin
            : { enabled: false }
        );
      })
      .catch(() => {
        if (!cancelled) {
          setInviteRequired(true);
          setTelegramConfig({ enabled: false });
        }
      });
    return () => { cancelled = true; };
  }, []);

  const finishAuth = useCallback((accessToken, { created = false } = {}) => {
    setAccessToken(accessToken);
    showNotification({
      title: created ? 'Аккаунт создан' : 'Добро пожаловать!',
      message: created ? 'Добро пожаловать в Синефилиум' : 'Вы вошли в аккаунт',
      type: 'success'
    });
    navigate('/');
  }, [navigate, showNotification]);

  const handleTelegramSuccess = useCallback((data) => {
    const accessToken = data?.accessToken;
    if (!accessToken) {
      setError('Сервер не вернул accessToken');
      return;
    }
    finishAuth(accessToken, { created: Boolean(data?.created) });
  }, [finishAuth]);

  const validateCredentials = () => {
    if (!validateNickname(nickname.trim())) {
      setError('Никнейм должен быть от 2 до 20 символов');
      return false;
    }
    if (!validatePassword(password)) {
      setError(`Пароль должен содержать минимум ${PASSWORD_MIN} символов`);
      return false;
    }
    if (stage === 'register') {
      if (inviteRequired && !inviteCode.trim()) {
        setError('Введите инвайт-код — его выдаёт администратор');
        return false;
      }
      if (!consentPersonal || !consentCookies) {
        setError('Нужно согласие на обработку персональных данных и использование cookie');
        return false;
      }
    }
    return true;
  };

  const submitLogin = async () => {
    const response = await api.post('/auth/login', { nickname: nickname.trim(), password });
    const accessToken = response.data?.accessToken;
    if (!accessToken) throw new Error('Сервер не вернул accessToken');
    finishAuth(accessToken);
  };

  const submitRegister = async () => {
    const response = await api.post('/auth/register', {
      nickname: nickname.trim(),
      password,
      inviteCode: inviteCode.trim() || undefined,
      consent: {
        personalData: true,
        cookies: true,
        version: CONSENT_VERSION
      }
    });
    const accessToken = response.data?.accessToken;
    if (!accessToken) throw new Error('Сервер не вернул accessToken');
    finishAuth(accessToken, { created: true });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);

    try {
      if (!validateCredentials()) return;
      if (stage === 'login') await submitLogin();
      else await submitRegister();
    } catch (err) {
      setError(getErrorMessage(err, stage === 'login' ? 'Не удалось войти' : 'Не удалось зарегистрироваться'));
    } finally {
      setLoading(false);
    }
  };

  const isLogin = stage === 'login';

  return (
    <div className="auth-box">
      <p className="auth-kicker">{isLogin ? 'Вход' : 'Регистрация'}</p>
      <h1 className="auth-title">{isLogin ? 'С возвращением' : 'Новый аккаунт'}</h1>
      <p className="auth-subtitle">
        {isLogin
          ? 'Войдите, чтобы оценивать фильмы и вести дневник.'
          : telegramConfig.enabled
            ? 'Регистрация через Telegram за подписку на канал или по инвайт-коду от администратора.'
            : 'Регистрация по инвайт-коду от администратора.'}
      </p>

      {error && <div className="auth-error">{error}</div>}
      {info && <div className="auth-success">{info}</div>}

      {telegramConfig.enabled && (
        <>
          <TelegramLogin
            config={telegramConfig}
            isRegister={!isLogin}
            consentPersonal={consentPersonal}
            consentCookies={consentCookies}
            onConsentPersonalChange={setConsentPersonal}
            onConsentCookiesChange={setConsentCookies}
            onClearError={() => setError('')}
            onSuccess={handleTelegramSuccess}
          />
          <div className="auth-divider">
            <span>{isLogin ? 'или по никнейму и паролю' : 'или по инвайт-коду'}</span>
          </div>
        </>
      )}

      <form onSubmit={handleSubmit}>
        <label className="auth-field">
          <span>Никнейм</span>
          <input
            type="text"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            autoComplete="username"
            required
            minLength={2}
            maxLength={20}
          />
        </label>

        <label className="auth-field">
          <span>Пароль</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            required
            minLength={PASSWORD_MIN}
          />
        </label>

        {isLogin && (
          <p className="auth-admin-inline">
            Нет доступа к аккаунту? <Link to="/contact">Связь с админами</Link>
          </p>
        )}

        {!isLogin && (
          <>
            <label className="auth-field">
              <span>Инвайт-код</span>
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                autoComplete="off"
                spellCheck={false}
                required={inviteRequired}
              />
            </label>
            <p className="auth-hint">
              {inviteRequired
                ? 'Код выдаёт администратор. Один код — один аккаунт.'
                : 'Регистрация открыта, код можно не вводить.'}
            </p>
            {inviteRequired && (
              <p className="auth-hint">
                Нет кода? <Link to="/contact">Связь с админами</Link>
              </p>
            )}

            {!telegramConfig.enabled && (
              <>
                <label className="auth-check">
                  <input
                    type="checkbox"
                    checked={consentPersonal}
                    onChange={(e) => setConsentPersonal(e.target.checked)}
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
                    onChange={(e) => setConsentCookies(e.target.checked)}
                  />
                  <span>
                    Согласен на{' '}
                    <Link to="/privacy#cookies" target="_blank" rel="noopener noreferrer">
                      использование cookie
                    </Link>
                  </span>
                </label>
              </>
            )}
          </>
        )}

        <button type="submit" className="auth-submit" disabled={loading}>
          {loading ? 'Загрузка…' : isLogin ? 'Войти' : 'Зарегистрироваться'}
        </button>
      </form>

      <div className="auth-links">
        {isLogin ? (
          <>
            <p><Link to="/forgot-password">Забыли пароль?</Link></p>
            <p>Нет аккаунта? <Link to="/register">Зарегистрироваться</Link></p>
          </>
        ) : (
          <p>Уже есть аккаунт? <Link to="/login">Войти</Link></p>
        )}
      </div>
    </div>
  );
}

export default LoginPage;
