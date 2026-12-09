import { useEffect } from 'react';

/**
 * Кладёт в <head> preload для картинки, которая станет LCP-элементом
 * (например, бэкдроп страницы фильма). Без этого браузер узнаёт о картинке
 * только после гидрации React и стартует её загрузку позже остальных ресурсов.
 *
 * Хук идемпотентен: на каждый вызов создаётся свой <link>, при размонтировании
 * он удаляется, чтобы при переходе между фильмами не плодить подсказки.
 */
export default function usePreloadImage({ href, srcSet, sizes, type } = {}) {
  useEffect(() => {
    if (!href && !srcSet) return undefined;

    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.setAttribute('fetchpriority', 'high');
    if (href) link.href = href;
    if (srcSet) link.setAttribute('imagesrcset', srcSet);
    if (sizes) link.setAttribute('imagesizes', sizes);
    if (type) link.type = type;

    document.head.appendChild(link);
    return () => {
      link.remove();
    };
  }, [href, srcSet, sizes, type]);
}
