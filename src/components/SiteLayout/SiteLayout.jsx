import React from 'react';
import { Outlet } from 'react-router-dom';
import Header from '../Header/Header';
import LoginPrompt from '../LoginPrompt/LoginPrompt';
import ScrollToTop from '../ScrollToTop/ScrollToTop';

// DECISION: одна общая шапка для всех публичных страниц. Страницы больше не
// рендерят Header сами и не тащат user через props; у auth/admin свои оболочки.
//
// F-AUTH: LoginPrompt живёт здесь, а не в App, чтобы одноразовое окно входа не
// всплывало поверх /login и админки, где оно только мешает.
//
// ScrollToTop тоже общий: поведение скролла должно быть одинаковым на всех
// страницах лейаута, включая 404.
function SiteLayout() {
  return (
    <>
      <ScrollToTop />
      <Header />
      <Outlet />
      <LoginPrompt />
    </>
  );
}

export default SiteLayout;
