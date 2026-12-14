import React from 'react';
import { BLOCK_NAMES } from '../../../../utils/constants';
import {
  BLOCK_COLORS,
  BLOCK_KEYS,
  blockAverages,
  communityValue,
  formatScore,
  formatVibe,
  getGrade,
  getVibeWord
} from '../../../../utils/scoring';
import VibeTrack from '../VibeTrack/VibeTrack';

function CommunityHint({ value }) {
  // DECISION: F1/community-hint — в тихой справке показываем среднее
  // сообщества (как в прототипе), а не количество людей. Количество остаётся
  // в счётчиках фильма и не дублирует смысл колонки.
  // F1-fix: подпись «сообщество» убрана — она повторялась у каждой колонки
  // и без неё понятно, что это среднее сообщества; смысл остаётся в aria-label.
  const text = Number.isFinite(Number(value)) && Number(value) > 0 ? formatScore(value) : '—';
  return (
    <span className="rp-community" aria-label={`Среднее сообщества: ${text}`}>
      {text}
    </span>
  );
}

function GradeBadge({ grade }) {
  if (!grade) return null;
  return (
    <span className="rp-grade" style={{ '--gc': grade.color }}>
      <span className="rp-grade__letter">{grade.letter}</span>
      <span className="rp-grade__label">{grade.label}</span>
    </span>
  );
}

/**
 * F1: панель двух баллов — вайб и технический.
 *  - full: всё из userRating (combinedScore остаётся в верхней пилюле «Ваша»);
 *  - vibe-only: техника — прочерк и явная пометка, что она не вычислена;
 *  - нет оценки: оба прочерка.
 *
 * DECISION: F1-fix — combined и technical существуют только для full.
 * Никакого `vibe × 10` и «на основе вайба»: фронт не доизобретает баллы.
 * DECISION: F1/4A — соцдоказательство выше показывает только комбинированный.
 * DECISION: F1/6A — в full трек вайба read-only: бэкенд не принимает
 * vibe-only для full (ALREADY_FULL_RATING), изменение — в модалке вместе
 * с критериями. Это отличается от прототипа, но честно по контракту API.
 * DECISION: отдельная колонка «Комбинированный» убрана: её значение уже
 * есть в пилюле «Ваша», а освободившееся место отдано двум оставшимся
 * карточкам.
 */
