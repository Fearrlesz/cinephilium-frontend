import React from 'react';
import useModal from '../../hooks/useModal';
import { CRITERIA_CONFIG, GENRE_LABELS } from '../../utils/constants';
import { formatVibe } from '../../utils/scoring';

function RatingDetailsModal({ rating, onClose }) {
  const modalRef = useModal(onClose, Boolean(rating));
  if (!rating) return null;

  const isVibeOnly = rating.completeness === 'vibe';

  const weights = rating.blockWeights || {
    scenario: 30, characters: 25, visual: 20, sound: 15, style: 10
  };
  const weightValues = [
    weights.scenario, weights.characters, weights.visual,
    weights.sound, weights.style
  ];

  const score = value => (
    Number.isFinite(Number(value)) && Number(value) > 0
      ? Number(value).toFixed(1)
      : '—'
  );

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ratingDetailsTitle"
        onClick={event => event.stopPropagation()}
      >
        <button className="modal-close" onClick={onClose} aria-label="Закрыть">×</button>

        <div className="modal-header">
          <h2 id="ratingDetailsTitle">{rating.film?.title || rating.filmId?.title || 'Фильм'}</h2>

          <div className="modal-scores">
            <div className="modal-score-item">
              <label>Технический</label>
              <span>{score(rating.technicalScore)}</span>
            </div>
            <div className="modal-score-item">
              <label>Вайб</label>
              <span>{rating.vibe || '—'}</span>
            </div>
            <div className="modal-score-item">
              <label>Комбинированный</label>
              <span>{score(rating.combinedScore)}</span>
            </div>
          </div>

          {isVibeOnly && (
            <p className="modal-sub">
              {formatVibe(rating.vibe)} / 10 · технический и комбинированный не вычислены
            </p>
          )}

          <p className="modal-user">{rating.userId?.nickname || rating.userName || 'Пользователь'}</p>

          {rating.genrePreset && (
            <p>Жанровые веса: <strong>{GENRE_LABELS[rating.genrePreset] || rating.genrePreset}</strong></p>
          )}

          {!isVibeOnly && (
            <div className="modal-weights">
              <h4>Веса блоков</h4>
              {['Сценарий', 'Персонажи', 'Визуал', 'Звук', 'Стиль'].map((name, i) => (
                <div key={name} className="modal-weight-item">
                  <span>{name}</span>
                  <span>{weightValues[i] || 0}%</span>
                </div>
              ))}
            </div>
          )}

          {rating.textReview && (
            <div className="modal-review">
              <p>{rating.textReview}</p>
            </div>
          )}
        </div>

        {!isVibeOnly && (
          <div className="modal-criteria-blocks">
            {CRITERIA_CONFIG.map(block => (
              <div key={block.key} className="modal-criteria-block">
                <h4>{block.name}</h4>
                {block.criteria.map(crit => (
                  <div key={crit.key} className="modal-criterion">
                    <span title={crit.hint}>{crit.name}</span>
                    <span className="modal-criterion-score">
                      {rating.scores?.[block.key]?.[crit.key] ?? '—'} / 10
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default RatingDetailsModal;
