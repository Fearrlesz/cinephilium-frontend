import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  displayWord,
  formatReviewDate,
  NOTE_MAX,
  QUOTE_MAX,
  resolveOgImage,
  resolveShareUrl,
  WORD_MAX
} from './yearReviewUtils';

const NOTE_STATUS_LABELS = {
  pending: 'На модерации',
  approved: 'Одобрено',
  rejected: 'Отклонено'
};

function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }
  return Promise.reject(new Error('Буфер обмена недоступен'));
}

function YearReviewControls({
  data,
  draft,
  dirty,
  saving,
  publishing,
  onDraftChange,
  onSave,
  onPublish
}) {
  const [confirmingPublish, setConfirmingPublish] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');

  const published = Boolean(data.published);
  const share = data.share || null;
  const shareUrl = resolveShareUrl(share);
  const ogImage = resolveOgImage(share);
  const noteStatus = data.noteStatus || 'none';
  const statusLabel = NOTE_STATUS_LABELS[noteStatus];

  const handleCopy = async () => {
    try {
      await copyToClipboard(shareUrl);
      setCopied(true);
      setCopyError('');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError('Не получилось скопировать автоматически — выделите ссылку вручную.');
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) return;
    try {
      await navigator.share({
        title: `Итоги ${data.year} года в кино`,
        text: `Мой год в кино — ${displayWord(data.word)}`,
        url: shareUrl
      });
    } catch {
      /* пользователь закрыл системное окно — это не ошибка */
    }
  };

  const handleDownloadOg = async () => {
    if (!ogImage) return;
    try {
      const response = await fetch(ogImage);
      if (!response.ok) throw new Error('OG image failed');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `year-review-${data.year}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      window.open(ogImage, '_blank', 'noopener,noreferrer');
    }
  };

  const handleConfirmPublish = async () => {
    const ok = await onPublish();
    if (ok) setConfirmingPublish(false);
  };

  const changeField = (field, value) => {
    onDraftChange({ ...draft, [field]: value });
  };

  return (
    <section className="yr-editor" aria-labelledby="yr-editor-title">
      <div className="yr-editor-head">
        <div>
          <p className="yr-kicker">Тексты итогов</p>
          <h2 className="yr-editor-title" id="yr-editor-title">
            Слово, письмо и цитата
          </h2>
        </div>
        <span className={`yr-badge${published ? ' yr-badge--published' : ''}`}>
          {published
            ? `Опубликовано ${formatReviewDate(data.publishedAt, { withTime: true })}`
            : 'Черновик'}
        </span>
      </div>

      <p className="yr-editor-lead">
        {published
          ? 'Числовой снимок зафиксирован при публикации. Правка текста его не меняет — можно спокойно уточнять формулировки.'
          : 'Пока это черновик: цифры пересчитываются при каждом открытии. Публикация зафиксирует снимок — потом числа и категории меняться не будут.'}
      </p>

      <div className="yr-field">
        <div className="yr-field-head">
          <label className="yr-field-label" htmlFor="yr-word">Слово года</label>
          <span className="yr-field-counter">{draft.word.length} / {WORD_MAX}</span>
        </div>
        <input
          id="yr-word"
          className="yr-input yr-input--word"
          type="text"
          value={draft.word}
          maxLength={WORD_MAX}
          placeholder="Осмысление"
          onChange={event => changeField('word', event.target.value)}
        />
        <p className="yr-field-hint">
          Короткое слово над письмом и на карточке-обложке. Если оставить пустым,
          будет «{displayWord('')}».
        </p>
      </div>

      <div className="yr-field">
        <div className="yr-field-head">
          <label className="yr-field-label" htmlFor="yr-quote">Цитата для обложки</label>
          <span className="yr-field-counter">{draft.noteQuote.length} / {QUOTE_MAX}</span>
        </div>
        <input
          id="yr-quote"
          className="yr-input"
          type="text"
          value={draft.noteQuote}
          maxLength={QUOTE_MAX}
          placeholder="Одна строка, которая попадёт на превью"
          onChange={event => changeField('noteQuote', event.target.value)}
        />
        <p className="yr-field-hint">
          Одна строка до {QUOTE_MAX} знаков. На публичной обложке появится только
          после проверки текста.
        </p>
      </div>

      <div className="yr-field">
        <div className="yr-field-head">
          <label className="yr-field-label" htmlFor="yr-note">После титров</label>
          <span className="yr-field-counter">{draft.note.length} / {NOTE_MAX}</span>
        </div>
        <textarea
          id="yr-note"
          className="yr-textarea"
          rows={8}
          value={draft.note}
          maxLength={NOTE_MAX}
          placeholder="Что осталось после финальных титров. Обычный текст: абзацы и переносы сохранятся."
          onChange={event => changeField('note', event.target.value)}
        />
        <p className="yr-field-hint">
          Обычный текст до {NOTE_MAX} знаков. Переносы строк и пустые строки
          сохраняются, а три и больше пустых строк подряд схлопываются в одну.
          Markdown и HTML не поддерживаются.
        </p>
      </div>

      <div className="yr-editor-actions">
        <div className="yr-editor-status">
          {statusLabel && (
            <span className={`yr-status yr-status--${noteStatus}`}>
              Текст: {statusLabel}
            </span>
          )}
          {dirty && <span className="yr-unsaved">Есть несохранённые правки</span>}
        </div>

        <div className="yr-editor-buttons">
          <button
            type="button"
            className="yr-btn yr-btn--primary"
            disabled={!dirty || saving || publishing}
            onClick={onSave}
          >
            {saving ? 'Сохраняем…' : 'Сохранить текст'}
          </button>
          {!published && (
            <button
              type="button"
              className="yr-btn"
              disabled={publishing || saving || confirmingPublish}
              onClick={() => setConfirmingPublish(true)}
            >
              Опубликовать итоги
            </button>
          )}
        </div>
      </div>

      {noteStatus === 'rejected' && !published && data.rejectionReason && (
        <p className="yr-rejection">
          Причина отклонения: {data.rejectionReason}
        </p>
      )}
      {noteStatus === 'rejected' && published && data.rejectionReason && (
        <p className="yr-rejection">
          Текст не прошёл проверку: {data.rejectionReason}. Исправьте и сохраните —
          он снова уйдёт на модерацию.
        </p>
      )}

      {confirmingPublish && !published && (
        <div className="yr-publish-confirm" role="alertdialog" aria-labelledby="yr-publish-title">
          <p className="yr-publish-title" id="yr-publish-title">
            Опубликовать итоги {data.year} года?
          </p>
          <p className="yr-publish-text">
            Цифры, топы и категории зафиксируются навсегда. Публичную страницу
            можно будет открыть по ссылке и отправить друзьям. Тексты письма и
            цитаты появятся у посторонних только после модерации; слово года и
            числовой снимок видны сразу.
          </p>
          <div className="yr-editor-buttons">
            <button
              type="button"
              className="yr-btn yr-btn--primary"
              disabled={publishing}
              onClick={handleConfirmPublish}
            >
              {publishing ? 'Публикуем…' : 'Да, опубликовать'}
            </button>
            <button
              type="button"
              className="yr-btn"
              disabled={publishing}
              onClick={() => setConfirmingPublish(false)}
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      {published && share && shareUrl && (
        <div className="yr-share">
          <div className="yr-share-main">
            <p className="yr-card-label">Поделиться итогами</p>
            <div className="yr-share-row">
              <input
                className="yr-input yr-input--url"
                type="text"
                readOnly
                value={shareUrl}
                aria-label="Ссылка на итоги года"
                onFocus={event => event.target.select()}
              />
              <button type="button" className="yr-btn yr-btn--primary" onClick={handleCopy}>
                {copied ? 'Скопировано' : 'Скопировать ссылку'}
              </button>
            </div>
            {copyError && <p className="yr-share-error">{copyError}</p>}
            <div className="yr-share-actions">
              <Link className="yr-btn yr-btn--link" to={`/year-review/${data.id}`}>
                Открыть публичную страницу
              </Link>
              {ogImage && (
                <button type="button" className="yr-btn" onClick={handleDownloadOg}>
                  Скачать обложку PNG
                </button>
              )}
              {typeof navigator !== 'undefined' && navigator.share && (
                <button type="button" className="yr-btn" onClick={handleNativeShare}>
                  Поделиться…
                </button>
              )}
            </div>
            <p className="yr-share-hint">
              Обложка для мессенджеров обновляется после правки текста и после
              одобрения цитаты.
            </p>
          </div>
          {ogImage && (
            <a
              className="yr-share-preview"
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Открыть публичную страницу итогов"
            >
              <img src={ogImage} alt={`Обложка итогов ${data.year} года`} loading="lazy" />
            </a>
          )}
        </div>
      )}
    </section>
  );
}

export default YearReviewControls;
