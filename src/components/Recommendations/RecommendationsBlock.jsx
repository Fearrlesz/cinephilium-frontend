import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  fetchRecommendations,
  fetchRecommendationDetail,
  sendRecommendationFeedback,
  undoRecommendationFeedback
} from '../../api/recommendations';
import { getPosterUrl, handleImgError } from '../../utils/posterUrl';
import './RecommendationsBlock.css';

const CONFIDENCE_WORDS = {
  low: 'Кадрик сомневается',
  medium: 'Кадрик почти уверен',
  high: 'Кадрик уверен'
};

const SHARED_WORDS = {
  director: 'режиссёр',
  writer: 'сценарист',
  composer: 'композитор',
  actor: 'актёр',
  genre: 'жанр'
};

const number = (value, digits = 1) => (Number.isFinite(value) ? value.toFixed(digits) : '—');
const percent = (value) => (Number.isFinite(value) ? `${Math.round(value * 100)}%` : '—');

function Figures({ item }) {
  return (
    <div className="rec-figures">
      <div className="rec-figure">
        <span className="rec-figure-label">вайб</span>
        <span className="rec-figure-value">{number(item.predictedVibe)}</span>
      </div>
      <div className="rec-figure">
        <span className="rec-figure-label">тех</span>
        <span className={`rec-figure-value${Number.isFinite(item.predictedTech) ? '' : ' is-empty'}`}>
          {number(item.predictedTech)}
        </span>
      </div>
      <div className="rec-figure">
        <span className="rec-figure-label">общий</span>
        <span className={`rec-figure-value${Number.isFinite(item.predictedCombined) ? '' : ' is-empty'}`}>
          {number(item.predictedCombined)}
        </span>
      </div>
      <div className="rec-confidence">
        <span className="rec-confidence-word">
          {CONFIDENCE_WORDS[item.confidenceLabel] || 'Кадрик сомневается'}
        </span>
        <span className="rec-confidence-num">{percent(item.confidence)}</span>
        <span className="rec-confidence-bar" aria-hidden="true">
          <span style={{ width: percent(item.confidence) }} />
        </span>
      </div>
    </div>
  );
}

function Detail({ data, loading, error }) {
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
          <dd>{number(contributions.personalMean)}</dd>
        </div>
        <div>
          <dt>отклонение</dt>
          <dd>{number(contributions.residual, 2)}</dd>
        </div>
        <div>
          <dt>сжатие</dt>
          <dd>{number(contributions.shrinkage, 2)}</dd>
        </div>
        <div>
          <dt>прогноз Кадрика</dt>
          <dd>{number(contributions.predictedFromResidual)}</dd>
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
                <span className="rec-anchor-sim">похожесть {number(anchor.similarity, 2)}</span>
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
          {boosts.map((boost) => `${boost.label} +${number(boost.value, 2)}`).join('; ')}
        </p>
      )}

      {penalties.length > 0 && (
        <p className="rec-detail-line">
          <span className="rec-detail-title">Штрафы «не моё»</span>{' '}
          {penalties
            .map((penalty) => `${penalty.title || 'скрытый фильм'} −${number(penalty.value, 2)}`)
            .join('; ')}
        </p>
      )}

      {data.weights && (
        <p className="rec-detail-line rec-detail-muted">
          Веса блоков: {Array.isArray(data.weights.values) ? data.weights.values.join(' / ') : '—'} ·
          схема «{data.weights.scheme}» · уверенность весов {percent(data.weights.confidence)}
        </p>
      )}
    </div>
  );
}

