// ============================================================
// CREDITS — нормализация титров фильма
// ============================================================
// Бэкенд B-FILM отдаёт credits массивом объектов, но старые фильмы
// (и легаси-поля director/actors) содержат СТРОКИ. Нормализатор один
// на всё приложение: страница фильма, карточки персон, поиск.
// Возвращаем always-объект, чтобы рендер не падал на typeof === 'object'.

const ORDER_FALLBACK = 9999;

function toTrimmedString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function toId(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object' && value.toString) {
    const text = value.toString();
    return text && text !== '[object Object]' ? text : null;
  }
  return String(value);
}

/**
 * Строка "Лана Вачовски" или объект credit → { id, name, profilePath, ... }.
 * id — personId (после P8) или tmdbPersonId (до P8): оба дают рабочий
 * /person/:id, поэтому выбор не зависит от того, заполнен ли справочник.
 */
export function normalizeCredit(value) {
  if (!value) return null;

  if (typeof value === 'string') {
    const name = value.trim();
    if (!name) return null;
    return {
      id: null,
      name,
      profilePath: '',
      character: '',
      job: '',
      department: '',
      order: null,
      creditType: null
    };
  }

  if (typeof value !== 'object') return null;

  const name = toTrimmedString(value.name);
  if (!name) return null;

  const order = Number(value.order);

  return {
    id: toId(value.personId) || toId(value.tmdbPersonId) || toId(value._id) || toId(value.id),
    name,
    profilePath: toTrimmedString(value.profilePath),
    character: toTrimmedString(value.character),
    job: toTrimmedString(value.job),
    department: toTrimmedString(value.department),
    order: Number.isFinite(order) ? order : null,
    creditType: value.creditType === 'crew' || value.creditType === 'cast' ? value.creditType : null
  };
}

export function normalizeCredits(list) {
  if (!Array.isArray(list)) return [];
  return list.map(normalizeCredit).filter(Boolean);
}

/**
 * Делит credits на cast/crew. Тип берём из creditType; если его нет
 * (старые записи), crew определяем по наличию job — у актёра job пустой,
 * а character, наоборот, есть только у актёра.
 */
export function splitCredits(list) {
  const cast = [];
  const crew = [];

  normalizeCredits(list).forEach(credit => {
    const isCrew = credit.creditType
      ? credit.creditType === 'crew'
      : Boolean(credit.job) && !credit.character;
    (isCrew ? crew : cast).push(credit);
  });

  cast.sort((a, b) => (a.order ?? ORDER_FALLBACK) - (b.order ?? ORDER_FALLBACK));
  return { cast, crew };
}

const DEPARTMENT_LABELS = {
  Acting: 'Актёры',
  Art: 'Художественный отдел',
  Camera: 'Камера',
  'Costume & Make-Up': 'Костюмы и грим',
  Crew: 'Группа',
  Directing: 'Режиссура',
  Editing: 'Монтаж',
  Lighting: 'Свет',
  Production: 'Продюсирование',
  Sound: 'Звук',
  'Visual Effects': 'Визуальные эффекты',
  Writing: 'Сценарий'
};

const JOB_LABELS = {
  Director: 'Режиссёр',
  Writer: 'Сценарист',
  Screenplay: 'Сценарий',
  Story: 'Сюжет',
  Producer: 'Продюсер',
  'Executive Producer': 'Исполнительный продюсер',
  'Original Music Composer': 'Композитор',
  'Director of Photography': 'Оператор',
  Editor: 'Монтажёр',
  Casting: 'Кастинг',
  'Production Design': 'Художник-постановщик',
  'Costume Design': 'Художник по костюмам',
  'Makeup Artist': 'Гримёр'
};

export function departmentLabel(department) {
  if (!department) return 'Группа';
  return DEPARTMENT_LABELS[department] || department;
}

export function jobLabel(job) {
  if (!job) return '';
  return JOB_LABELS[job] || job;
}

/**
 * Группирует crew по department, сохраняя порядок первого появления отдела
 * и порядок людей внутри отдела. Отдел без названия не теряется — он
 * попадает в «Группа», иначе часть титров просто исчезла бы.
 */
export function groupCrewByDepartment(crew) {
  const groups = [];
  const index = new Map();

  crew.forEach(credit => {
    const key = credit.department || '';
    if (!index.has(key)) {
      index.set(key, groups.length);
      groups.push({ key, label: departmentLabel(key), credits: [] });
    }
    groups[index.get(key)].credits.push(credit);
  });

  return groups;
}

/** Студия: имя + логотип, ссылка на /studio/:id (studioId после P8, tmdbId до). */
export function normalizeStudio(value) {
  if (!value) return null;

  if (typeof value === 'string') {
    const name = value.trim();
    return name ? { id: null, name, logoPath: '', country: '' } : null;
  }

  if (typeof value !== 'object') return null;

  const name = toTrimmedString(value.name);
  if (!name) return null;

  return {
    id: toId(value.studioId) || toId(value.tmdbId) || toId(value._id) || toId(value.id),
    name,
    logoPath: toTrimmedString(value.logoPath),
    country: toTrimmedString(value.country)
  };
}

export function normalizeStudios(list) {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set();
  const seenNames = new Set();

  return list.map(normalizeStudio).filter(studio => {
    if (!studio) return false;

    const nameKey = studio.name.toLowerCase();
    if (seenNames.has(nameKey)) return false;
    if (studio.id && seenIds.has(studio.id)) return false;

    seenNames.add(nameKey);
    if (studio.id) seenIds.add(studio.id);
    return true;
  });
}
