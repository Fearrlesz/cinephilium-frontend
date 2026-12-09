import { useEffect } from 'react';

// Шаблон вкладки для всех страниц. Бренд добавляется здесь, а не в каждой
// странице: иначе половина вкладок окажется без « — Cinephilium».
const BRAND = 'Cinephilium';
const DEFAULT_DESCRIPTION =
  'Cinephilium — сообщество честного кино: 15 критериев оценки, вайб-оценка, рецензии и топы фильмов.';

/**
 * Ставит document.title и meta[name=description] для текущей страницы.
 *
 * DECISION: теги меняются из React-эффекта, а не через react-helmet.
 * Приложение не рендерится на сервере, а ради двух тегов тянуть зависимость
 * незачем. Шаблон заголовка один — «<Название> — Cinephilium»; если название
 * уже содержит бренд (главная), второй раз он не дописывается.
 */
export default function useDocumentTitle(title, description = DEFAULT_DESCRIPTION) {
  useEffect(() => {
    if (!title) {
      document.title = BRAND;
    } else {
      document.title = title.includes(BRAND) ? title : `${title} — ${BRAND}`;
    }

    let meta = document.querySelector('meta[name="description"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'description');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', description);
  }, [title, description]);
}
