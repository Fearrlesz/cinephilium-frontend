import React from 'react';
import { Outlet } from 'react-router-dom';
import SiteBar from '../SiteBar/SiteBar';
import LoginPrompt from '../LoginPrompt/LoginPrompt';
import ScrollToTop from '../ScrollToTop/ScrollToTop';

// DECISION: общий каркас публичных страниц без фиксированной шапки и без
// подвала-карты сайта. Навигацию дают тонкая строка пути сверху (плюс «Назад»)
// и полноэкранное меню-индекс, которое открывается из этой строки. Страницы
// больше не рендерят Header сами и не тащат user через props; у auth/admin
// свои оболочки.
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
      <SiteBar />
      <Outlet />
      <LoginPrompt />
    </>
  );
}

export default SiteLayout;
