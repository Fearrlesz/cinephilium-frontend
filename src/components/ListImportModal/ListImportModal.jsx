import React, { useCallback, useRef, useState } from 'react';
import api from '../../api/client';
import { getErrorMessage } from '../../utils/apiError';
import useModal from '../../hooks/useModal';
import {
  applySummaryItems,
  canRetryPreview,
  decodeCsvBuffer,
  formatBytes,
  previewSummaryItems,
  reasonLabel,
  statusLabel,
  statusTone,
  validateImportFile
} from './listImportModel';
import './ListImportModal.css';

// Preview и apply делают последовательные запросы к TMDB. Для большого файла
// это минуты, поэтому общий 60-секундный таймаут axios здесь мал.
const IMPORT_REQUEST = { timeout: 300000 };
const CANCEL_REQUEST = { timeout: 15000 };

async function readFileText(file) {
  if (typeof file.arrayBuffer === 'function') {
    return decodeCsvBuffer(await file.arrayBuffer());
  }
  if (typeof file.text === 'function') return file.text();
  const buffer = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Не удалось прочитать файл'));
    reader.readAsArrayBuffer(file);
  });
  return decodeCsvBuffer(buffer);
}

function SummaryGrid({ items }) {
  return (
    <div className="list-import-summary">
      {items.map(item => (
        <div key={item.key} className={`list-import-summary-item is-${item.key}`}>
          <span className="list-import-summary-value">{item.value}</span>
          <span className="list-import-summary-label">{item.label}</span>
        </div>
      ))}
    </div>
  );
}