function RecommendationsBlock() {
  const [state, setState] = useState('loading');
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [details, setDetails] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [undo, setUndo] = useState(null);
  const mounted = useRef(true);

  useEffect(() => () => { mounted.current = false; }, []);

  const load = useCallback(async () => {
    try {
      setError('');
      const data = await fetchRecommendations({ limit: 8 });
      if (!mounted.current) return;
      setItems(Array.isArray(data.items) ? data.items : []);
      setMeta(data.meta || null);
      setState('ready');
    } catch (err) {
      if (!mounted.current) return;
      if (err?.response?.status === 401) {
        setState('guest');
        return;
      }
      setError(err?.response?.data?.error || 'Не удалось загрузить рекомендации');
      setState('error');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggleExplain = async (filmId) => {
    if (expandedId === filmId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(filmId);
    if (details[filmId]) return;
    setDetails((current) => ({ ...current, [filmId]: { loading: true } }));
    try {
      const data = await fetchRecommendationDetail(filmId);
      if (!mounted.current) return;
      setDetails((current) => ({ ...current, [filmId]: { data } }));
    } catch (err) {
      if (!mounted.current) return;
      setDetails((current) => ({
        ...current,
        [filmId]: { error: err?.response?.data?.error || 'Не удалось получить объяснение' }
      }));
    }
  };

  const react = async (item, action) => {
    if (busyId) return;
    setBusyId(item.filmId);
    try {
      await sendRecommendationFeedback(item.filmId, action);
      if (!mounted.current) return;
      setError('');
      setItems((current) => current.filter((entry) => entry.filmId !== item.filmId));
      setUndo({ filmId: item.filmId, title: item.title });
      if (expandedId === item.filmId) setExpandedId(null);
    } catch (err) {
      if (!mounted.current) return;
      setError(err?.response?.data?.error || 'Не удалось сохранить реакцию');
    } finally {
      if (mounted.current) setBusyId(null);
    }
  };

  const undoLast = async () => {
    if (!undo) return;
    try {
      await undoRecommendationFeedback(undo.filmId);
      if (!mounted.current) return;
      setUndo(null);
      setState('loading');
      await load();
    } catch (err) {
      if (!mounted.current) return;
      setError(err?.response?.data?.error || 'Не удалось вернуть фильм');
    }
  };

  if (state === 'guest') return null;

  return (
    <section className="rec-block" aria-labelledby="rec-title">
      <div className="rec-head">
        <h2 className="rec-title" id="rec-title">Для вас</h2>
        <span className="rec-sub">по вашим оценкам, а не по популярности</span>
        <span className="rec-head-note">ниже — прогноз Кадрика, а не рейтинг фильма на сайте</span>
      </div>

      {state === 'loading' && <div className="rec-placeholder">Кадрик листает ваши оценки…</div>}

      {state === 'error' && (
        <div className="rec-placeholder">
          {error} <button type="button" className="rec-link-button" onClick={() => { setState('loading'); load(); }}>
            Повторить
          </button>
        </div>
      )}

      {state === 'ready' && error && (
        <p className="rec-note rec-note-error">{error}</p>
      )}

      {state === 'ready' && meta?.lowData && (
        <p className="rec-note">
          {meta.lowDataReasons && meta.lowDataReasons.length > 0
            ? meta.lowDataReasons.join('; ')
            : 'Кадрик осторожничает: данных мало, прогнозы сильно сжаты к вашей средней.'}
        </p>
      )}

      {state === 'ready' && items.length === 0 && (
        <div className="rec-placeholder">
          {meta?.profile?.ratings > 0
            ? 'Кадрик развёл руками: всё подходящее вы уже оценили или скрыли.'
            : 'Оцените несколько фильмов — Кадрик начнёт подбирать после первых оценок.'}
        </div>
      )}

      {state === 'ready' && items.length > 0 && (
        <ul className="rec-list">
          {items.map((item) => {
            const expanded = expandedId === item.filmId;
            const detail = details[item.filmId];
            return (
              <li key={item.filmId} className="rec-item">
                <Link to={`/film/${item.filmId}`} className="rec-poster">
                  <img src={getPosterUrl(item.posterPath)} alt={item.title} loading="lazy" onError={handleImgError} />
                </Link>

                <div className="rec-main">
                  <div className="rec-item-head">
                    <Link to={`/film/${item.filmId}`} className="rec-item-title">{item.title}</Link>
                    <span className="rec-item-year">{item.year || '—'}</span>
                    {item.kind === 'explore' && <span className="rec-badge">исследование</span>}
                  </div>
                  {(item.genres || []).length > 0 && (
                    <span className="rec-item-genres">{(item.genres || []).slice(0, 4).join(' · ')}</span>
                  )}

                  <p className="rec-item-explain">{item.explanation}</p>

                  <div className="rec-actions">
                    <button
                      type="button"
                      className="rec-action"
                      onClick={() => toggleExplain(item.filmId)}
                      aria-expanded={expanded}
                    >
                      {expanded ? 'Свернуть' : 'Почему'}
                    </button>
                    <button
                      type="button"
                      className="rec-action"
                      disabled={busyId === item.filmId}
                      onClick={() => react(item, 'dismiss')}
                    >
                      Скрыть
                    </button>
                    <button
                      type="button"
                      className="rec-action rec-action-strong"
                      disabled={busyId === item.filmId}
                      onClick={() => react(item, 'not_my_taste')}
                    >
                      Не моё
                    </button>
                  </div>

                  {expanded && (
                    <Detail
                      data={detail?.data}
                      loading={Boolean(detail?.loading)}
                      error={detail?.error}
                    />
                  )}
                </div>

                <Figures item={item} />
              </li>
            );
          })}
        </ul>
      )}

      {undo && (
        <p className="rec-undo">
          «{undo.title}» скрыт до решения.
          <button type="button" className="rec-link-button" onClick={undoLast}>Вернуть</button>
        </p>
      )}
    </section>
  );
}

export default RecommendationsBlock;
