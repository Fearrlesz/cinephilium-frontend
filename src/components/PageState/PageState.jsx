import React from 'react';
import { Link } from 'react-router-dom';
import './PageState.css';

// Единое состояние «не найдено / ошибка» для справочных страниц: вместо
// пустого экрана или alert — заголовок, объяснение и один выход.
function PageState({ kicker = '404', title, text, actionLabel, actionTo, onRetry }) {
  return (
    <div className="page-state">
      {kicker && <p className="page-state-kicker">{kicker}</p>}
      <h1 className="page-state-title">{title}</h1>
      {text && <p className="page-state-text">{text}</p>}
      <div className="page-state-actions">
        {actionTo && actionLabel && (
          <Link className="page-state-link" to={actionTo}>{actionLabel}</Link>
        )}
        {onRetry && (
          <button type="button" className="page-state-link" onClick={onRetry}>
            Повторить
          </button>
        )}
      </div>
    </div>
  );
}

export default PageState;
