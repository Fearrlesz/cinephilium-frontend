import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { clearSession, logout as apiLogout } from '../../api/client';
import { useCurrentUser } from '../../hooks/useCurrentUser';
import NotificationBell from '../NotificationBell/NotificationBell';
import { openSearchPalette } from '../SearchPalette/SearchPalette';
import './Header.css';

const NAV = [
  { to: '/catalog', label: 'Каталог' },
  { to: '/critic', label: 'Архитектор' },
  { to: '/top', label: 'Топ' },
  { to: '/about', label: 'О системе' }
];

function Header() {
  const navigate = useNavigate();
  const location = useLocation();
  // DECISION: сессия живёт в одном кэше (useCurrentUser), а не в локальном
  // состоянии шапки. Раньше loadUser() перезапрашивал /auth/me на каждый
  // переход по location.pathname; теперь шапка подписана на общий кэш и
  // обновляется событиями авторизации в src/api/authSync.js.
  const { user } = useCurrentUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const burgerRef = useRef(null);
  const mobileRef = useRef(null);

  useEffect(() => { setMenuOpen(false); }, [location.pathname]);

  // Мобильное меню закрывается и ожидаемыми способами: Esc и клик мимо.
  // Иначе оно висит поверх страницы, пока не нажмёшь «Меню» повторно.
  useEffect(() => {
    if (!menuOpen) return undefined;

    const handleKeyDown = event => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      burgerRef.current?.focus();
    };

    const handlePointerDown = event => {
      if (mobileRef.current?.contains(event.target)) return;
      if (burgerRef.current?.contains(event.target)) return;
      setMenuOpen(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [menuOpen]);

  const handleLogout = useCallback(async () => {
    try {
      // clearSession() в finally выстрелит AUTH_LOGOUT_EVENT, а authSync
      // сбросит весь кэш, включая персональные состояния зрителя.
      await apiLogout();
    } finally {
      clearSession();
      setMenuOpen(false);
      navigate('/');
    }
  }, [navigate]);

  const initial = (user?.nickname || '?').charAt(0).toUpperCase();
  const isActive = (to) => location.pathname === to || location.pathname.startsWith(`${to}/`);

  return (
    <header className="hdr">
      <div className="hdr-in">
        <Link to="/" className="brand" aria-label="Cinephilium — на главную">
          Cinephilium
        </Link>

        <nav className="nav" aria-label="Основная навигация">
          {NAV.map(item => (
            <Link
              key={item.to}
              to={item.to}
              className={`nav-link${isActive(item.to) ? ' is-active' : ''}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="tools">
          <Link to="/catalog?focus=search" className="tool-link tool-search" aria-haspopup="dialog" onClick={event => { event.preventDefault(); openSearchPalette(); }}>
            Поиск
          </Link>
          <Link to="/contact" className="tool-link tool-contact">
            <span className="tool-contact-dot" aria-hidden="true" />
            <span className="tool-contact-full">Связь с админами</span>
            <span className="tool-contact-short">Админы</span>
          </Link>
          {user ? (
            <>
              <NotificationBell />
              <Link
                to="/profile"
                className="avatar"
                title={user.nickname}
                aria-label={`Профиль ${user.nickname}`}
              >
                {initial}
              </Link>
              {user.isAdmin && <Link to="/admin" className="tool-link">Админ</Link>}
              <button type="button" className="tool-link" onClick={handleLogout}>
                Выйти
              </button>
            </>
          ) : (
            <Link to="/login" className="tool-link">Войти</Link>
          )}
          <button
            type="button"
            className="hdr-burger"
            ref={burgerRef}
            aria-expanded={menuOpen}
            aria-controls="hdr-mobile"
            onClick={() => setMenuOpen(open => !open)}
          >
            Меню
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="hdr-mobile" id="hdr-mobile" ref={mobileRef}>
          <nav
            className="hdr-mobile-nav"
            aria-label="Мобильная навигация"
            onClick={() => setMenuOpen(false)}
          >
            {NAV.map(item => (
              <Link key={item.to} to={item.to} className="hdr-mobile-link">
                {item.label}
              </Link>
            ))}
            <button type="button" className="hdr-mobile-link" onClick={openSearchPalette}>Поиск</button>
            <Link to="/contact" className="hdr-mobile-link">Связь с админами</Link>
            {user?.isAdmin && <Link to="/admin" className="hdr-mobile-link">Админка</Link>}
          </nav>
        </div>
      )}
    </header>
  );
}

export default Header;
