import { useEffect, useRef, useState } from 'react';
import {
  POSTER_ASPECT,
  POSTER_WIDTH,
  getPosterUrlSet,
  handleImgError,
  posterColorStyle
} from '../../utils/posterUrl';
import './PosterImage.css';

/**
 * Одна карточка постера для всех мелких мест: сетки, топы, ленты, строки поиска.
 *
 * Зачем отдельный компонент:
 * - srcset/sizes выбирает размер под контейнер и DPR, а не всегда w500;
 * - width/height резервируют место до загрузки (CLS);
 * - posterColor из бэкенда красит фон, пока байты едут, вместо белой дыры;
 * - onLoad включает мягкий fade-in, repeat-загрузки из кэша не мигают.
 */
function PosterImage({
  poster,
  posterColor,
  alt,
  size = 'w500',
  sizes = '(max-width: 620px) 45vw, 200px',
  width = POSTER_WIDTH,
  height = Math.round(POSTER_WIDTH / POSTER_ASPECT),
  className = '',
  loading = 'lazy',
  priority = false,
  onError,
  ...rest
}) {
  const imgRef = useRef(null);
  const [loaded, setLoaded] = useState(false);
  const { src, srcSet } = getPosterUrlSet(poster, size);

  // Картинка могла прийти из кэша до подписки на onLoad — тогда opacity
  // осталась бы нулевой. complete проверяем после монтирования и при смене src.
  useEffect(() => {
    setLoaded(false);
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [src]);

  return (
    <img
      ref={imgRef}
      src={src}
      srcSet={srcSet || undefined}
      sizes={srcSet ? sizes : undefined}
      width={width}
      height={height}
      alt={alt}
      loading={priority ? 'eager' : loading}
      decoding="async"
      className={`poster-img${loaded ? ' is-loaded' : ''}${className ? ` ${className}` : ''}`}
      style={posterColorStyle(posterColor)}
      onLoad={() => setLoaded(true)}
      onError={onError || handleImgError}
      {...(priority ? { fetchpriority: 'high' } : null)}
      {...rest}
    />
  );
}

export default PosterImage;
