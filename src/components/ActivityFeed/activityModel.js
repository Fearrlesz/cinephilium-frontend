// Презентационная модель ленты событий.
//
// Здесь нет React: только перевод события API в то, что рисует карточка.
// Так шаблоны шести типов можно проверить обычными тестами, а ActivityCard
// остаётся тупым компонентом без ветвлений по типу события.
import { formatScore, getGrade } from '../../utils/scoring';

const TYPE_META = {
  rating:      { kicker: 'Оценка',      title: 'Фильм оценён',           cta: 'К фильму' },
  vibe:        { kicker: 'Вайб',        title: 'Вайб выставлен',          cta: 'К фильму' },
  review:      { kicker: 'Рецензия',    title: 'Новая рецензия',          cta: 'Читать рецензию' },
  comment:     { kicker: 'Комментарий', title: 'Новый комментарий',       cta: 'К обсуждению' },
  film_add:    { kicker: 'Каталог',     title: 'Фильм добавлен в каталог', cta: 'Открыть фильм' },
  achievement: { kicker: 'Достижение',  title: 'Получено достижение',     cta: 'В профиль' }
};

const FALLBACK_META = { kicker: 'Событие', title: 'Новое событие', cta: 'Открыть' };

// Столько же, сколько показывала старая лента. Карусель не должна превращаться
// в бесконечную простыню: десять слайдов — это один круг примерно за минуту.
const MAX_SLIDES = 10;

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * id из API может прийти строкой, ObjectId-подобным значением или мусором
 * вроде 'undefined'/'system' (так старый оптимистичный addEvent помечал
 * события без фильма). Для ссылок такой id бесполезен.
 */
export function isUsableId(value) {
  if (value === null || value === undefined) return false;
  const id = String(value).trim();
  return id !== ''
    && id !== 'undefined'
    && id !== 'null'
    && id !== 'system'
    && id !== '[object Object]';
}

function achievementsOf(event) {
  const raw = event && event.metadata && event.metadata.achievements;
  if (!Array.isArray(raw)) return [];
  return raw.map(clean).filter(Boolean);
}

/**
 * Оставляет те же события, что и раньше, но убирает служебную пару
 * «вайб → полная оценка»: при апгрейде оценки бэкенд создаёт второе событие
 * с тем же contentId, и в карусели они шли бы подряд как два разных поступка.
 * Показываем более позднее и полное — rating.
 */
export function normalizeEvents(events) {
  if (!Array.isArray(events)) return [];

  const ratedContentIds = new Set(
    events
      .filter(event => event && event.type === 'rating' && isUsableId(event.contentId))
      .map(event => String(event.contentId))
  );

  return events
    .filter(event => event && !(
      event.type === 'vibe'
      && isUsableId(event.contentId)
      && ratedContentIds.has(String(event.contentId))
    ))
    .slice(0, MAX_SLIDES);
}

/**
 * Собирает всё, что нужно карточке: подпись автора, шаблон типа, метрику,
 * ссылки и постер. Нейтральные формулировки выбраны сознательно: в профиле
 * нет пола, а «оценил(а)» в интерфейсе выглядит как баг.
 */
export function buildActivity(event) {
  const source = event || {};
  const type = TYPE_META[source.type] ? source.type : 'unknown';
  const meta = TYPE_META[type] || FALLBACK_META;

  const nickname = clean(source.user) || 'Кто-то';
  const userId = isUsableId(source.userId) ? String(source.userId) : null;
  const profileHref = userId ? `/user/${userId}` : null;

  const filmId = isUsableId(source.filmId) ? String(source.filmId) : null;
  const filmHref = filmId ? `/film/${filmId}` : null;
  // У достижения Event.film — служебная подпись «Новое достижение!», а не фильм.
  const filmTitle = type === 'achievement' ? '' : clean(source.film);
  const yearNumber = Number(source.filmYear);
  const year = Number.isFinite(yearNumber) && yearNumber > 0 ? yearNumber : null;

  const achievements = achievementsOf(source);
  const reviewTitle = clean(source.reviewTitle);
  const commentExcerpt = clean(source.commentExcerpt);

  let title = meta.title;
  if (type === 'review' && reviewTitle) title = `«${reviewTitle}»`;
  if (type === 'comment' && commentExcerpt) title = `«${commentExcerpt}»`;

  let metric = null;
  if (type === 'rating') {
    const value = Number(source.score);
    // score = 0 на бэкенде означает «не вычислено», а не нулевую оценку.
    if (Number.isFinite(value) && value > 0) {
      metric = { kind: 'rating', value: formatScore(value), grade: getGrade(value) };
    }
  } else if (type === 'vibe') {
    const value = Number(source.metadata && source.metadata.vibe !== undefined
      ? source.metadata.vibe
      : source.score);
    if (Number.isFinite(value) && value > 0) {
      metric = { kind: 'vibe', value: String(Math.round(value)), unit: '/10' };
    }
  }

  const note = type === 'achievement'
    ? achievements.slice(0, 2).join(' · ') + (achievements.length > 2 ? ` +${achievements.length - 2}` : '')
    : '';

  const href = type === 'achievement' ? profileHref : filmHref;
  const ctaHref = type === 'achievement' ? profileHref : filmHref;

  return {
    id: String(source._id || source.contentId || `${type}-${source.createdAt || source.time || nickname}`),
    type,
    kicker: meta.kicker,
    title,
    cta: meta.cta,
    href,
    ctaHref,
    actor: {
      nickname,
      userId,
      profileHref,
      avatar: clean(source.userAvatar),
      initial: nickname.charAt(0).toUpperCase() || '?'
    },
    filmId,
    filmHref,
    filmTitle,
    year,
    posterPath: clean(source.filmPosterPath),
    // Печать «Достижение» — только у достижений. Событие без фильма
    // (legacy-запись или удалённый фильм) должно получить обычную заглушку
    // постера, а не чужой смысл.
    posterKind: type === 'achievement' ? 'seal' : 'film',
    metric,
    flag: type === 'review' && source.reviewIsSpoiler ? 'Спойлер' : '',
    note,
    time: clean(source.time) || 'только что',
    createdAt: source.createdAt || null,
    slideLabel: `${nickname}: ${title}${filmTitle ? `, ${filmTitle}` : ''}`
  };
}

export { TYPE_META };
