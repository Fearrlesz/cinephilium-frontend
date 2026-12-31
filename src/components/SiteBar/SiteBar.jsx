import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import SiteMenu from '../SiteMenu/SiteMenu';
import './SiteBar.css';

// Тонкая строка навигации вместо фиксированной шапки: на главной — знак сайта,
// на внутренних страницах — «Назад» и путь. Меню открывается полноэкранным
// индексом, поэтому в строке нет десятка ссылок и она не выглядит баннером.
const STATIC_CRUMBS = {
  '/catalog': [{ label: 'Каталог', to: '/catalog' }],
  '/recommendations': [{ label: 'Рекомендации', to: '/recommendations' }],
  '/lists': [{ label: 'Списки', to: '/lists' }],
  '/editorial': [{ label: 'От редакции', to: '/editorial' }],
  '/critic': [{ label: 'Архитектор', to: '/critic' }],
  '/top': [{ label: 'Топ', to: '/top' }],
  '/about': [{ label: 'О системе', to: '/about' }],
  '/contact': [{ label: 'Связь с админами', to: '/contact' }],
  '/privacy': [{ label: 'Конфиденциальность', to: '/privacy' }],
  '/profile': [{ label: 'Профиль', to: '/profile' }]
};

function buildTrail(pathname) {
  if (pathname === '/') return null;

  if (STATIC_CRUMBS[pathname]) {
    return { parent: '/', crumbs: STATIC_CRUMBS[pathname] };
  }

  if (pathname.startsWith('/list/')) {
    return {
      parent: '/lists',
      crumbs: [
        { label: 'Списки', to: '/lists' },
        { label: 'Список' }
      ]
    };
  }

  if (pathname.startsWith('/film/')) {
    return {
      parent: '/catalog',
      crumbs: [
        { label: 'Каталог', to: '/catalog' },
        { label: 'Фильм' }
      ]
    };
  }

  if (pathname.startsWith('/person/')) {
    return {
      parent: '/catalog',
      crumbs: [
        { label: 'Каталог', to: '/catalog' },
        { label: 'Персона' }
      ]
    };
  }

  if (pathname.startsWith('/studio/')) {
    return {
      parent: '/catalog',
      crumbs: [
        { label: 'Каталог', to: '/catalog' },
        { label: 'Студия' }
      ]
    };
  }

  if (pathname.startsWith('/me/year/')) {
    return {
      parent: '/profile',
      crumbs: [
        { label: 'Профиль', to: '/profile' },
        { label: 'Итоги года' }
      ]
    };
  }

  if (pathname.startsWith('/year-review/')) {
    return {
      parent: '/',
      crumbs: [{ label: 'Итоги года' }]
    };
  }

  if (pathname.startsWith('/user/')) {
    return {
      parent: '/top',
      crumbs: [
        { label: 'Топ', to: '/top' },
        { label: 'Участник' }
      ]
    };
  }

  return { parent: '/', crumbs: [{ label: 'Страница не найдена' }] };
}

function SiteBar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = location.pathname.replace(/\/+$/, '') || '/';
  const trail = buildTrail(pathname);

  const handleBack = () => {
    // При прямом открытии страницы истории может не быть: тогда «Назад»
    // ведёт в логический родительский раздел, а не за пределы сайта.
    const historyIndex = window.history.state?.idx;
    if (typeof historyIndex === 'number' && historyIndex > 0) {
      navigate(-1);
      return;
    }
    navigate(trail?.parent || '/');
  };

  return (
    <>
      <div className="site-bar">
        <div className="site-bar-in">
          {trail ? (
            <div className="site-bar-path">
              <button type="button" className="site-bar-back" onClick={handleBack}>
                <span className="site-bar-back-arrow" aria-hidden="true">←</span>
                Назад
              </button>

              <ol className="site-bar-trail" aria-label="Путь по сайту">
                <li>
                  <Link to="/">Главная</Link>
                </li>
                {trail.crumbs.map((crumb, index) => {
                  const isLast = index === trail.crumbs.length - 1;
                  return (
                    <li key={`${crumb.label}-${index}`}>
                      {isLast || !crumb.to ? (
                        <span aria-current="page">{crumb.label}</span>
                      ) : (
                        <Link to={crumb.to}>{crumb.label}</Link>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : (
            <Link to="/" className="site-bar-brand">Cinephilium</Link>
          )}

          <div className="site-bar-actions">
            {pathname !== '/lists' && (
              <Link to="/lists" className="site-bar-lists">
                Списки
              </Link>
            )}
            {pathname !== '/editorial' && (
              <Link to="/editorial" className="site-bar-lists">
                От редакции
              </Link>
            )}

            <button
              type="button"
              className="site-bar-menu"
              onClick={() => setMenuOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
            >
              <span className="site-bar-menu-label">Меню</span>
              <span className="site-bar-menu-icon" aria-hidden="true">
                <span />
                <span />
              </span>
            </button>
          </div>
        </div>
      </div>

      {menuOpen && <SiteMenu onClose={() => setMenuOpen(false)} />}
    </>
  );
}

export default SiteBar;
