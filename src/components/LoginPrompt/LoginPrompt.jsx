import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useModal from '../../hooks/useModal';
import { getAccessToken, AUTH_CHANGED_EVENT } from '../../api/client';
import {
  hasSeenLoginPrompt,
  markLoginPromptSeen,
  subscribeLoginPrompt
} from '../../utils/authPrompt';
import './LoginPrompt.css';

const REASONS = {
  comment: 'Чтобы оставить комментарий, нужен аккаунт. Читать комментарии можно и так.',
  review: 'Рецензии пишут участники. Читать чужие рецензии можно без входа.',
  rate: 'Чтобы поставить оценку или вайб, нужен аккаунт.',
  watch: 'Чтобы вести дневник просмотров и список «Хочу посмотреть», нужен аккаунт.',
  like: 'Лайки доступны участникам. Остальное можно смотреть без входа.',
  lists: 'Списки фильмов — в аккаунте. Публичные подборки можно смотреть и так.',
  import: 'Добавлять фильмы в каталог могут участники.',
  'first-visit': 'Каталог, фильмы и рецензии открыты всем. Аккаунт нужен только для оценок, лайков и комментариев.',
  default: 'Оценивайте фильмы, пишите рецензии и ведите дневник — это бесплатно.'
};

/**
 * F-AUTH: окно входа, которое не блокирует сайт.
 *
 * DECISION (запрос пользователя): страница входа раньше открывалась сама и
 * уводила со страницы при каждом действии без аккаунта. Теперь:
 *  - при первом заходе окно показывается ОДИН раз (флаг в localStorage),
 *  - его можно просто закрыть и остаться на сайте,
 *  - на действия без аккаунта оно всплывает поверх текущей страницы,
 *    а не делает переход на /login.
 * Сами страницы /login и /register не блокируются: кто хочет — идёт туда.
 */
function LoginPrompt() {
  const navigate = useNavigate();
  const [reason, setReason] = useState(null);
  const open = Boolean(reason);

  const close = useCallback(() => setReason(null), []);
  const modalRef = useModal(close, open);

  const show = useCallback(nextReason => {
    if (getAccessToken()) return;
    markLoginPromptSeen();
    setReason(nextReason || 'default');
  }, []);

  // Первый заход: одноразовое предложение. Не мешаем странице входа и
  // зарегистрированным пользователям.
  useEffect(() => {
    if (getAccessToken() || hasSeenLoginPrompt()) return undefined;
    if (window.location.pathname.startsWith('/login')) return undefined;
    const timer = setTimeout(() => show('first-visit'), 700);
    return () => clearTimeout(timer);
  }, [show]);

  useEffect(() => subscribeLoginPrompt(show), [show]);

  // Вошёл в аккаунт (в том числе в соседней вкладке) — окно больше не нужно.
  useEffect(() => {
    const handleChanged = () => {
      if (getAccessToken()) setReason(null);
    };
    window.addEventListener(AUTH_CHANGED_EVENT, handleChanged);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, handleChanged);
  }, []);

  if (!open) return null;

  const isFirstVisit = reason === 'first-visit';
  const title = isFirstVisit ? 'Смотреть можно без аккаунта' : 'Нужен аккаунт';
  const message = REASONS[reason] || REASONS.default;

  return (
    <div className="modal-overlay" onClick={close}>
      <div
        className="modal-glass login-prompt"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="loginPromptTitle"
        onClick={event => event.stopPropagation()}
      >
        <button type="button" className="modal-close" onClick={close} aria-label="Закрыть"></button>
        <div className="login-prompt-mark" aria-hidden="true">C</div>
        <h3 className="modal-title" id="loginPromptTitle">{title}</h3>
        <p className="modal-message">{message}</p>
        <div className="login-prompt-actions">
          <button
            type="button"
            className="btn-modal btn-primary"
            onClick={() => {
              close();
              navigate('/login');
            }}
          >
            Войти
          </button>
          <button type="button" className="btn-modal btn-secondary" onClick={close}>
            Смотреть без аккаунта
          </button>
        </div>
        <p className="login-prompt-note">
          Нет аккаунта? <a href="/register">Регистрация по инвайту</a>
        </p>
      </div>
    </div>
  );
}

export default LoginPrompt;
