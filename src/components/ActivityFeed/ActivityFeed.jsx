import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import ActivityCard from './ActivityCard';
import { buildActivity, normalizeEvents } from './activityModel';
import { getPosterUrl } from '../../utils/posterUrl';
import './ActivityFeed.css';

const AUTOPLAY_MS = 6000;
const TRANSITION_MS = 520;
const SWIPE_MIN = 42;

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => (
    typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;

    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event) => setReduced(event.matches);

    if (query.addEventListener) query.addEventListener('change', onChange);
    else query.addListener(onChange);

    return () => {
      if (query.removeEventListener) query.removeEventListener('change', onChange);
      else query.removeListener(onChange);
    };
  }, []);

  return reduced;
}

function usePageHidden() {
  const [hidden, setHidden] = useState(() => (
    typeof document !== 'undefined' ? document.hidden : false
  ));

  useEffect(() => {
    const onVisibilityChange = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  return hidden;
}

/**
 * Лента «Последние события» как карусель-рулетка.
 *
 * Данные — тот же GET /api/events, что и раньше. Меняется только подача:
 * один слайд, шесть шаблонов, автор, действие, постер.
 *
 * Движение: новый слайд въезжает слева, текущий уходит вправо (для «назад» —
 * зеркально). Поэтому в DOM на время перехода живут две карточки, а не трек
 * из десяти: так анимация не зависит от числа событий и не «прыгает» на
 * зацикливании.
 */
function ActivityFeed({
  events,
  loading,
  feedSwitch = null,
  emptyTitle = 'Пока тихо',
  emptyText = 'Оцените фильм или добавьте его в каталог — событие появится здесь.',
  emptyLink = '/catalog',
  emptyLinkLabel = 'В каталог →'
}) {
  const cards = useMemo(() => normalizeEvents(events).map(buildActivity), [events]);
  const count = cards.length;

  const [index, setIndex] = useState(0);
  const [transition, setTransition] = useState(null);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const pageHidden = usePageHidden();
  const reducedMotion = usePrefersReducedMotion();

  const indexRef = useRef(0);
  const transitionRef = useRef(null);
  const timerRef = useRef(null);
  const touchRef = useRef(null);
  const suppressClickRef = useRef(false);
  const clickTimerRef = useRef(null);

  // Событий может стать меньше после фильтрации (например, скрыли автора):
  // индекс не должен указывать в пустоту.
  useEffect(() => {
    if (count > 0 && index > count - 1) {
      indexRef.current = count - 1;
      setIndex(count - 1);
    }
  }, [count, index]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
  }, []);

  const startTransition = useCallback((to, direction) => {
    if (count < 2 || transitionRef.current) return;

    const from = indexRef.current;
    if (to === from) return;

    const next = { from, to, direction };
    transitionRef.current = next;
    setTransition(next);

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      transitionRef.current = null;
      timerRef.current = null;
      // Пока шёл переход, лента могла укоротиться.
      const safeTo = Math.max(0, Math.min(to, count - 1));
      indexRef.current = safeTo;
      setIndex(safeTo);
      setTransition(null);
    }, reducedMotion ? 0 : TRANSITION_MS);
  }, [count, reducedMotion]);

  const go = useCallback((direction) => {
    if (count < 2) return;
    startTransition((indexRef.current + direction + count) % count, direction);
  }, [count, startTransition]);

  const jumpTo = useCallback((target) => {
    if (target === indexRef.current) return;
    startTransition(target, target > indexRef.current ? 1 : -1);
  }, [startTransition]);

  // Автопрокрутка останавливается на наведении, фокусе и скрытой вкладке.
  // Это и требование доступности (управляемая карусель), и просто удобство:
  // пользователь читает рецензию — слайд не уезжает из-под курсора.
  useEffect(() => {
    if (count < 2 || paused || transition || hovered || focused || pageHidden) return undefined;

    const id = setTimeout(() => go(1), AUTOPLAY_MS);
    return () => clearTimeout(id);
  }, [count, paused, transition, hovered, focused, pageHidden, index, go]);

  // Следующие постеры греются заранее: иначе на переходе видна вспышка
  // заглушки, пока грузится картинка.
  useEffect(() => {
    if (count < 2) return;
    [1, 2].forEach(offset => {
      const card = cards[(index + offset) % count];
      if (!card || !card.posterPath) return;
      const image = new Image();
      image.src = getPosterUrl(card.posterPath, 'w342');
    });
  }, [cards, count, index]);

  // Пауза на фокусе нужна клавиатуре, но клик мышью тоже ставит фокус
  // на кнопку — иначе автопрокрутка замолкала бы после первого клика.
  // Поэтому реагируем только на :focus-visible (клавиатурный фокус).
  const handleFocus = (event) => {
    const target = event.target;
    let keyboardFocus = true;
    try {
      keyboardFocus = !target.matches || target.matches(':focus-visible');
    } catch (error) {
      keyboardFocus = true;
    }
    if (keyboardFocus) setFocused(true);
  };
  const handleBlur = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
  };

  const handleKeyDown = (event) => {
    if (count < 2) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      go(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      go(1);
    }
  };

  const handleTouchStart = (event) => {
    const touch = event.touches[0];
    touchRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event) => {
    const start = touchRef.current;
    touchRef.current = null;
    if (!start) return;

    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    // Горизонтальный жест не должен мешать вертикальному скроллу страницы.
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) <= Math.abs(dy)) return;

    // После свайпа браузер может дослать click по ссылке под пальцем.
    // Гасим его, иначе перелистывание уводило бы на страницу фильма.
    suppressClickRef.current = true;
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    clickTimerRef.current = setTimeout(() => {
      suppressClickRef.current = false;
      clickTimerRef.current = null;
    }, 420);

    go(dx < 0 ? 1 : -1);
  };

  const safeIndex = count > 0 ? Math.min(index, count - 1) : 0;
  const activeIndex = transition ? Math.min(transition.to, count - 1) : safeIndex;
  const activeNumber = count > 0 ? activeIndex + 1 : 0;
  const disabled = count < 2 || Boolean(transition);

  let visibleCards = [];
  if (count > 0) {
    if (transition) {
      const fromIndex = Math.min(transition.from, count - 1);
      const toIndex = Math.min(transition.to, count - 1);
      visibleCards = [
        { card: cards[fromIndex], role: 'leaving', key: `leave-${fromIndex}-${cards[fromIndex].id}` },
        { card: cards[toIndex], role: 'entering', key: `enter-${toIndex}-${cards[toIndex].id}` }
      ];
    } else {
      visibleCards = [{ card: cards[safeIndex], role: 'current', key: `current-${safeIndex}-${cards[safeIndex].id}` }];
    }
  }

  return (
    <section
      className="af"
      aria-labelledby="af-title"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
    >
      <div className="af__head">
        <h2 className="af__title" id="af-title">Последние события</h2>

        {feedSwitch && <div className="af__switch">{feedSwitch}</div>}

        <div className="af__tools">
          {count > 0 && (
            <span className="af__count" aria-hidden="true">
              {String(activeNumber).padStart(2, '0')} / {String(count).padStart(2, '0')}
            </span>
          )}

          {count > 1 && (
            <div className="af__buttons">
              <button
                type="button"
                className="af__btn"
                onClick={() => go(-1)}
                disabled={disabled}
                aria-label="Предыдущее событие"
              >
                ‹
              </button>
              <button
                type="button"
                className="af__btn"
                onClick={() => go(1)}
                disabled={disabled}
                aria-label="Следующее событие"
              >
                ›
              </button>
              <button
                type="button"
                className="af__btn af__btn--pause"
                onClick={() => setPaused(value => !value)}
                aria-pressed={paused}
                aria-label={paused ? 'Продолжить показ событий' : 'Приостановить показ событий'}
              >
                {paused ? '▶' : '❚❚'}
              </button>
            </div>
          )}
        </div>
      </div>

      <div
        className="af__viewport"
        aria-busy={loading ? 'true' : undefined}
        aria-live="off"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => { touchRef.current = null; }}
        onClickCapture={(event) => {
          if (!suppressClickRef.current) return;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {loading && count === 0 && (
          <div className="af-skeleton" aria-label="Загрузка событий" role="status">
            <div className="af-skeleton__poster" />
            <div className="af-skeleton__body">
              <div className="af-skeleton__line af-skeleton__line--short" />
              <div className="af-skeleton__line af-skeleton__line--title" />
              <div className="af-skeleton__line" />
              <div className="af-skeleton__line af-skeleton__line--short" />
            </div>
          </div>
        )}

        {!loading && count === 0 && (
          <div className="af-empty">
            <div>
              <p className="af-empty__title">{emptyTitle}</p>
              <p className="af-empty__text">
                {emptyText}
              </p>
            </div>
            <Link className="af-empty__link" to={emptyLink}>{emptyLinkLabel}</Link>
          </div>
        )}

        {visibleCards.map(({ card, role, key }) => {
          const motionClass = transition
            ? (role === 'leaving'
              ? `af-card--leave-${transition.direction < 0 ? 'prev' : 'next'}`
              : `af-card--enter-${transition.direction < 0 ? 'prev' : 'next'}`)
            : '';

          return (
            <ActivityCard
              key={key}
              card={card}
              motionClass={motionClass}
              isLeaving={role === 'leaving'}
            />
          );
        })}
      </div>

      {count > 1 && (
        <div className="af__dots" role="group" aria-label="Выбор события">
          {cards.map((card, dotIndex) => (
            <button
              key={`${card.id}-${dotIndex}`}
              type="button"
              className={`af__dot${dotIndex === activeIndex ? ' is-active' : ''}`}
              onClick={() => jumpTo(dotIndex)}
              aria-label={`Событие ${dotIndex + 1} из ${count}`}
              aria-current={dotIndex === activeIndex ? 'true' : undefined}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default ActivityFeed;
