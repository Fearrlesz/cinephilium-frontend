import React from 'react';
import { Link } from 'react-router-dom';

export const CONFIDENCE_WORDS = {
  low: 'Кадрик сомневается',
  medium: 'Кадрик почти уверен',
  high: 'Кадрик уверен'
};

export const SHARED_WORDS = {
  director: 'режиссёр',
  writer: 'сценарист',
  composer: 'композитор',
  actor: 'актёр',
  genre: 'жанр'
};

export const formatNumber = (value, digits = 1) => (Number.isFinite(value) ? value.toFixed(digits) : '—');
export const formatPercent = (value) => (Number.isFinite(value) ? `${Math.round(value * 100)}%` : '—');

function Figure({ label, value, max, tone }) {
  const percent = Number.isFinite(value) ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={`rec-figure rec-figure--${tone}`}>
      <span className="rec-figure-label">{label}</span>
      <span className={`rec-figure-value${Number.isFinite(value) ? '' : ' is-empty'}`}>
        {formatNumber(value)}
      </span>
      <span className="rec-figure-meter" aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </span>
    </div>
  );
}

/**
 * Три прогноза Кадрика одной инфографикой: цифра + мини-шкала. Никакого
 * текста: объяснение живёт за кнопкой «Почему».
 */
export function Figures({ item }) {
  return (
    <div className="rec-figures" title="Прогноз Кадрика, а не рейтинг фильма на сайте">
      <Figure label="вайб" value={item.predictedVibe} max={10} tone="vibe" />
      <Figure label="тех" value={item.predictedTech} max={100} tone="tech" />
      <Figure label="общий" value={item.predictedCombined} max={100} tone="combined" />
      <div className="rec-confidence">
        <span className="rec-confidence-word">
          {CONFIDENCE_WORDS[item.confidenceLabel] || 'Кадрик сомневается'}
        </span>
        <span className="rec-confidence-num">{formatPercent(item.confidence)}</span>
        <span className="rec-confidence-bar" aria-hidden="true">
          <span style={{ width: formatPercent(item.confidence) }} />
        </span>
      </div>
    </div>
  );
}

/**
 * «Почему»: единственное место, где рекомендация объясняется словами.
 * Показываем только то, что реально следует из данных.
 */
export function Detail({ data, loading, error }) {
  if (loading) return <div className="rec-detail rec-detail-muted">Кадрик считает вклады…</div>;
  if (error) return <div className="rec-detail rec-detail-muted">{error}</div>;
  if (!data) return null;

  const contributions = data.contributions || {};
  const anchors = Array.isArray(data.anchors) ? data.anchors : [];
  const boosts = contributions.boosts || [];
  const penalties = contributions.penalties || [];

  return (
    <div className="rec-detail">
      <p className="rec-detail-lead">{data.explanation}</p>

      <dl className="rec-detail-grid">
        <div>
          <dt>ваша средняя</dt>
          <dd>{formatNumber(contributions.personalMean)}</dd>
        </div>
        <div>
          <dt>отклонение</dt>
          <dd>{formatNumber(contributions.residual, 2)}</dd>
        </div>
        <div>
          <dt>сжатие</dt>
          <dd>{formatNumber(contributions.shrinkage, 2)}</dd>
        </div>
        <div>
          <dt>прогноз Кадрика</dt>
          <dd>{formatNumber(contributions.predictedFromResidual)}</dd>
        </div>
      </dl>

      {anchors.length > 0 ? (
        <div className="rec-detail-block">
          <span className="rec-detail-title">На чём Кадрик построил прогноз</span>
          <ul className="rec-anchors">
            {anchors.map((anchor) => (
              <li key={anchor.filmId} className="rec-anchor">
                <Link to={`/film/${anchor.filmId}`}>{anchor.title}</Link>
                <span className="rec-anchor-year">{anchor.year || '—'}</span>
                <span className="rec-anchor-vibe">вайб {anchor.vibe}</span>
                <span className="rec-anchor-shared">
                  {(anchor.shared || [])
                    .filter((shared) => shared.kind !== 'genre')
                    .map((shared) => `${SHARED_WORDS[shared.kind] || shared.kind}: ${shared.label}`)
                    .join('; ') || 'общий жанр'}
                </span>
                <span className="rec-anchor-sim">похожесть {formatNumber(anchor.similarity, 2)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="rec-detail-muted">
          Кадрик не нашёл похожих оценок: это исследовательская позиция, а не прогноз вкуса.
        </p>
      )}

      {boosts.length > 0 && (
        <p className="rec-detail-line">
          <span className="rec-detail-title">Бусты</span>{' '}
          {boosts.map((boost) => `${boost.label} +${formatNumber(boost.value, 2)}`).join('; ')}
        </p>
      )}

      {penalties.length > 0 && (
        <p className="rec-detail-line">
          <span className="rec-detail-title">Штрафы «не моё»</span>{' '}
          {penalties
            .map((penalty) => `${penalty.title || 'скрытый фильм'} −${formatNumber(penalty.value, 2)}`)
            .join('; ')}
        </p>
      )}

      {data.weights && (
        <p className="rec-detail-line rec-detail-muted">
          Веса блоков: {Array.isArray(data.weights.values) ? data.weights.values.join(' / ') : '—'} ·
          схема «{data.weights.scheme}» · уверенность весов {formatPercent(data.weights.confidence)}
        </p>
      )}
    </div>
  );
}
