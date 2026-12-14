import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchProfileSummary } from '../../api/recommendations';
import { queryKeys } from '../../api/queryKeys';
import { BLOCK_NAMES, CRITERIA_CONFIG, GENRE_LABELS } from '../../utils/constants';
import { BLOCK_COLORS, formatDelta, formatScore } from '../../utils/scoring';
import './TasteMap.css';

const ROLE_WORDS = { director: 'режиссёр', actor: 'актёр' };

// Источники canonical-весов из resolveCanonicalWeights. Ключи приходят с
// бэкенда, человеческий текст живёт здесь.
const CANONICAL_SOURCES = {
  settings: 'весам из настроек',
  'trimmed-window': 'урезанному среднему последних полных оценок',
  'weighted-median-window': 'взвешенной медиане последних полных оценок',
  'median-all': 'медиане всех полных оценок',
  default: 'дефолтной схеме'
};

function plotLabel(preset) {
  return GENRE_LABELS[preset] || preset;
}

/**
 * «Заявляю ↔ делаю»: декларативные веса блоков (среднее по полным оценкам)
 * против canonicalWeights, с которыми реально работает движок рекомендаций.
 *
 * DECISION: не рисуем два отдельных блока — иначе пользователь сравнивает
 * числа глазами. Ряд на блок: верхняя полоса — заявляю, нижняя — делает
 * Кадрик, справа дельта в процентных пунктах.
 */
