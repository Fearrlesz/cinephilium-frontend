import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../../../../api/client';
import { queryKeys } from '../../../../api/queryKeys';
import { getErrorMessage } from '../../../../utils/apiError';
import { openLoginPrompt } from '../../../../utils/authPrompt';
import { CRITERIA_CONFIG } from '../../../../utils/constants';
import {
  BLOCK_COLORS,
  formatDelta,
  formatScore,
  getGrade,
  getVibeWord
} from '../../../../utils/scoring';
import useModal from '../../../../hooks/useModal';
import './TasteDuel.css';

const BLOCK_LABELS = {
  scenario: 'Сюжет',
  characters: 'Персонажи',
  visual: 'Визуал',
  sound: 'Звук',
  style: 'Стиль'
};

const CRITERIA_NAMES = CRITERIA_CONFIG.reduce((acc, block) => {
  block.criteria.forEach(criterion => {
    acc[`${block.key}.${criterion.key}`] = criterion.name;
  });
  return acc;
}, {});

function num(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function userKey(user) {
  return String(user?._id || user?.id || '');
}

function initialOf(nickname) {
  const clean = String(nickname || '').trim();
  return (clean.match(/[A-Za-zА-Яа-яЁё0-9]/) || ['?'])[0].toUpperCase();
}

function ratingIsFull(rating) {
  return Boolean(rating) && (rating.completeness || 'full') === 'full';
}

function sideModel(side, { fallbackName, isViewer = false } = {}) {
  const user = side?.user || {};
  const nickname = user.nickname || fallbackName;
  const rating = side?.rating || null;
  const isFull = ratingIsFull(rating);
  const vibe = num(rating?.vibe);
  const technical = isFull && Number(rating?.technicalScore) > 0
    ? Number(rating.technicalScore)
    : null;
  const combined = isFull && Number(rating?.combinedScore) > 0
    ? Number(rating.combinedScore)
    : null;
  return {
    nickname,
    initial: initialOf(nickname),
    isViewer,
    isFull,
    vibe,
    technical,
    combined,
    // Комбинированный балл — 10..100, вайб — 1..10: шкалу не подменяем.
    score: combined !== null ? combined : vibe,
    scoreMax: combined !== null ? 100 : 10,
    grade: combined !== null ? getGrade(combined) : null
  };
}

function leaderModel(comparison) {
  const leader = comparison?.leader || { side: 'tie', diff: 0, basis: 'vibe' };
  if (leader.side === 'tie') {
    return { side: 'tie', text: 'Вровень', color: 'var(--ink-soft)' };
  }
  const diff = Number(leader.diff);
  return {
    side: leader.side,
    text: `Выше на ${formatScore(Math.abs(diff))}`,
    color: leader.side === 'a' ? 'var(--cyan-bright)' : 'var(--pink)'
  };
}

function deltaColor(winner) {
  if (winner === 'a') return 'var(--cyan-bright)';
  if (winner === 'b') return 'var(--pink)';
  return 'var(--ink-faint)';
}

function InitialsAvatar({ nickname, color }) {
  return (
    <span className="duel-avatar" style={{ '--side-color': color }} aria-hidden="true">
      {initialOf(nickname)}
    </span>
  );
}

function DuelSide({ side, align, color, comparisonBasis, hasBothFull }) {
  const scoreText = side.score !== null ? formatScore(side.score) : '—';

  const subParts = [];
  if (side.vibe !== null) {
    subParts.push({ text: `вайб ${formatScore(side.vibe)}`, color: 'var(--ink-muted)' });
  }
  if (hasBothFull && side.technical !== null) {
    subParts.push({ text: `техника ${formatScore(side.technical)}`, color: 'var(--ink-muted)' });
  }
  if (side.grade) {
    subParts.push({ text: `грейд ${side.grade.letter}`, color: side.grade.color });
  } else if (comparisonBasis === 'vibe' && side.vibe !== null) {
    subParts.push({ text: getVibeWord(side.vibe), color: 'var(--ink-muted)' });
  }

  return (
    <div className={`duel-side duel-side--${align}`} style={{ '--side-color': color }}>
      <div className="duel-side__head">
        <InitialsAvatar nickname={side.nickname} color={color} />
        <div className="duel-side__identity">
          <span className="duel-side__name">{side.nickname}</span>
          <span className="duel-side__kind">
            {side.isViewer ? 'вы' : 'соперник'}
            {side.isFull ? '' : ' · только вайб'}
          </span>
        </div>
      </div>

      <div className="duel-side__score">
        <span className="duel-side__num">{scoreText}</span>
        <span className="duel-side__max">/ {side.scoreMax}</span>
      </div>

      <div className="duel-side__sub">
        {subParts.map((part, index) => (
          <React.Fragment key={part.text}>
            {index > 0 && <span className="duel-side__dot">·</span>}
            <span style={{ color: part.color }}>{part.text}</span>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function AgreementRing({ value }) {
  const safe = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const progress = (safe / 100) * circumference;

  return (
    <div className="duel-ring">
      <svg width="128" height="128" viewBox="0 0 128 128" aria-hidden="true">
        <defs>
          <linearGradient id="taste-duel-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7dd9e3" />
            <stop offset="100%" stopColor="#d68aa6" />
          </linearGradient>
        </defs>
        <circle
          cx="64"
          cy="64"
          r="59"
          fill="none"
          stroke="rgba(240, 235, 228, 0.10)"
          strokeWidth="1"
          strokeDasharray="1 6"
        />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          stroke="rgba(240, 235, 228, 0.11)"
          strokeWidth="7"
        />
        {safe > 0 && (
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke="url(#taste-duel-ring)"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={`${progress} ${circumference}`}
            transform="rotate(-90 64 64)"
          />
        )}
      </svg>
      <div className="duel-ring__center">
        <span className="duel-ring__value">{safe}%</span>
        <span className="duel-ring__label">совпадение</span>
      </div>
    </div>
  );
}

function AxisRow({ label, axis, scale }) {
  const a = num(axis?.a);
  const b = num(axis?.b);
  const width = value => {
    if (value === null) return 0;
    return Math.max(0, Math.min(100, (Math.max(0, Math.min(scale, value)) / scale) * 100));
  };

  return (
    <div className="duel-axis">
      <div className="duel-axis__head">
        <span className="duel-axis__label">{label}</span>
        <span className="duel-axis__delta" style={{ color: deltaColor(axis?.winner) }}>
          {formatDelta(axis?.diff)}
        </span>
      </div>
      <div className="duel-axis__row">
        <span className="duel-axis__side duel-axis__side--a">A</span>
        <span className="duel-axis__track">
          <span
            className="duel-axis__fill duel-axis__fill--a"
            style={{ width: `${width(a)}%` }}
          />
        </span>
        <span className="duel-axis__val duel-axis__val--a">{a === null ? '—' : formatScore(a)}</span>
      </div>
      <div className="duel-axis__row">
        <span className="duel-axis__side duel-axis__side--b">B</span>
        <span className="duel-axis__track">
          <span
            className="duel-axis__fill duel-axis__fill--b"
            style={{ width: `${width(b)}%` }}
          />
        </span>
        <span className="duel-axis__val duel-axis__val--b">{b === null ? '—' : formatScore(b)}</span>
      </div>
    </div>
  );
}

function VibeScale({ axis }) {
  const a = Math.max(1, Math.min(10, Number(axis?.a) || 1));
  const b = Math.max(1, Math.min(10, Number(axis?.b) || 1));
  const position = value => `${((value - 1) / 9) * 100}%`;
  const ticks = Array.from({ length: 10 }, (_, index) => index + 1);

  return (
    <div className="duel-vibe" role="img" aria-label={`Вайб: вы ${formatScore(axis?.a)}, соперник ${formatScore(axis?.b)}`}>
      <div className="duel-vibe__scale">
        <span className="duel-vibe__track" />
        {ticks.map(tick => (
          <React.Fragment key={tick}>
            <span className="duel-vibe__tick" style={{ left: position(tick) }} />
            <span className="duel-vibe__tick-label" style={{ left: position(tick) }}>{tick}</span>
          </React.Fragment>
        ))}
        <span
          className="duel-vibe__marker duel-vibe__marker--a"
          style={{ left: position(a) }}
        >
          <b>{formatScore(a)}</b>
          <i />
        </span>
        <span
          className="duel-vibe__marker duel-vibe__marker--b"
          style={{ left: position(b) }}
        >
          <b>{formatScore(b)}</b>
          <i />
        </span>
      </div>
    </div>
  );
}

function BlockCard({ block, label }) {
  const valueA = num(block.a);
  const valueB = num(block.b);
  const color = BLOCK_COLORS[block.key]?.solid || 'var(--ink-muted)';
  const width = value => {
    if (value === null) return '0%';
    return `${Math.max(2, Math.min(100, (value / 10) * 100))}%`;
  };

  return (
    <div className="duel-block">
      <div className="duel-block__head">
        <span className="duel-block__dot" style={{ backgroundColor: color }} />
        <span className="duel-block__label">{label}</span>
        <span className="duel-block__delta" style={{ color: deltaColor(block.winner) }}>
          {formatDelta(block.diff)}
        </span>
      </div>
      <div className="duel-block__row">
        <span className="duel-block__track">
          <span className="duel-block__fill duel-block__fill--a" style={{ width: width(valueA) }} />
        </span>
        <span className="duel-block__val duel-block__val--a">
          {valueA === null ? '—' : formatScore(valueA)}
        </span>
      </div>
      <div className="duel-block__row">
        <span className="duel-block__track">
          <span className="duel-block__fill duel-block__fill--b" style={{ width: width(valueB) }} />
        </span>
        <span className="duel-block__val duel-block__val--b">
          {valueB === null ? '—' : formatScore(valueB)}
        </span>
      </div>
    </div>
  );
}

function CriteriaDetails({ criteria, blocks }) {
  const groups = useMemo(() => {
    const byBlock = new Map();
    criteria.forEach(item => {
      if (!byBlock.has(item.block)) byBlock.set(item.block, []);
      byBlock.get(item.block).push(item);
    });
    return Array.from(byBlock.entries()).map(([blockKey, items]) => ({
      blockKey,
      label: BLOCK_LABELS[blockKey] || blocks?.find(block => block.key === blockKey)?.label || blockKey,
      items
    }));
  }, [criteria, blocks]);

  return (
    <div className="duel-criteria__grid">
      {groups.map(group => (
        <div className="duel-criteria__group" key={group.blockKey}>
          <div className="duel-criteria__group-title">
            <span
              className="duel-block__dot"
              style={{ backgroundColor: BLOCK_COLORS[group.blockKey]?.solid || 'var(--ink-muted)' }}
            />
            {group.label}
          </div>
          {group.items.map(item => (
            <div className="duel-criteria__row" key={`${item.block}.${item.key}`}>
              <span className="duel-criteria__name">
                {CRITERIA_NAMES[`${item.block}.${item.key}`] || item.key}
              </span>
              <span className="duel-criteria__vals">
                <b className="duel-criteria__a">{formatScore(item.a)}</b>
                <i>/</i>
                <b className="duel-criteria__b">{formatScore(item.b)}</b>
              </span>
              <span className="duel-criteria__delta" style={{ color: deltaColor(item.winner) }}>
                {formatDelta(item.diff)}
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function DuelShareModal({ cardUrl, filmId, title, onClose }) {
  const modalRef = useModal(onClose, true);
  const [imageState, setImageState] = useState({ status: 'loading' });
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const fileName = `cinephilium-duel-${String(filmId || 'film').slice(-6)}.png`;

  const copyLink = async () => {
    const link = typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
      } else {
        const helper = document.createElement('textarea');
        helper.value = link;
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        helper.remove();
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const downloadCard = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const response = await fetch(cardUrl);
      if (!response.ok) throw new Error('Не удалось получить карточку');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      // Кросс-доменный fetch мог не пройти из-за CORS/прокси — не оставляем
      // пользователя без PNG: открываем карточку в новой вкладке.
      window.open(cardUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="modal-overlay taste-duel-share" onClick={() => onClose?.()}>
      <div
        className="modal-content taste-duel-share__modal"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="duelShareTitle"
        tabIndex={-1}
        onClick={event => event.stopPropagation()}
      >
        <div className="taste-duel-share__head">
          <p className="taste-duel-share__kicker">Дуэль вкусов</p>
          <h2 className="taste-duel-share__title" id="duelShareTitle">Карточка для шаринга</h2>
          <p className="taste-duel-share__sub">
            Широкая PNG-инфографика 1200×630: оценки, совпадение и профиль по блокам. Сохраните и покажите в чате.
          </p>
        </div>

        <div className="taste-duel-share__body">
          <div className="taste-duel-share__frame">
            {imageState.status !== 'error' ? (
              <img
                src={cardUrl}
                alt={`Карточка дуэли вкусов по фильму «${title || ''}»`}
                onLoad={() => setImageState({ status: 'ready' })}
                onError={() => setImageState({ status: 'error' })}
                style={{ opacity: imageState.status === 'ready' ? 1 : 0 }}
              />
            ) : null}
            {imageState.status === 'loading' && (
              <div className="taste-duel-share__skeleton">Собираем карточку…</div>
            )}
            {imageState.status === 'error' && (
              <div className="taste-duel-share__skeleton" role="alert">
                Не удалось загрузить карточку.{' '}
                <a href={cardUrl} target="_blank" rel="noreferrer">Открыть в новой вкладке</a>
              </div>
            )}
          </div>
        </div>

        <div className="taste-duel-share__foot">
          <button type="button" className="duel-btn duel-btn--ghost" onClick={() => onClose?.()}>
            Закрыть
          </button>
          <button type="button" className="duel-btn duel-btn--ghost" onClick={copyLink}>
            {copied ? 'Ссылка скопирована' : 'Скопировать ссылку'}
          </button>
          <button
            type="button"
            className="duel-btn duel-btn--primary"
            onClick={downloadCard}
            disabled={downloading}
          >
            {downloading ? 'Скачиваем…' : 'Скачать PNG'}
          </button>
        </div>
      </div>
    </div>
  );
}

function DuelTeaser({ title, text, actionLabel, onAction }) {
  return (
    <section className="taste-duel taste-duel--teaser" aria-labelledby="taste-duel-teaser-title">
      <div className="taste-duel__teaser-copy">
        <p className="taste-duel__kicker">Дуэль вкусов</p>
        <h2 className="taste-duel__title" id="taste-duel-teaser-title">{title}</h2>
        <p className="taste-duel__text">{text}</p>
      </div>
      <button type="button" className="duel-btn duel-btn--primary" onClick={onAction}>
        {actionLabel}
      </button>
    </section>
  );
}

/**
 * «Дуэль вкусов» на странице фильма: сравнение оценки зрителя (`a`) с оценкой
 * другого пользователя (`b`) на том же фильме.
 *
 * Сравнение — это персональная механика: бэкенд сравнивает владельца токена с
 * выбранным `:userId`, поэтому секция открывается, только когда зритель вошёл
 * и уже оценил фильм. До этого показываем компактный призыв (войти/оценить),
 * а не пустую карточку.
 */
export default function TasteDuel({
  film,
  currentUser,
  userRating,
  filmUsers = [],
  onRate
}) {
  const [selectedOpponentId, setSelectedOpponentId] = useState('');
  const [criteriaOpen, setCriteriaOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const filmId = film?._id;
  const viewerId = userKey(currentUser);

  const opponents = useMemo(() => {
    const seen = new Set();
    return (filmUsers || [])
      .filter(item => {
        const id = userKey(item?.user);
        if (!id || id === viewerId || seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .sort((left, right) => {
        const leftFull = ratingIsFull(left.rating) ? 0 : 1;
        const rightFull = ratingIsFull(right.rating) ? 0 : 1;
        return leftFull - rightFull;
      });
  }, [filmUsers, viewerId]);

  const defaultOpponent = opponents[0] || null;
  const opponent = opponents.find(item => userKey(item.user) === selectedOpponentId) || defaultOpponent;
  const opponentId = userKey(opponent?.user);

  const canCompare = Boolean(currentUser && userRating && opponentId && filmId);

  const duelQuery = useQuery({
    queryKey: [
      ...queryKeys.filmDuel(filmId, viewerId, opponentId),
      `${userRating?.vibe ?? ''}:${userRating?.combinedScore ?? ''}`
    ],
    queryFn: async () => {
      const { data } = await api.get(`/films/${filmId}/compare/${opponentId}`);
      return data;
    },
    enabled: canCompare,
    staleTime: 60_000,
    retry: false
  });

  if (!userRating && (!filmUsers || filmUsers.length === 0)) return null;

  if (!currentUser) {
    return (
      <DuelTeaser
        title="Сравните свой вкус с другими зрителями"
        text="Оцените фильм — и инфографика покажет, где ваши оценки совпадают, а где расходятся: по вайбу, технике, пяти блокам и 15 критериям."
        actionLabel="Войти и оценить"
        onAction={() => openLoginPrompt('rate')}
      />
    );
  }

  if (!userRating) {
    return (
      <DuelTeaser
        title="Дуэль вкусов ждёт вашу оценку"
        text={`Оцените фильм — и мы сравним ваш вкус с ${filmUsers.length === 1 ? 'другим зрителем' : 'другими зрителями'} на одной инфографике.`}
        actionLabel="Оценить фильм"
        onAction={onRate}
      />
    );
  }

  if (opponents.length === 0) {
    return (
      <DuelTeaser
        title="Пока не с кем сравнить"
        text="Вы уже оценили фильм. Дуэль вкусов откроется, как только его оценит кто-то ещё."
        actionLabel="К оценке"
        onAction={onRate}
      />
    );
  }

  const data = canCompare ? duelQuery.data : null;
  const comparison = data?.comparison || null;
  const ready = Boolean(data?.ready && comparison);
  const sideA = ready ? sideModel(data.a, { fallbackName: 'Вы', isViewer: true }) : null;
  const sideB = ready ? sideModel(data.b, { fallbackName: opponent?.user?.nickname || 'Соперник' }) : null;
  const leader = ready ? leaderModel(comparison) : null;
  const basis = comparison?.basis === 'full' ? 'full' : 'vibe';
  const hasBlocks = Boolean(comparison?.blocks?.length);
  const hasCriteria = Boolean(comparison?.criteria?.length);
  const axes = [];
  if (ready) {
    if (comparison.vibe) axes.push({ key: 'vibe', label: 'Вайб · 1–10', axis: comparison.vibe, scale: 10 });
    if (comparison.technical) {
      axes.push({ key: 'technical', label: 'Техника · 100', axis: comparison.technical, scale: 100 });
    }
    if (comparison.combined) {
      axes.push({ key: 'combined', label: 'Комбинированный · 100', axis: comparison.combined, scale: 100 });
    }
  }

  const errorText = duelQuery.error
    ? getErrorMessage(duelQuery.error, 'Не удалось загрузить сравнение.')
    : '';

  return (
    <section className="taste-duel" aria-labelledby="taste-duel-title">
      <div className="taste-duel__head">
        <div>
          <p className="taste-duel__kicker">Дуэль вкусов</p>
          <h2 className="taste-duel__title" id="taste-duel-title">
            Ваш вкус против {opponent?.user?.nickname || 'соперника'}
          </h2>
        </div>
        {ready && data?.cardUrl && (
          <button
            type="button"
            className="duel-btn duel-btn--ghost duel-share-open"
            onClick={() => setShareOpen(true)}
          >
            Карточка для шаринга
          </button>
        )}
      </div>

      {opponents.length > 1 && (
        <div className="taste-duel__opponents" role="group" aria-label="Выберите соперника">
          {opponents.map(item => {
            const id = userKey(item.user);
            const active = id === opponentId;
            const nickname = item.user?.nickname || 'Пользователь';
            return (
              <button
                key={id}
                type="button"
                className={`duel-opponent${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => {
                  setSelectedOpponentId(id);
                  setCriteriaOpen(false);
                }}
              >
                <span className="duel-opponent__av" aria-hidden="true">{initialOf(nickname)}</span>
                <span className="duel-opponent__name">{nickname}</span>
                {!ratingIsFull(item.rating) && <span className="duel-opponent__vibe">вайб</span>}
              </button>
            );
          })}
        </div>
      )}

      <div className="duel-card">
        {errorText && !ready && (
          <div className="duel-state" role="alert">
            <p className="duel-state__title">Сравнение недоступно</p>
            <p className="duel-state__text">{errorText}</p>
          </div>
        )}

        {!errorText && duelQuery.isLoading && (
          <div className="duel-state" aria-live="polite">
            <span className="duel-loader" aria-hidden="true" />
            <p className="duel-state__text">Считаем совпадение вкусов…</p>
          </div>
        )}

        {!errorText && !duelQuery.isLoading && data && !ready && (
          <div className="duel-state">
            <p className="duel-state__title">Сравнение пока не готово</p>
            <p className="duel-state__text">
              {data.missing?.includes('b')
                ? `${data.b?.user?.nickname || 'Соперник'} ещё не оценил этот фильм.`
                : 'Для сравнения нужны обе оценки фильма.'}
            </p>
          </div>
        )}

        {ready && sideA && sideB && (
          <>
            <div className="duel-hero">
              <DuelSide
                side={sideA}
                align="a"
                color="var(--cyan-bright)"
                comparisonBasis={basis}
                hasBothFull={basis === 'full'}
              />

              <div className="duel-verdict">
                <AgreementRing value={comparison.agreement} />
                <p className="duel-verdict__leader" style={{ color: leader.color }}>
                  {leader.text}
                </p>
                <p className="duel-verdict__sub">
                  {leader.side === 'tie'
                    ? 'оценки совпали'
                    : leader.side === 'a'
                      ? 'лидер — вы'
                      : `лидер — ${sideB.nickname}`}
                </p>
                <p className="duel-verdict__metrics">
                  метрик совпало: {comparison.exact} из {comparison.compared}
                </p>
              </div>

              <DuelSide
                side={sideB}
                align="b"
                color="var(--pink)"
                comparisonBasis={basis}
                hasBothFull={basis === 'full'}
              />
            </div>

            {axes.length > 0 && (
              <div className="duel-axes">
                {axes.map(item => (
                  <AxisRow
                    key={item.key}
                    label={item.label}
                    axis={item.axis}
                    scale={item.scale}
                  />
                ))}
              </div>
            )}

            {basis === 'full' && hasBlocks && (
              <div className="duel-blocks">
                <div className="duel-section-head">
                  <span className="duel-section-head__label">Профиль по блокам</span>
                  <span className="duel-section-head__legend">
                    <span><i className="duel-legend-dot duel-legend-dot--a" />{sideA.nickname}</span>
                    <span><i className="duel-legend-dot duel-legend-dot--b" />{sideB.nickname}</span>
                  </span>
                </div>
                <div className="duel-blocks__grid">
                  {comparison.blocks.map(block => (
                    <BlockCard
                      key={block.key}
                      block={block}
                      label={block.label || BLOCK_LABELS[block.key] || block.key}
                    />
                  ))}
                </div>
              </div>
            )}

            {basis === 'vibe' && comparison.vibe && (
              <div className="duel-blocks duel-blocks--vibe">
                <div className="duel-section-head">
                  <span className="duel-section-head__label">Вайб по шкале 1–10</span>
                  <span className="duel-section-head__legend">
                    <span><i className="duel-legend-dot duel-legend-dot--a" />{sideA.nickname}</span>
                    <span><i className="duel-legend-dot duel-legend-dot--b" />{sideB.nickname}</span>
                  </span>
                </div>
                <VibeScale axis={comparison.vibe} />
                <p className="duel-note">
                  Полный разбор 15 критериев откроется, когда оба оцените фильм по критериям.
                </p>
              </div>
            )}

            {hasCriteria && (
              <div className="duel-criteria">
                <button
                  type="button"
                  className="duel-criteria__toggle"
                  aria-expanded={criteriaOpen}
                  onClick={() => setCriteriaOpen(open => !open)}
                >
                  <span>{criteriaOpen ? 'Свернуть 15 критериев' : 'Все 15 критериев'}</span>
                  <span aria-hidden="true">{criteriaOpen ? '−' : '+'}</span>
                </button>
                {criteriaOpen && (
                  <CriteriaDetails criteria={comparison.criteria} blocks={comparison.blocks} />
                )}
              </div>
            )}

            <div className="duel-card__foot">
              <span>Совпадение считается по средней разнице оценок</span>
              <span className="duel-card__brand">Cinephilium</span>
            </div>
          </>
        )}
      </div>

      {shareOpen && data?.cardUrl && (
        <DuelShareModal
          cardUrl={data.cardUrl}
          filmId={filmId}
          title={film?.title}
          onClose={() => setShareOpen(false)}
        />
      )}
    </section>
  );
}
