import React from 'react';
import ReactDOM from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/typography.css';
import './App.css';
import App from './App';

// DECISION: единая точка входа стилей — index.js. Порядок фиксирован:
// fonts -> tokens -> base -> typography -> App.css. App.css оставлен последним,
// чтобы унаследованные стили страниц могли переопределять базу. Импорт
// App.css перенесён из App.js, иначе порядок зависел бы от глубины графа.
// DECISION: HelmetProvider стоит выше App, чтобы <Seo /> на любой странице
// мог менять <head> и не терял состояние при переходах роутера. Документация
// react-helmet-async прямо требует один провайдер на всё приложение.
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);
