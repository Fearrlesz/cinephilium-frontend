import React from 'react';
import { Link } from 'react-router-dom';
import Seo from '../../components/Seo/Seo';
import './NotFoundPage.css';

/**
 * Страница 404 внутри общего лейаута: с шапкой и футером, а не пустым каркасом.
 * Раньше неизвестный адрес не совпадал ни с одним Route и на экране оставалась
 * только шапка.
 */
function NotFoundPage() {
  return (
    <main className="container notfound-page">
      <Seo
        title="Такой страницы нет"
        description="Страница не найдена на Cinephilium: возможно, адрес устарел или в ссылке опечатка."
        noindex
      />
      <p className="notfound-code">404</p>
      <h1 className="notfound-title">Такой страницы нет</h1>
      <p className="notfound-lead">
        Возможно, адрес устарел или в ссылке опечатка. Начните с каталога — там весь архив
        фильмов и оценок сообщества.
      </p>
      <div className="notfound-actions">
        <Link className="notfound-link notfound-link--primary" to="/catalog">
          Каталог
        </Link>
        <Link className="notfound-link" to="/">
          На главную
        </Link>
      </div>
    </main>
  );
}

export default NotFoundPage;
