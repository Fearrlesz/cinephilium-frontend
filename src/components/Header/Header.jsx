import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api, {
  AUTH_CHANGED_EVENT,
  AUTH_LOGOUT_EVENT,
  clearSession,
  getAccessToken,
  logout as apiLogout
} from '../../api/client';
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
  const [user, setUser] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const burgerRef = useRef(null);
  const mobileRef = useRef(null);

  // DECISION: шапка сама читает сессию. Так её можно подключить одним
  // layout-компонентом ко всем публичным страницам, не протаскивая user
  // через props каждой страницы.
  const loadUser = useCallback(() => {
    const token = getAccessToken();
    if (!token) {
      setUser(null);
      return undefined;
    }
    let alive = true;
    api.get('/auth/me')
      .then(res => { if (alive) setUser(res.data); })
      .catch(err => {
        if (!alive) return;
        if (err.response?.status === 401) clearSession();
        setUser(null);
      });
    return () => { alive = false; };
  }, []);

  useEffect(() => loadUser(), [loadUser, location.pathname]);

  // F-AUTH: молчаливое восстановление сессии и вход/выход в соседней вкладке
  // меняют localStorage без перехода по страницам — шапка должна это слышать,
  // иначе после F5 она до навигации остаётся в гостевом виде.
  useEffect(() => {
    const handleAuthChanged = () => loadUser();
    window.addEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
    window.addEventListener(AUTH_LOGOUT_EVENT, handleAuthChanged);
    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, handleAuthChanged);
      window.removeEventListener(AUTH_LOGOUT_EVENT, handleAuthChanged);
    };
  }, [loadUser]);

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
      await apiLogout();
    } finally {
      clearSession();
      setUser(null);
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
          <Link to="/catalog?focus=search" className="tool-link tool-search">
            Поиск
          </Link>
          <Link to="/contact" className="tool-link tool-contact">
            <span className="tool-contact-dot" aria-hidden="true" />
            <span className="tool-contact-full">Связь с админами</span>
            <span className="tool-contact-short">Админы</span>
          </Link>
          {user ? (
            <>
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
            <Link to="/catalog?focus=search" className="hdr-mobile-link">Поиск</Link>
            <Link to="/contact" className="hdr-mobile-link">Связь с админами</Link>
            {user?.isAdmin && <Link to="/admin" className="hdr-mobile-link">Админка</Link>}
          </nav>
        </div>
      )}
    </header>
  );
}

export default Header;
