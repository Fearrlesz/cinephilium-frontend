import React, { useState, useCallback, Suspense, lazy, useEffect } from 'react'; 
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { restoreSession } from './api/client';
import { resetBodyScrollLock } from './utils/scrollLock';
import NotificationContext from './context/NotificationContext';
import NotificationModal from './components/NotificationModal/NotificationModal';
import HomePage from './pages/HomePage/HomePage';
import AboutPage from './pages/AboutPage/AboutPage';
import TopUsersPage from './pages/TopUsersPage/TopUsersPage';
import AdminPanel from './pages/AdminPanel/AdminPanel';
import FilmPage from './pages/FilmPage/FilmPage';
import LoginPage from './pages/LoginPage/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage/ResetPasswordPage';
import PrivacyPage from './pages/PrivacyPage/PrivacyPage';
import ProfilePage from './pages/ProfilePage/ProfilePage';
import UserProfilePage from './pages/UserProfilePage/UserProfilePage';
import CriticPage from './pages/CriticPage/CriticPage';
import ContactPage from './pages/ContactPage/ContactPage';
import CatalogPage from './pages/CatalogPage/CatalogPage';
import RecommendationsPage from './pages/RecommendationsPage/RecommendationsPage';
import ListsPage from './pages/ListsPage/ListsPage';
import ListPage from './pages/ListPage/ListPage';
import EditorialPage from './pages/EditorialPage/EditorialPage';
import NotFoundPage from './pages/NotFoundPage/NotFoundPage';
import YearReviewPage from './pages/YearReviewPage/YearReviewPage';
import YearReviewPublicPage from './pages/YearReviewPage/YearReviewPublicPage';
import SiteLayout from './components/SiteLayout/SiteLayout';
import AuthLayout from './components/AuthLayout/AuthLayout';
import ErrorBoundary from './components/ErrorBoundary/ErrorBoundary';
import SearchPalette from './components/SearchPalette/SearchPalette';

// DECISION: lazy только для новых страниц (Person/Studio); перевод остальных
// 14 страниц на lazy — отдельная задача (bundle budget), а не побочный эффект
// B-FILM. Смешанный режим намеренный: не менять загрузку ради загрузки.
const PersonPage = lazy(() => import('./pages/PersonPage/PersonPage'));
const StudioPage = lazy(() => import('./pages/StudioPage/StudioPage'));

// Страховка от «залипшей» блокировки прокрутки: при смене маршрута модалки
// прошлой страницы уже размонтированы, и body должен снова скроллиться.
function ScrollLockGuard() {
  const location = useLocation();

  useEffect(() => {
    resetBodyScrollLock();
  }, [location.pathname]);

  return null;
}

function App() {
  const [notification, setNotification] = useState({ isOpen: false, title: '', message: '', type: 'success' });

  // DECISION (F-AUTH): на старте молча восстанавливаем сессию по refresh-cookie.
  // Без этого F5 с истёкшим access-токеном рисовал гостевую шапку и 401-ошибки
  // до того, как интерсептор успевал обновить токен.
  useEffect(() => {
    // На самой странице входа восстанавливать нечего: форма уже открыта, а
    // внезапная авторизация сбила бы переход. Там токен подхватится после submit.
    if (window.location.pathname.startsWith('/login')) return;
    restoreSession();
  }, []);

  const showNotification = useCallback(({ title, message, type = 'success' }) => {
    setNotification(prev => {
      if (prev.isOpen) {
        return { ...prev, title, message, type };
      }
      return { isOpen: true, title, message, type };
    });
    if (window.notificationTimer) {
      clearTimeout(window.notificationTimer);
    }
    window.notificationTimer = setTimeout(() => {
      setNotification(prev => ({ ...prev, isOpen: false }));
      window.notificationTimer = null;
    }, 5000);
  }, []);

  const closeNotification = useCallback(() => {
    setNotification(prev => ({ ...prev, isOpen: false }));
  }, []);

  return (
    <NotificationContext.Provider value={{ showNotification }}>
      <Router>
        <ScrollLockGuard />
        {/* ErrorBoundary внутри Router: фолбэк остаётся на любой странице,
            включая ошибки рендера внутри SiteLayout или AuthLayout. */}
        <ErrorBoundary>
          <Routes>
            <Route element={<SiteLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/catalog" element={<CatalogPage />} />
              <Route path="/recommendations" element={<RecommendationsPage />} />
              <Route path="/lists" element={<ListsPage />} />
              <Route path="/editorial" element={<EditorialPage />} />
              <Route path="/list/:id" element={<ListPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/top" element={<TopUsersPage />} />
              <Route path="/critic" element={<CriticPage />} />
              <Route path="/film/:id" element={<FilmPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/me/year/:year" element={<YearReviewPage />} />
              <Route path="/year-review/:id" element={<YearReviewPublicPage />} />
              <Route path="/user/:id" element={<UserProfilePage />} />
              <Route
                path="/person/:id"
                element={(
                  <Suspense fallback={<div className="loading">Загрузка...</div>}>
                    <PersonPage />
                  </Suspense>
                )}
              />
              <Route
                path="/studio/:id"
                element={(
                  <Suspense fallback={<div className="loading">Загрузка...</div>}>
                    <StudioPage />
                  </Suspense>
                )}
              />
              {/* DECISION: 404 живёт внутри SiteLayout, чтобы у неизвестного
                  адреса была общая шапка, а не пустой каркас. Стоит последним:
                  React Router 6 выбирает самый специфичный маршрут. */}
              <Route path="*" element={<NotFoundPage />} />
            </Route>
            <Route path="/admin" element={<AdminPanel />} />
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage key="login" />} />
              <Route path="/register" element={<LoginPage key="register" initialStage="register" />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>
          </Routes>
        {/* Палитра внутри Router: открывается с любой страницы, включая
            админку и формы входа, и умеет navigate. */}
        <SearchPalette />
        </ErrorBoundary>
      </Router>
      <NotificationModal
        isOpen={notification.isOpen}
        onClose={closeNotification}
        title={notification.title}
        message={notification.message}
        type={notification.type}
      />
    </NotificationContext.Provider>
  );
}

export default App;