export default function RatingPanel({
  film,
  userRating,
  authenticated,
  coarse,
  vibe,
  savedVibe,
  onVibeInput,
  onVibeCommit,
  isSavingVibe,
  isCancellingVibe,
  vibeError,
  vibeLocked,
  onOpenCriteria,
  onShareCard,
  onRequireAuth,
  onCancelVibe
}) {
  const isFull = Boolean(userRating) && (userRating.completeness || 'full') === 'full';
  const hasVibe = Number(vibe) >= 1;
  const hasTechnical = isFull && Number(userRating?.technicalScore) > 0;

  const technical = hasTechnical ? Number(userRating.technicalScore) : null;
  const technicalGrade = getGrade(technical);
  const averages = isFull ? blockAverages(userRating?.scores) : null;

  const communityVibe = communityValue(film?.averageVibe, film?.votesCount);
  const communityTechnical = communityValue(film?.averageTechnical, film?.fullCount);

  const vibeReadOnly = isFull;
  const vibeBusy = Boolean(isSavingVibe || isCancellingVibe);
  const vibeDisabled = !authenticated || Boolean(vibeLocked) || vibeBusy;
  const vibeLabel = hasVibe ? formatVibe(vibe) : '';
  const isVibeOnly = hasVibe && !isFull;
  // Сравниваем черновик с сохранённым на сервере: пока они различаются,
  // пользователь видит кнопку сохранения и статус «не сохранено».
  const serverVibeValue = Number(savedVibe) || 0;
  const vibeDirty = hasVibe && Number(vibe) !== serverVibeValue;

  return (
    <div className="rating-panel" role="group" aria-label="Вайб и технический балл">
      {/* ── ВАЙБ ─────────────────────────────────────────────── */}
      <div className="rp-col" data-col="vibe">
        <div className="rp-col-head">
          <span className="rp-label">Вайб</span>
          <CommunityHint value={communityVibe} />
        </div>

        <div className="rp-score">
          <div className="rp-val">
            <span className={`rp-num ${hasVibe ? '' : 'is-empty'}`}>
              {hasVibe ? formatScore(vibe) : '—'}
            </span>
            <span className="rp-max">/ 10</span>
          </div>
          <span className="rp-word">{getVibeWord(vibe)}</span>
        </div>

        <VibeTrack
          value={vibe}
          coarse={coarse}
          disabled={vibeDisabled}
          readOnly={vibeReadOnly}
          onInput={onVibeInput}
        />

        {authenticated && !vibeReadOnly && (
          <p className="rp-incentive">
            {hasVibe
              ? 'Вайб учтён в подборках Кадрика.'
              : 'Одной цифры достаточно — Кадрик учтёт её в рекомендациях.'}
            {' '}15 критериев — по желанию.
          </p>
        )}

        <div className="rp-controls">
          <div className="rp-col-foot">
            {!vibeReadOnly && authenticated && (
              <button
                type="button"
                className={`rp-save ${vibeDirty ? 'is-dirty' : ''}`}
                onClick={() => onVibeCommit(vibe)}
                disabled={!vibeDirty || vibeBusy}
              >
                {isSavingVibe ? 'Сохраняем…' : 'Сохранить вайб'}
              </button>
            )}

            {/* Неавторизованному показываем только кликабельную кнопку:
                текст-дубль «войдите, чтобы оценить» из этой строки убран. */}
            {authenticated && (
              <div className="rp-foot">
                <span>
                  {vibeReadOnly
                    ? 'вайб меняется в критериях'
                    : vibeDirty
                      ? 'не сохранено'
                      : hasVibe
                        ? 'сохранено'
                        : 'выберите и сохраните'}
                </span>
                {isSavingVibe && <span className="rp-saving">сохраняем…</span>}
              </div>
            )}

            {hasVibe && !isFull && authenticated && (
              <button
                type="button"
                className="rp-link rp-cancel"
                onClick={onCancelVibe}
                disabled={vibeBusy}
              >
                {isCancellingVibe ? 'Отменяем…' : 'Отменить вайб'}
              </button>
            )}

            {!authenticated && (
              <button type="button" className="rp-link" onClick={onRequireAuth}>
                Войдите, чтобы оценить
              </button>
            )}
          </div>

          {vibeError && <p className="rp-error" role="alert">{vibeError}</p>}
        </div>
      </div>

      {/* ── ТЕХНИЧЕСКИЙ ──────────────────────────────────────── */}
      <div className="rp-col" data-col="tech">
        <div className="rp-col-head">
          <span className="rp-label">Технический</span>
          <CommunityHint value={communityTechnical} />
        </div>

        <div className="rp-score">
          <div className="rp-val">
            <span className={`rp-num ${hasTechnical || isVibeOnly ? '' : 'is-empty'}`}>
              {hasTechnical ? formatScore(technical) : (isVibeOnly ? vibeLabel : '—')}
            </span>
            <span className="rp-max">{hasTechnical ? '/ 100' : (isVibeOnly ? '/ 10' : '/ 100')}</span>
          </div>

          {!isFull && hasVibe && (
            <span className="rp-vibe-note">технический не вычислен</span>
          )}

          <GradeBadge grade={technicalGrade} />
        </div>

        {isFull && averages && (
          <div className="rp-spectrum" aria-label="Средние по блокам">
            {BLOCK_KEYS.map((key, index) => {
              const value = averages[key];
              const color = BLOCK_COLORS[key];
              const width = Number.isFinite(Number(value)) ? Math.min(100, Number(value) * 10) : 0;
              return (
                <div className="rp-spectrum__row" key={key}>
                  <span className="rp-spectrum__name">{BLOCK_NAMES[index]}</span>
                  <span className="rp-spectrum__track">
                    <span
                      className="rp-spectrum__fill" style={{
                        width: `${width}%`,
                        background: `linear-gradient(90deg, ${color.from}, ${color.to})`
                      }}
                    />
                  </span>
                  <span className="rp-spectrum__value">
                    {Number.isFinite(Number(value)) ? value.toFixed(1) : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <div className="rp-col-foot">
          {isFull ? (
            <div className="rp-actions">
              <button type="button" className="rp-cta rp-cta--link" onClick={onOpenCriteria}>
                Изменить критерии →
              </button>
              <button type="button" className="rp-cta rp-cta--link" onClick={onShareCard}>
                Карточка оценки →
              </button>
            </div>
          ) : (
            <button
              type="button" className={`rp-cta ${hasVibe ? 'rp-cta--accent' : ''}`}
              onClick={authenticated ? onOpenCriteria : onRequireAuth}
            >
              {authenticated ? 'Оценить' : 'Войти и оценить'}
            </button>
          )}

          <span className="rp-meta">15 критериев · 5 блоков</span>
        </div>
      </div>
    </div>
  );
}