function RowsTable({ rows, phase }) {
  if (!rows.length) {
    return <p className="list-import-empty">В файле нет строк с фильмами.</p>;
  }

  return (
    <div className="list-import-table-wrap">
      <table className="list-import-table">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Фильм</th>
            <th scope="col">Статус</th>
            <th scope="col">TMDB</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.row}-${index}`}>
              <td className="list-import-row-number">{row.row}</td>
              <td>
                <span className="list-import-film-title">{row.title || 'Без названия'}</span>
                {row.year ? <span className="list-import-film-year"> · {row.year}</span> : null}
              </td>
              <td>
                <span className={`list-import-badge is-${statusTone(row.status)}`}>
                  {statusLabel(row.status, phase)}
                </span>
                {row.reason ? (
                  <span className="list-import-reason">{reasonLabel(row.reason)}</span>
                ) : null}
              </td>
              <td className="list-import-tmdb">{row.tmdbId || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ListImportModal({
  isOpen,
  listId,
  listTitle,
  admin = false,
  ownerUserId,
  newListTitle,
  onClose,
  onApplied
}) {
  const [step, setStep] = useState('upload');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [report, setReport] = useState(null);
  const [appliedList, setAppliedList] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  const fileInputRef = useRef(null);
  // Идентификатор живого превью. Держим в ref, чтобы закрытие окна не зависело
  // от порядка setState и всегда отменяло только не применённый импорт.
  const jobIdRef = useRef(null);

  const close = useCallback(() => {
    if (busy === 'apply') return;
    const jobId = jobIdRef.current;
    if (jobId) {
      jobIdRef.current = null;
      api.delete(`/lists/import/${jobId}`, CANCEL_REQUEST).catch(() => {});
    }
    onClose?.();
  }, [busy, onClose]);

  const modalRef = useModal(close, isOpen);

  const pickFile = nextFile => {
    setError('');
    const validation = validateImportFile(nextFile);
    if (validation) {
      setFile(null);
      setError(validation);
      return;
    }
    setFile(nextFile);
    setPreview(null);
    setReport(null);
  };

  const onFileInput = event => {
    const nextFile = event.target.files?.[0] || null;
    // Сбрасываем value: повторный выбор того же файла должен снова сработать.
    event.target.value = '';
    if (nextFile) pickFile(nextFile);
  };

  const onDrop = event => {
    event.preventDefault();
    setDragging(false);
    const nextFile = event.dataTransfer?.files?.[0] || null;
    if (nextFile) pickFile(nextFile);
  };

  const startPreview = async () => {
    if (busy) return;
    if (!file) {
      setError('Выберите CSV-файл');
      return;
    }

    setBusy('preview');
    setError('');
    try {
      const text = await readFileText(file);
      // Админский роут нужен только для нового списка чужого владельца;
      // существующий список админ импортирует через обычный /lists/import.
      const endpoint = admin ? '/admin/lists/import' : '/lists/import/preview';
      const payload = admin
        ? { ownerUserId, title: newListTitle, csv: text }
        : { listId, csv: text };
      const { data } = await api.post(endpoint, payload, IMPORT_REQUEST);
      if (!data?.importId) {
        throw new Error('Сервер не вернул идентификатор импорта');
      }
      jobIdRef.current = data.importId;
      setPreview(data);
      setStep('preview');
    } catch (requestError) {
      if (requestError.response?.status === 413) {
        setError('Файл слишком большой. Разделите CSV на части до 1 МБ.');
      } else {
        setError(getErrorMessage(requestError, 'Не удалось разобрать CSV'));
      }
    } finally {
      setBusy('');
    }
  };

  const retryPreview = async () => {
    if (busy || !preview?.importId) return;
    setBusy('retry');
    setError('');
    try {
      const { data } = await api.post(
        `/lists/import/${preview.importId}/retry`,
        null,
        IMPORT_REQUEST
      );
      setPreview(data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Не удалось повторить поиск в TMDB'));
    } finally {
      setBusy('');
    }
  };

  const applyImport = async () => {
    if (busy || !preview?.importId) return;
    setBusy('apply');
    setError('');
    try {
      const { data } = await api.post(
        `/lists/import/${preview.importId}/apply`,
        null,
        IMPORT_REQUEST
      );
      jobIdRef.current = null;
      setPreview(null);
      setReport(data?.report || null);
      setAppliedList(data?.list || null);
      setStep('report');
      // Родитель обновит кэш списка; отчёт уже показан, сбой обновления не важен.
      try {
        const result = onApplied?.(data?.list);
        if (result && typeof result.catch === 'function') result.catch(() => {});
      } catch {
        /* обновление списка — best effort */
      }
    } catch (requestError) {
      if (requestError.response?.status === 404) {
        jobIdRef.current = null;
        setPreview(null);
        setStep('upload');
        setError('Предпросмотр устарел или был отменён. Загрузите CSV заново.');
      } else if (requestError.response?.status === 409) {
        setError('Этот импорт уже применяется или был отменён. Загрузите CSV заново.');
      } else {
        setError(getErrorMessage(requestError, 'Не удалось применить импорт'));
      }
    } finally {
      setBusy('');
    }
  };

  const cancelImport = async () => {
    if (busy === 'apply') return;
    if (!window.confirm('Отменить импорт? В список ничего не добавится.')) return;
    const jobId = jobIdRef.current;
    jobIdRef.current = null;
    if (!jobId) {
      onClose?.();
      return;
    }

    setBusy('cancel');
    setError('');
    try {
      await api.delete(`/lists/import/${jobId}`, CANCEL_REQUEST);
    } catch {
      // Импорт мог истечь или уже примениться — в любом случае закрываем окно.
    } finally {
      setBusy('');
      onClose?.();
    }
  };

  if (!isOpen) return null;

  const isApplying = busy === 'apply';
  const previewRows = preview?.report?.rows || [];
  const previewUnmatched = preview?.report?.unmatched || [];
  const previewSummary = preview?.report?.summary || {};
  const reportRows = report?.rows || [];
  const reportSummary = report?.summary || {};
  const stepNumber = step === 'upload' ? 1 : step === 'preview' ? 2 : 3;
  const showRetry = canRetryPreview(preview);
  const nothingToAdd = step === 'preview'
    && (previewSummary.willCreate || 0) === 0
    && (previewSummary.matched || 0) === 0;

  return (
    <div
      className="modal-overlay"
      onClick={event => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        className="list-import-dialog"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="listImportTitle"
        aria-busy={busy === 'preview' || busy === 'apply' || busy === 'retry'}
      >
        <button
          type="button"
          className="modal-close"
          onClick={close}
          aria-label="Закрыть импорт"
          disabled={isApplying}
        >
          ×
        </button>

        <header className="list-import-head">
          <p className="list-import-step">Шаг {stepNumber} из 3</p>
          <h2 className="list-import-title" id="listImportTitle">Импорт из Letterboxd</h2>
          <p className="list-import-subtitle">
            {listTitle ? `Список «${listTitle}»` : 'Новый список'}
          </p>
        </header>

        {error ? <p className="list-import-error" role="alert">{error}</p> : null}

        {step === 'upload' && (
          <div className="list-import-body">
            <div
              className={`list-import-drop${dragging ? ' is-dragging' : ''}`}
              onDragOver={event => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              <p className="list-import-drop-text">
                Перетащите сюда CSV-файл из Letterboxd
              </p>
              <button
                type="button"
                className="list-import-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                Выбрать файл
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv,application/vnd.ms-excel"
                className="list-import-file-input"
                onChange={onFileInput}
                tabIndex={-1}
                aria-hidden="true"
              />
              <p className="list-import-hint">
                Формат Letterboxd: tmdbID, imdbID или Title. До 1 МБ и 500 строк.
              </p>
            </div>

            {file ? (
              <div className="list-import-file-card">
                <div className="list-import-file-meta">
                  <span className="list-import-file-name">{file.name}</span>
                  <span className="list-import-file-size">{formatBytes(file.size)}</span>
                </div>
                <button
                  type="button"
                  className="list-import-link"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Заменить
                </button>
              </div>
            ) : null}

            <p className="list-import-note">
              На этом шаге ничего не добавляется. Сначала покажем, какие фильмы
              найдены, а какие придётся создать через TMDB.
            </p>
          </div>
        )}

        {step === 'preview' && preview && (
          <div className="list-import-body">
            <SummaryGrid items={previewSummaryItems(previewSummary)} />

            <p className="list-import-note">
              Ничего не добавлено, пока вы не нажмёте «Применить». Превью
              действует 30 минут.
            </p>

            {(previewSummary.willCreate || 0) > 0 && (
              <p className="list-import-callout is-info">
                Недостающие фильмы будут созданы в каталоге через TMDB при применении.
              </p>
            )}

            {(previewSummary.alreadyInList || 0) + (previewSummary.duplicates || 0) > 0 && (
              <p className="list-import-callout is-muted">
                Фильмы, которые уже есть в списке или повторяются в файле, не
                будут добавлены второй раз.
              </p>
            )}

            {showRetry && (
              <div className="list-import-callout is-warning">
                <span>TMDB был недоступен для части строк.</span>
                <button
                  type="button"
                  className="list-import-btn list-import-btn--small"
                  onClick={retryPreview}
                  disabled={Boolean(busy)}
                >
                  {busy === 'retry' ? 'Повторяем…' : 'Повторить поиск'}
                </button>
              </div>
            )}

            {previewUnmatched.length > 0 && (
              <div className="list-import-unmatched">
                <p className="list-import-subhead">Не найдено: {previewUnmatched.length}</p>
                <ul>
                  {previewUnmatched.map((row, index) => (
                    <li key={`${row.row}-${index}`}>
                      <span className="list-import-row-number">{row.row}.</span>
                      {' '}
                      {row.title || 'Без названия'}
                      {row.year ? ` (${row.year})` : ''}
                      {' — '}
                      {reasonLabel(row.reason)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <RowsTable rows={previewRows} phase="preview" />
          </div>
        )}

        {step === 'report' && (
          <div className="list-import-body">
            <SummaryGrid items={applySummaryItems(reportSummary)} />

            <p className="list-import-callout is-info">
              {appliedList?.title
                ? `Список «${appliedList.title}» обновлён.`
                : 'Импорт применён.'}
            </p>

            <p className="list-import-note">
              Дубли и фильмы, которые уже были в списке, повторно не добавлялись.
              Ненайденные строки перечислены ниже — их можно исправить в CSV и
              загрузить заново.
            </p>

            <RowsTable rows={reportRows} phase="apply" />
          </div>
        )}

        <footer className="list-import-actions">
          {step === 'upload' && (
            <>
              <button
                type="button"
                className="list-import-btn list-import-btn--primary"
                onClick={startPreview}
                disabled={!file || Boolean(busy)}
              >
                {busy === 'preview' ? 'Ищем фильмы…' : 'Показать предпросмотр'}
              </button>
              <button
                type="button"
                className="list-import-btn"
                onClick={close}
                disabled={Boolean(busy)}
              >
                Отмена
              </button>
            </>
          )}

          {step === 'preview' && (
            <>
              <button
                type="button"
                className="list-import-btn list-import-btn--primary"
                onClick={applyImport}
                disabled={Boolean(busy) || (preview?.report?.summary?.total || 0) === 0}
              >
                {busy === 'apply' ? 'Применяем… это может занять несколько минут' : 'Применить'}
              </button>
              <button
                type="button"
                className="list-import-btn"
                onClick={cancelImport}
                disabled={Boolean(busy)}
              >
                {busy === 'cancel' ? 'Отменяем…' : 'Отмена'}
              </button>
              {nothingToAdd && (
                <span className="list-import-footnote">
                  Ни один фильм не будет добавлен — проверьте колонки CSV.
                </span>
              )}
            </>
          )}

          {step === 'report' && (
            <button
              type="button"
              className="list-import-btn list-import-btn--primary"
              onClick={onClose}
            >
              Закрыть
            </button>
          )}
        </footer>

        {isApplying && (
          <p className="list-import-progress" role="status">
            Создаём недостающие фильмы и добавляем их в список. Не закрывайте окно.
          </p>
        )}
      </div>
    </div>
  );
}

export default ListImportModal;