function WeightComparison({ profile }) {
  const declaredByKey = new Map((profile.declared || []).map((entry) => [entry.key, entry.weight]));
  const canonicalByKey = new Map((profile.canonical || []).map((entry) => [entry.key, entry.weight]));
  const deltaByKey = new Map((profile.delta || []).map((entry) => [entry.key, entry.delta]));
  const clampPercent = (value) => Math.max(0, Math.min(100, value || 0));

  return (
    <div className="taste-weights-section taste-dual-section">
      <div className="taste-section-head">
        <h3 className="taste-column-title">Заявляю ↔ делаю</h3>
        <span className="taste-section-note">ваши веса против тех, с которыми считает Кадрик</span>
      </div>

      <ul className="taste-dual">
        {CRITERIA_CONFIG.map((block, index) => {
          const declared = declaredByKey.get(block.key);
          const canonical = canonicalByKey.get(block.key);
          const delta = deltaByKey.get(block.key);
          const colors = BLOCK_COLORS[block.key];
          return (
            <li key={block.key} className="taste-dual-row">
              <span className="taste-dual-label">{BLOCK_NAMES[index] || block.name}</span>

              <span className="taste-dual-tracks">
                <span
                  className="taste-dual-track"
                  title={`Заявляю: ${Number.isFinite(declared) ? `${Math.round(declared)}%` : '—'}`}
                >
                  <span
                    className="taste-dual-fill taste-dual-fill--declared"
                    style={{ width: `${clampPercent(declared)}%` }}
                  />
                </span>
                <span
                  className="taste-dual-track"
                  title={`Кадрик считает: ${Number.isFinite(canonical) ? `${canonical.toFixed(1)}%` : '—'}`}
                >
                  <span
                    className="taste-dual-fill"
                    style={{ width: `${clampPercent(canonical)}%`, background: colors?.solid }}
                  />
                </span>
              </span>

              <span className="taste-dual-values">
                <span className="taste-dual-numbers">
                  {Number.isFinite(declared) ? `${Math.round(declared)}%` : '—'}
                  <span className="taste-dual-arrow" aria-hidden="true">→</span>
                  {Number.isFinite(canonical) ? `${canonical.toFixed(1)}%` : '—'}
                </span>
                {Number.isFinite(delta) && Math.abs(delta) >= 0.1 && (
                  <span className={`taste-dual-delta ${delta > 0 ? 'is-up' : 'is-down'}`}>
                    {formatDelta(delta)} п.п.
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <div className="taste-dual-legend">
        <span><i className="taste-dual-swatch taste-dual-swatch--declared" aria-hidden="true" /> заявляю</span>
        <span><i className="taste-dual-swatch" aria-hidden="true" /> Кадрик считает</span>
      </div>

      <p className={`taste-dual-meta${profile.fallback ? ' is-fallback' : ''}`}>
        {profile.fallback
          ? 'Полных оценок с корректными весами пока мало — Кадрик берёт дефолтную схему 30/25/20/15/10. Это ещё не ваш вкус.'
          : `Кадрик сводит веса по ${CANONICAL_SOURCES[profile.source] || profile.source}, уверенность ${Math.round((profile.confidence || 0) * 100)}%.`}
      </p>
    </div>
  );
}

/**
 * «Карта вкуса» — агрегаты собственных оценок, без графиков и библиотек.
 *
 * Показывается только владельцу профиля (эндпоинт авторизованный) и только
 * когда набралось достаточно оценок: на трёх фильмах «топ жанров» врёт сильнее,
 * чем молчит. До порога — честный прогресс.
 *
 * DECISION: все 15 критериев и веса блоков показываем отдельными барами —
 * это то, чего нет в обычном «среднем балле». Ключи и названия берём из
 * CRITERIA_CONFIG, а не дублируем в ответе бэкенда.
 */
function TasteMap({ enabled = true }) {
  const summaryQuery = useQuery({
    queryKey: queryKeys.profileSummary,
    queryFn: fetchProfileSummary,
    enabled,
    staleTime: 5 * 60_000,
    retry: false
  });

  const summary = summaryQuery.data;

  const criteriaByKey = useMemo(() => {
    const map = new Map();
    for (const entry of summary?.criteria || []) {
      map.set(entry.key, entry);
    }
    return map;
  }, [summary]);

  const blockByKey = useMemo(() => {
    const map = new Map();
    for (const entry of summary?.blocks || []) {
      map.set(entry.key, entry);
    }
    return map;
  }, [summary]);

  // Ошибку карты не показываем: профиль важнее, а карта — украшение.
  if (summaryQuery.isError) return null;

  if (summaryQuery.isPending) {
    return (
      <section className="taste-block" aria-label="Карта вкуса">
        <div className="taste-head">
          <h2 className="taste-title">Карта вкуса</h2>
          <span className="taste-sub">считаем по вашим оценкам</span>
        </div>
        <div className="taste-skeleton">
          <span /><span /><span />
        </div>
      </section>
    );
  }

  if (!summary) return null;

  const count = summary.ratingsCount || 0;
  const threshold = summary.minRatings || 10;

  if (count < threshold) {
    const left = summary.remainingForPersonal ?? Math.max(threshold - count, 0);
    const percent = Math.min(Math.round((count / threshold) * 100), 100);
    return (
      <section className="taste-block" aria-label="Карта вкуса">
        <div className="taste-head">
          <h2 className="taste-title">Карта вкуса</h2>
          <span className="taste-sub">персональные рекомендации — с {threshold} оценок</span>
        </div>
        <p className="taste-progress-text">
          Осталось <strong>{left}</strong>{' '}
          {left === 1 ? 'оценка' : left >= 2 && left <= 4 ? 'оценки' : 'оценок'} до персональных
          рекомендаций.
        </p>
        <div
          className="taste-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={threshold}
          aria-valuenow={count}
          aria-label={`Оценено ${count} из ${threshold}`}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
      </section>
    );
  }

  const genres = summary.genres || [];
  const people = summary.people || [];
  const decades = summary.decades || [];
  const criteriaRatings = summary.criteriaRatingsCount || 0;
  const maxGenre = Math.max(...genres.map((entry) => entry.count), 1);
  const maxPerson = Math.max(...people.map((entry) => entry.count), 1);
  const maxDecade = Math.max(...decades.map((entry) => entry.count), 1);

  const metrics = [];
  if (Number.isFinite(summary.vibeTechGap)) {
    const gap = summary.vibeTechGap;
    metrics.push({
      key: 'vibe-tech',
      label: 'вайб против техники',
      value: formatDelta(gap),
      note: gap > 0.05
        ? 'вайб чаще выше оценок по критериям'
        : gap < -0.05
          ? 'критерии чаще выше первого впечатления'
          : 'вайб и техника совпадают'
    });
  }
  if (summary.extremes?.strongest) {
    const strongest = summary.extremes.strongest;
    const config = CRITERIA_CONFIG.flatMap((block) => block.criteria).find((item) => item.key === strongest.key);
    metrics.push({
      key: 'strongest',
      label: 'сильнейший критерий',
      value: formatScore(strongest.average),
      note: config?.name || strongest.key
    });
  }
  if (summary.extremes?.weakest) {
    const weakest = summary.extremes.weakest;
    const config = CRITERIA_CONFIG.flatMap((block) => block.criteria).find((item) => item.key === weakest.key);
    metrics.push({
      key: 'weakest',
      label: 'строже всего',
      value: formatScore(weakest.average),
      note: config?.name || weakest.key
    });
  }
  if (summary.consistency) {
    metrics.push({
      key: 'consistency',
      label: 'разброс оценок',
      value: `±${formatScore(summary.consistency.stdDev)}`,
      note: `от ${formatScore(summary.consistency.min)} до ${formatScore(summary.consistency.max)}`
    });
  }
  if (summary.freshness?.recentCount > 0) {
    metrics.push({
      key: 'freshness',
      label: 'оценок за 90 дней',
      value: String(summary.freshness.recentCount),
      note: Number.isFinite(summary.freshness.drift)
        ? `сдвиг вкуса ${formatDelta(summary.freshness.drift)} к прошлому`
        : 'сравнивать пока не с чем'
    });
  }
  if (summary.vibeOnlyShare > 0) {
    metrics.push({
      key: 'vibe-share',
      label: 'только вайбом',
      value: `${Math.round(summary.vibeOnlyShare * 100)}%`,
      note: 'оценок без 15 критериев'
    });
  }

  return (
    <section className="taste-block" aria-label="Карта вкуса">
      <div className="taste-head">
        <h2 className="taste-title">Карта вкуса</h2>
        <span className="taste-sub">
          {summary.ratingsCount} {summary.ratingsCount === 1 ? 'оценка' : 'оценок'}
          {Number.isFinite(summary.averageScore) ? ` · средний балл ${summary.averageScore.toFixed(1)}` : ''}
        </span>
      </div>

      <div className="taste-criteria-section">
        <div className="taste-section-head">
          <h3 className="taste-column-title">15 критериев</h3>
          {criteriaRatings > 0 && (
            <span className="taste-section-note">
              по {criteriaRatings} {criteriaRatings === 1 ? 'полной оценке' : 'полным оценкам'}
            </span>
          )}
        </div>

        {criteriaRatings === 0 ? (
          <p className="taste-empty">
            Полных оценок пока нет. Оцените фильм по 15 критериям — и здесь появится
            профиль ваших требований: что вы прощаете, а что не готовы прощать.
          </p>
        ) : (
          <div className="taste-criteria">
            {CRITERIA_CONFIG.map((block, index) => {
              const data = blockByKey.get(block.key);
              const colors = BLOCK_COLORS[block.key];
              return (
                <div key={block.key} className="taste-crit-block">
                  <div className="taste-crit-head">
                    <span className="taste-crit-title">
                      <span className="taste-crit-dot" style={{ background: colors?.solid }} aria-hidden="true" />
                      {BLOCK_NAMES[index] || block.name}
                    </span>
                    <span className="taste-crit-block-value">
                      {Number.isFinite(data?.average) ? formatScore(data.average) : '—'}
                      {Number.isFinite(data?.weight) && (
                        <span className="taste-crit-weight">{Math.round(data.weight)}%</span>
                      )}
                    </span>
                  </div>
                  <ul className="taste-bars taste-bars-criteria">
                    {block.criteria.map((criterion) => {
                      const entry = criteriaByKey.get(criterion.key);
                      const value = Number.isFinite(entry?.average) ? entry.average : null;
                      return (
                        <li key={criterion.key} className="taste-bar-row taste-bar-row-criterion">
                          <span className="taste-bar-label" title={criterion.name}>{criterion.name}</span>
                          <span className="taste-bar-track">
                            <span
                              style={{
                                width: `${value != null ? Math.round(value * 10) : 0}%`,
                                background: colors?.solid
                              }}
                            />
                          </span>
                          <span className="taste-bar-value">{value != null ? formatScore(value) : '—'}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {summary.weightProfile ? (
        <WeightComparison profile={summary.weightProfile} />
      ) : summary.weightsCount > 0 && (
        <div className="taste-weights-section">
          <div className="taste-section-head">
            <h3 className="taste-column-title">Ваши веса блоков</h3>
            <span className="taste-section-note">так устроена ваша формула оценки</span>
          </div>
          <ul className="taste-weights">
            {CRITERIA_CONFIG.map((block, index) => {
              const data = blockByKey.get(block.key);
              if (!Number.isFinite(data?.weight)) return null;
              const colors = BLOCK_COLORS[block.key];
              return (
                <li key={block.key} className="taste-weight-row">
                  <span className="taste-weight-label">{BLOCK_NAMES[index] || block.name}</span>
                  <span className="taste-weight-track">
                    <span style={{ width: `${Math.round(data.weight)}%`, background: colors?.solid }} />
                  </span>
                  <span className="taste-weight-value">{Math.round(data.weight)}%</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {metrics.length > 0 && (
        <div className="taste-metrics-section">
          <div className="taste-section-head">
            <h3 className="taste-column-title">Только в Cinephilium</h3>
            <span className="taste-section-note">то, чего не видно по среднему баллу</span>
          </div>
          <dl className="taste-metrics">
            {metrics.map((metric) => (
              <div key={metric.key} className="taste-metric">
                <dt>{metric.label}</dt>
                <dd>{metric.value}</dd>
                <span className="taste-metric-note">{metric.note}</span>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="taste-columns">
        <div className="taste-column">
          <h3 className="taste-column-title">Жанры</h3>
          <ul className="taste-bars">
            {genres.map((entry) => (
              <li key={`genre-${entry.genre}`} className="taste-bar-row">
                <span className="taste-bar-label">{entry.genre}</span>
                <span className="taste-bar-track">
                  <span style={{ width: `${Math.round((entry.count / maxGenre) * 100)}%` }} />
                </span>
                <span className="taste-bar-value">{entry.count}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="taste-column">
          <h3 className="taste-column-title">Люди</h3>
          <ul className="taste-bars">
            {people.map((entry) => (
              <li key={`person-${entry.name}`} className="taste-bar-row">
                <span className="taste-bar-label">
                  {entry.name}
                  <span className="taste-bar-role">{ROLE_WORDS[entry.role] || entry.role}</span>
                </span>
                <span className="taste-bar-track">
                  <span style={{ width: `${Math.round((entry.count / maxPerson) * 100)}%` }} />
                </span>
                <span className="taste-bar-value">{entry.count}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="taste-column">
          <h3 className="taste-column-title">Десятилетия</h3>
          <ul className="taste-bars">
            {decades.map((entry) => (
              <li key={`decade-${entry.decade}`} className="taste-bar-row">
                <span className="taste-bar-label">{entry.label}</span>
                <span className="taste-bar-track">
                  <span style={{ width: `${Math.round((entry.count / maxDecade) * 100)}%` }} />
                </span>
                <span className="taste-bar-value">{entry.count}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {(summary.generousGenre || summary.strictGenre || summary.genrePresets?.length > 0) && (
        <p className="taste-footnote">
          {summary.generousGenre && (
            <>Щедрее всего — <strong>{summary.generousGenre.genre}</strong>{' '}
            (средняя {summary.generousGenre.averageVibe?.toFixed(1)}).</>
          )}{' '}
          {summary.strictGenre && (
            <>Строже всего — <strong>{summary.strictGenre.genre}</strong>{' '}
            (средняя {summary.strictGenre.averageVibe?.toFixed(1)}).</>
          )}{' '}
          {summary.genrePresets?.length > 0 && (
            <> Чаще всего оцениваете в пресете «{plotLabel(summary.genrePresets[0].preset)}».</>
          )}
        </p>
      )}
    </section>
  );
}

export default TasteMap;
