import React, { useEffect, useState } from 'react';
import { getPosterUrl } from '../../utils/posterUrl';
import './PersonAvatar.css';

// Аватар персоны: TMDB profilePath через уже существующий posterUrl
// (второй парсер путей не нужен), а при отсутствии фото — инициалы.
// Фото декоративно: имя всегда стоит рядом текстом, поэтому alt пустой.
function initialsOf(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return words.slice(0, 2).map(word => word[0].toUpperCase()).join('');
}

function PersonAvatar({ path, name, size = 48, className = '' }) {
  const [failed, setFailed] = useState(false);
  const dimension = { width: size, height: size };
  const classes = `p-avatar${className ? ` ${className}` : ''}`;

  // При переходе на другую персону тот же компонент переиспользуется,
  // поэтому сбрасываем ошибку загрузки: иначе валидное фото осталось бы скрытым.
  useEffect(() => { setFailed(false); }, [path]);

  if (!path || failed) {
    return (
      <span
        className={`${classes} p-avatar--initials`}
        style={{ ...dimension, fontSize: Math.max(10, Math.round(size / 3.2)) }}
        aria-hidden="true"
      >
        {initialsOf(name)}
      </span>
    );
  }

  return (
    <img
      className={classes}
      src={getPosterUrl(path, 'w185')}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      style={dimension}
      onError={() => setFailed(true)}
    />
  );
}

export default PersonAvatar;
