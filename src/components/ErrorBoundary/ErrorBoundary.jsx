import React from 'react';
import './ErrorBoundary.css';

/**
 * Ловит ошибки рендера любого экрана и показывает фолбэк вместо белого экрана.
 *
 * DECISION: классовый компонент — единственный способ поймать ошибку рендера
 * в React 18 (getDerivedStateFromError/componentDidCatch у хуков нет). Фолбэк
 * намеренно вне роутера по данным: если упал сам маршрут, любой Link может
 * упасть повторно, поэтому перезагрузка надёжнее «мягкого» перехода.
 */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    // Стек компонентов нужен в консоли: без него ошибка в проде выглядит
    // как «что-то упало», а не как конкретный экран.
    console.error('Ошибка рендера экрана:', error, errorInfo?.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="error-boundary" role="alert">
          <p className="error-boundary__code">Ошибка</p>
          <h1 className="error-boundary__title">Что-то пошло не так</h1>
          <p className="error-boundary__lead">
            Экран не смог отрисоваться. Обновите страницу — чаще всего этого достаточно.
          </p>
          <button type="button" className="error-boundary__action" onClick={this.handleReload}>
            Обновить страницу
          </button>
        </main>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
