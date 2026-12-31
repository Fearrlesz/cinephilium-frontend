import React, { useCallback, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { clearSession, logout as apiLogout } from '../../api/client';
import useModal from '../../hooks/useModal';
import { useCurrentUser } from '../../hooks/useCurrentUser';
import NotificationBell from '../NotificationBell/NotificationBell';
import { openSearchPalette } from '../SearchPalette/SearchPalette';
import './SiteMenu.css';

const LINKS = [
  { to: '/catalog', label: 'Каталог', note: 'Все фильмы, жанры и поиск' },
  { to: '/recommendations', label: 'Рекомендации', note: 'Кадрик: прогноз вкуса и фильтры' },
  { to: '/lists', label: 'Списки', note: 'Подборки фильмов от участников' },
  { to: '/editorial', label: 'От редакции', note: 'Официальные подборки команды' },
  { to: '/top', label: 'Топ', note: 'Лучшие зрители и их вкусы' },
  { to: '/critic', label: 'Архитектор', note: 'Пользователь Дмитрий о том, как пришёл к кино' },
  { to: '/about', label: 'О системе', note: '15 критериев и формула оценки' },
  { to: '/contact', label: 'Связь', note: 'Написать администраторам' }
];

// Меню — полноэкранный «индекс» сайта, а не полоса ссылок. Открывается
// кнопкой в тонкой строке навигации, поэтому не занимает место на странице.
function SiteMenu({ onClose }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useCurrentUser();
  const dialogRef = useModal(onClose);
  const pathRef = useRef(location.pathname);

  // Переход по ссылке из уведомления или другого места закрывает меню, даже
  // если ссылка была не в списке разделов.
  useEffect(() => {
    if (pathRef.current === location.pathname) return;
    pathRef.current = location.pathname;
    onClose();
  }, [location.pathname, onClose]);

  const handleLogout = useCallback(async () => {
    onClose();
    try {
      await apiLogout();
    } finally {
      clearSession();
      navigate('/');
    }
  }, [navigate, onClose]);

  const handleSearch = () => {
    onClose();
    window.setTimeout(openSearchPalette, 0);
  };

  const stop = event => event.stopPropagation();

  return (
    <div
      className="site-menu"
      role="dialog"
      aria-modal="true"
      aria-label="Меню сайта"
      onClick={onClose}
    >
      <div className="site-menu-panel" ref={dialogRef} onClick={stop}>
        <div className="site-menu-top">
          <Link to="/" className="site-menu-brand" onClick={onClose}>Cinephilium</Link>
          <button type="button" className="site-menu-close" onClick={onClose}>
            Закрыть
            <span className="site-menu-close-icon" aria-hidden="true">✕</span>
          </button>
        </div>

        <div className="site-menu-body">
          <nav className="site-menu-nav" aria-label="Разделы сайта">
            {LINKS.map((item, index) => {
              const isActive = location.pathname === item.to
                || location.pathname.startsWith(`${item.to}/`);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`site-menu-link${isActive ? ' is-active' : ''}`}
                  style={{ '--i': index }}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={onClose}
                >
                  <span className="site-menu-index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="site-menu-link-text">
                    <span className="site-menu-link-label">{item.label}</span>
                    <span className="site-menu-link-note">{item.note}</span>
                  </span>
                  <span className="site-menu-link-arrow" aria-hidden="true">↗</span>
                </Link>
              );
            })}
          </nav>

          <aside className="site-menu-side">
            <button type="button" className="site-menu-search" onClick={handleSearch}>
              <span className="site-menu-search-label">Поиск</span>
              <span className="site-menu-search-note">Фильмы, люди, студии</span>
              <span className="site-menu-search-arrow" aria-hidden="true">→</span>
            </button>

            <div className="site-menu-block">
              <h2 className="site-menu-title">Аккаунт</h2>
              {user ? (
                <>
                  <Link to="/profile" className="site-menu-small" onClick={onClose}>
                    Профиль{user.nickname ? ` · ${user.nickname}` : ''}
                  </Link>
                  <Link
                    to={`/me/year/${new Date().getFullYear()}`}
                    className="site-menu-small"
                    onClick={onClose}
                  >
                    Итоги года
                  </Link>
                  {user.isAdmin && (
                    <Link to="/admin" className="site-menu-small" onClick={onClose}>Админка</Link>
                  )}
                  <button type="button" className="site-menu-small" onClick={handleLogout}>
                    Выйти
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="site-menu-small" onClick={onClose}>Войти</Link>
                  <Link to="/register" className="site-menu-small" onClick={onClose}>Регистрация</Link>
                </>
              )}
            </div>

            {user && (
              <div className="site-menu-block site-menu-block--bell">
                <h2 className="site-menu-title">Уведомления</h2>
                <NotificationBell />
              </div>
            )}

            <div className="site-menu-block site-menu-block--note">
              <h2 className="site-menu-title">Оценка</h2>
              <p>
                15 критериев вместо одной цифры: технический балл, вайб
                и общая оценка.
              </p>
              <Link to="/privacy" className="site-menu-small" onClick={onClose}>
                Конфиденциальность
              </Link>
            </div>
          </aside>
        </div>

        <div className="site-menu-foot">
          <span>© {new Date().getFullYear()} Cinephilium</span>
          <span className="site-menu-hint">Esc — закрыть</span>
        </div>
      </div>
    </div>
  );
}

export default SiteMenu;
