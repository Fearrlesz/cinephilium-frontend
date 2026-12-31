import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/client';
import { useNotification } from '../../context/NotificationContext';
import ListImportModal from '../../components/ListImportModal/ListImportModal';
import './AdminPanel.css';

const INVITE_STATUS_LABELS = {
  active: 'свободен',
  used: 'использован',
  expired: 'истёк',
  revoked: 'отозван'
};

const REJECT_REASON_PRESETS = [
  'Мат и оскорбления',
  'Спойлер без пометки',
  'Политика и запрещённые темы',
  'Расизм и разжигание вражды',
  'Не по теме / слишком общие слова'
];

const MIN_REVIEW_TEXT = 350;

function formatReviewDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function AdminPanel() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [pendingComments, setPendingComments] = useState([]);
  const [pendingReviews, setPendingReviews] = useState([]);
  const [pendingYearReviews, setPendingYearReviews] = useState([]);
  const [rejectingYearReviewId, setRejectingYearReviewId] = useState(null);
  const [yearReviewRejectReason, setYearReviewRejectReason] = useState('');
  const [yearReviewBusyId, setYearReviewBusyId] = useState(null);
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [editReviewDraft, setEditReviewDraft] = useState({ title: '', text: '', isSpoiler: false });
  const [rejectingReviewId, setRejectingReviewId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [reviewBusyId, setReviewBusyId] = useState(null);
  const [invites, setInvites] = useState([]);
  const [inviteQuantity, setInviteQuantity] = useState(1);
  const [inviteNote, setInviteNote] = useState('');
  const [freshCodes, setFreshCodes] = useState([]);
  const [userQuery, setUserQuery] = useState('');
  const [foundUsers, setFoundUsers] = useState([]);
  const [resetLink, setResetLink] = useState(null);
  const [contactRequests, setContactRequests] = useState([]);
  const [freshInvite, setFreshInvite] = useState(null);
  const [tgDrafts, setTgDrafts] = useState({});
  const [importQuery, setImportQuery] = useState('');
  const [importUsers, setImportUsers] = useState([]);
  const [importOwner, setImportOwner] = useState(null);
  const [importTitle, setImportTitle] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const { showNotification } = useNotification();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login');
      return;
    }
    loadAdminData();
  }, [navigate]);

  const loadAdminData = async () => {
    try {
      const userResponse = await api.get('/auth/me');
      setUser(userResponse.data);
      if (!userResponse.data.isAdmin) {
        navigate('/');
        return;
      }
      const [commentsRes, reviewsRes, yearReviewsRes, invitesRes, requestsRes] = await Promise.all([
        api.get('/admin/pending/comments'),
        api.get('/admin/pending/reviews'),
        api.get('/admin/pending/year-reviews'),
        api.get('/admin/invites'),
        api.get('/admin/contact-requests')
      ]);
      // DECISION: бэкенд отдаёт очередь модерации пагинированным конвертом
      // { comments|reviews, pagination }. Панель показывает первую страницу
      // (20 записей); отдельный «Показать ещё» для админки — следующий шаг.
      setPendingComments(commentsRes.data?.comments || []);
      setPendingReviews(reviewsRes.data?.reviews || []);
      setPendingYearReviews(yearReviewsRes.data?.reviews || []);
      setInvites(invitesRes.data || []);
      setContactRequests(requestsRes.data || []);
    } catch (err) {
      console.error('Ошибка загрузки админ-панели:', err);
      navigate('/');
    } finally {
      setLoading(false);
    }
  };

  const approveComment = async (id) => {
    try {
      await api.put(`/admin/comments/${id}/approve`);
      setPendingComments(prev => prev.filter(c => c._id !== id));
      showNotification({ title: 'Одобрено', message: 'Комментарий опубликован', type: 'success' });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось одобрить комментарий', type: 'error' });
    }
  };

  const rejectComment = async (id) => {
    try {
      await api.put(`/admin/comments/${id}/reject`);
      setPendingComments(prev => prev.filter(c => c._id !== id));
      showNotification({ title: 'Отклонено', message: 'Комментарий отклонён', type: 'info' });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось отклонить комментарий', type: 'error' });
    }
  };

  const cancelEditReview = () => {
    setEditingReviewId(null);
    setEditReviewDraft({ title: '', text: '', isSpoiler: false });
  };

  const startEditReview = (review) => {
    setEditingReviewId(review._id);
    setEditReviewDraft({
      title: review.title || '',
      text: review.text || '',
      isSpoiler: Boolean(review.isSpoiler)
    });
    setRejectingReviewId(null);
    setRejectReason('');
  };

  const approveReview = async (id) => {
    try {
      setReviewBusyId(id);
      await api.put(`/admin/reviews/${id}/approve`);
      setPendingReviews(prev => prev.filter(r => r._id !== id));
      if (editingReviewId === id) cancelEditReview();
      if (rejectingReviewId === id) {
        setRejectingReviewId(null);
        setRejectReason('');
      }
      showNotification({ title: 'Одобрено', message: 'Рецензия опубликована', type: 'success' });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error?.message || err.response?.data?.error || 'Не удалось одобрить рецензию', type: 'error' });
    } finally {
      setReviewBusyId(null);
    }
  };

  const saveReviewEdit = async (review) => {
    const title = editReviewDraft.title.trim();
    const text = editReviewDraft.text.trim();

    if (!title) {
      showNotification({ title: 'Проверьте заголовок', message: 'Заголовок не может быть пустым', type: 'error' });
      return;
    }
    if (text.length < MIN_REVIEW_TEXT) {
      showNotification({
        title: 'Слишком короткий текст',
        message: `Нужно минимум ${MIN_REVIEW_TEXT} символов — сейчас ${text.length}`,
        type: 'error'
      });
      return;
    }

    try {
      setReviewBusyId(review._id);
      const response = await api.patch(`/admin/reviews/${review._id}`, {
        title,
        text,
        isSpoiler: Boolean(editReviewDraft.isSpoiler)
      });
      setPendingReviews(prev => prev.map(item => (
        item._id === review._id ? { ...item, ...response.data } : item
      )));
      cancelEditReview();
      showNotification({ title: 'Рецензия обновлена', message: 'Правки сохранены, статус не изменён', type: 'success' });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error?.message || err.response?.data?.error || 'Не удалось сохранить правки', type: 'error' });
    } finally {
      setReviewBusyId(null);
    }
  };

  const toggleReviewSpoiler = async (review) => {
    const next = !review.isSpoiler;
    try {
      setReviewBusyId(review._id);
      const response = await api.patch(`/admin/reviews/${review._id}`, { isSpoiler: next });
      setPendingReviews(prev => prev.map(item => (
        item._id === review._id ? { ...item, ...response.data } : item
      )));
      showNotification({
        title: next ? 'Помечено спойлером' : 'Пометка снята',
        message: next ? 'Текст рецензии скроется под плашкой' : 'Рецензия снова показывается целиком',
        type: 'info'
      });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error?.message || err.response?.data?.error || 'Не удалось изменить пометку спойлера', type: 'error' });
    } finally {
      setReviewBusyId(null);
    }
  };

  const startRejectReview = (review) => {
    setRejectingReviewId(review._id);
    setRejectReason('');
    cancelEditReview();
  };

  const cancelRejectReview = () => {
    setRejectingReviewId(null);
    setRejectReason('');
  };

  const confirmRejectReview = async (id) => {
    const reason = rejectReason.trim();
    if (reason.length > 500) {
      showNotification({ title: 'Слишком длинная причина', message: 'Максимум 500 символов', type: 'error' });
      return;
    }
    try {
      setReviewBusyId(id);
      await api.put(`/admin/reviews/${id}/reject`, { reason });
      setPendingReviews(prev => prev.filter(r => r._id !== id));
      cancelRejectReview();
      showNotification({
        title: 'Отклонено',
        message: reason ? 'Автор увидит причину в профиле' : 'Рецензия отклонена',
        type: 'info'
      });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error?.message || err.response?.data?.error || 'Не удалось отклонить рецензию', type: 'error' });
    } finally {
      setReviewBusyId(null);
    }
  };

  const approveYearReview = async (id) => {
    try {
      setYearReviewBusyId(id);
      await api.put(`/admin/year-reviews/${id}/approve`);
      setPendingYearReviews(prev => prev.filter(item => item._id !== id));
      if (rejectingYearReviewId === id) {
        setRejectingYearReviewId(null);
        setYearReviewRejectReason('');
      }
      showNotification({ title: 'Одобрено', message: 'Текст «После титров» появился на публичной странице', type: 'success' });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error?.message || err.response?.data?.error || 'Не удалось одобрить текст', type: 'error' });
    } finally {
      setYearReviewBusyId(null);
    }
  };

  const startRejectYearReview = (id) => {
    setRejectingYearReviewId(id);
    setYearReviewRejectReason('');
  };

  const confirmRejectYearReview = async (id) => {
    const reason = yearReviewRejectReason.trim();
    if (reason.length > 500) {
      showNotification({ title: 'Слишком длинная причина', message: 'Максимум 500 символов', type: 'error' });
      return;
    }
    try {
      setYearReviewBusyId(id);
      await api.put(`/admin/year-reviews/${id}/reject`, { reason });
      setPendingYearReviews(prev => prev.filter(item => item._id !== id));
      setRejectingYearReviewId(null);
      setYearReviewRejectReason('');
      showNotification({
        title: 'Отклонено',
        message: reason ? 'Автор увидит причину в итогах года' : 'Текст письма отклонён',
        type: 'info'
      });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error?.message || err.response?.data?.error || 'Не удалось отклонить текст', type: 'error' });
    } finally {
      setYearReviewBusyId(null);
    }
  };

  const createInvites = async () => {
    try {
      const response = await api.post('/admin/invites', {
        quantity: Number(inviteQuantity) || 1,
        note: inviteNote.trim() || undefined
      });
      setFreshCodes(response.data?.invites || []);
      setInviteNote('');
      const list = await api.get('/admin/invites');
      setInvites(list.data || []);
      showNotification({ title: 'Коды созданы', message: 'Скопируй их: в списке они больше не появятся', type: 'success' });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось создать коды', type: 'error' });
    }
  };

  const revokeInvite = async (id) => {
    try {
      await api.delete(`/admin/invites/${id}`);
      setInvites(prev => prev.map(invite => (invite.id === id ? { ...invite, status: 'revoked' } : invite)));
      showNotification({ title: 'Код отозван', message: 'Зарегистрироваться по нему больше нельзя', type: 'info' });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось отозвать код', type: 'error' });
    }
  };

  const searchUsers = async () => {
    try {
      const response = await api.get('/admin/users', { params: { query: userQuery.trim() } });
      setFoundUsers(response.data || []);
      if ((response.data || []).length === 0) {
        showNotification({ title: 'Никого не нашли', message: 'Проверь никнейм', type: 'info' });
      }
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось выполнить поиск', type: 'error' });
    }
  };

  const searchImportUsers = async () => {
    try {
      const response = await api.get('/admin/users', { params: { query: importQuery.trim() } });
      setImportUsers(response.data || []);
      if ((response.data || []).length === 0) {
        showNotification({ title: 'Никого не нашли', message: 'Проверь никнейм владельца', type: 'info' });
      }
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось выполнить поиск', type: 'error' });
    }
  };

  const issueResetLink = async (userId) => {    try {
      const response = await api.post(`/admin/users/${userId}/reset-link`);
      setResetLink(response.data);
      showNotification({ title: 'Ссылка готова', message: 'Передай её пользователю', type: 'success' });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось создать ссылку', type: 'error' });
    }
  };

  const toggleAdmin = async (found) => {
    const next = !found.isAdmin;
    try {
      const response = await api.post(`/admin/users/${found.id}/admin`, { isAdmin: next });
      setFoundUsers(prev => prev.map(item => (
        item.id === found.id ? { ...item, isAdmin: response.data.isAdmin } : item
      )));
      showNotification({
        title: next ? 'Права выданы' : 'Права сняты',
        message: next ? `${found.nickname} теперь администратор` : `${found.nickname} больше не администратор`,
        type: 'success'
      });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось изменить права', type: 'error' });
    }
  };

  const approveRequest = async (request) => {
    try {
      const response = await api.post(`/admin/contact-requests/${request.id}/approve`);
      setContactRequests(prev => prev.filter(item => item.id !== request.id));
      setFreshInvite(response.data);
      const list = await api.get('/admin/invites');
      setInvites(list.data || []);
      showNotification({
        title: 'Инвайт создан',
        message: `Скопируй код и отправь на ${request.contact}`,
        type: 'success'
      });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось одобрить заявку', type: 'error' });
    }
  };

  const rejectRequest = async (request) => {
    try {
      await api.post(`/admin/contact-requests/${request.id}/reject`);
      setContactRequests(prev => prev.filter(item => item.id !== request.id));
      showNotification({ title: 'Заявка отклонена', message: request.nickname, type: 'info' });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось отклонить заявку', type: 'error' });
    }
  };

  const saveTelegram = async (found) => {
    const value = tgDrafts[found.id] ?? found.telegram ?? '';
    try {
      const response = await api.post(`/admin/users/${found.id}/telegram`, { telegram: value });
      setFoundUsers(prev => prev.map(item => (
        item.id === found.id ? { ...item, telegram: response.data.telegram } : item
      )));
      setTgDrafts(prev => ({ ...prev, [found.id]: undefined }));
      showNotification({
        title: 'Телеграм сохранён',
        message: response.data.telegram ? `@${response.data.telegram}` : 'Контакт очищен',
        type: 'success'
      });
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось сохранить телеграм', type: 'error' });
    }
  };

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      showNotification({ title: 'Скопировано', message: label, type: 'success' });
    } catch {
      showNotification({ title: 'Не вышло скопировать', message: 'Выдели текст вручную', type: 'error' });
    }
  };

  if (loading) return <div className="loading">Загрузка...</div>;

  return (
    <div className="container admin-panel">
      <button onClick={() => navigate('/')} className="admin-back">← На главную</button>
      <p className="admin-kicker">Служебный раздел</p>
      <h1 className="admin-title">Админ-панель</h1>
      <p className="admin-welcome">{user?.nickname}</p>

      <div className="admin-section glass-card">
        <h2> Заявки на регистрацию ({contactRequests.length})</h2>
        <p className="admin-hint">
          Заявки со страницы «Связь с админами». Одобрение сразу создаёт инвайт-код —
          его нужно отправить по контакту из заявки.
        </p>

        {freshInvite && (
          <div className="admin-fresh">
            <p>
              Код для <strong>{freshInvite.nickname}</strong> (контакт: {freshInvite.contact}):
            </p>
            <div className="admin-codes">
              <code>{freshInvite.code}</code>
            </div>
            <button className="btn-approve" onClick={() => copyText(freshInvite.code, 'Код в буфере')}>
              Скопировать код
            </button>
          </div>
        )}

        {contactRequests.length === 0 ? (
          <p className="admin-empty">Новых заявок нет</p>
        ) : (
          <div className="admin-list">
            {contactRequests.map(request => (
              <div key={request.id} className="admin-item">
                <div className="admin-item-header">
                  <span className="admin-item-author"> {request.nickname}</span>
                  <span className="admin-item-film"> {request.contact}</span>
                </div>
                {request.message && <p className="admin-item-text">{request.message}</p>}
                <div className="admin-item-actions">
                  <button className="btn-approve" onClick={() => approveRequest(request)}> Выдать инвайт</button>
                  <button className="btn-reject" onClick={() => rejectRequest(request)}> Отклонить</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="admin-section glass-card">
        <h2> Инвайт-коды</h2>
        <p className="admin-hint">
          Один код — один аккаунт. Коды показываются один раз, в списке остаётся только префикс.
        </p>

        <div className="admin-form-row">
          <input
            type="number"
            min="1"
            max="50"
            value={inviteQuantity}
            onChange={(e) => setInviteQuantity(e.target.value)}
            aria-label="Сколько кодов выдать"
          />
          <input
            type="text"
            placeholder="Заметка (для себя)"
            value={inviteNote}
            onChange={(e) => setInviteNote(e.target.value)}
            maxLength={200}
          />
          <button className="btn-approve" onClick={createInvites}>Выдать коды</button>
        </div>

        {freshCodes.length > 0 && (
          <div className="admin-fresh">
            <p>Сохрани коды сейчас — потом их не показать:</p>
            <div className="admin-codes">
              {freshCodes.map(item => (
                <code key={item.code}>{item.code}</code>
              ))}
            </div>
            <button
              className="btn-approve"
              onClick={() => copyText(freshCodes.map(item => item.code).join('\n'), 'Все коды в буфере')}
            >
              Скопировать все
            </button>
          </div>
        )}

        {invites.length === 0 ? (
          <p className="admin-empty">Кодов пока нет</p>
        ) : (
          <div className="admin-list">
            {invites.map(invite => (
              <div key={invite.id} className="admin-item">
                <div className="admin-item-header">
                  <span className="admin-code">{invite.prefix}-••••</span>
                  <span className={`invite-status invite-${invite.status}`}>
                    {INVITE_STATUS_LABELS[invite.status] || invite.status}
                  </span>
                </div>
                {invite.note && <p className="admin-item-text">{invite.note}</p>}
                {invite.usedBy && <p className="admin-item-text">Выдал доступ: {invite.usedBy}</p>}
                <div className="admin-item-actions">
                  {invite.status === 'active' && (
                    <button className="btn-reject" onClick={() => revokeInvite(invite.id)}>Отозвать</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="admin-section glass-card">
        <h2> Импорт списка из Letterboxd</h2>
        <p className="admin-hint">
          Импорт от имени владельца: найдите пользователя, задайте название нового
          списка и загрузите CSV. Сначала показывается предпросмотр, список
          меняется только после «Применить».
        </p>

        <div className="admin-form-row">
          <input
            type="text"
            placeholder="Никнейм владельца списка"
            value={importQuery}
            onChange={(e) => setImportQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') searchImportUsers(); }}
          />
          <button className="btn-approve" onClick={searchImportUsers}>Найти</button>
        </div>

        {importUsers.length > 0 && (
          <div className="admin-list">
            {importUsers.map(found => (
              <div key={found.id} className="admin-item">
                <div className="admin-item-header">
                  <span className="admin-item-author"> {found.nickname}{found.isAdmin ? ' ' : ''}</span>
                  {importOwner?.id === found.id && <span className="admin-item-film">выбран</span>}
                </div>
                <div className="admin-item-actions">
                  <button className="btn-approve" onClick={() => setImportOwner(found)}>
                    Выбрать владельцем
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {importOwner && (
          <>
            <p className="admin-hint">
              Владелец: <strong>{importOwner.nickname}</strong>. Будет создан новый
              список; для существующего списка импорт доступен на его странице.
            </p>
            <div className="admin-form-row">
              <input
                type="text"
                placeholder="Название нового списка"
                value={importTitle}
                onChange={(e) => setImportTitle(e.target.value)}
                maxLength={120}
              />
              <button
                className="btn-approve"
                onClick={() => setImportOpen(true)}
                disabled={!importTitle.trim()}
              >
                Импорт из Letterboxd
              </button>
            </div>
          </>
        )}

        {importOpen && importOwner && (
          <ListImportModal
            isOpen
            admin
            ownerUserId={importOwner.id}
            newListTitle={importTitle.trim()}
            listTitle={importTitle.trim()}
            onClose={() => setImportOpen(false)}
          />
        )}
      </div>

      <div className="admin-section glass-card">
        <h2> Сброс пароля</h2>
        <p className="admin-hint">
          Письма сайт не отправляет: ссылку нужно передать пользователю самому.
        </p>

        <div className="admin-form-row">
          <input
            type="text"
            placeholder="Никнейм пользователя"
            value={userQuery}
            onChange={(e) => setUserQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') searchUsers(); }}
          />
          <button className="btn-approve" onClick={searchUsers}>Найти</button>
        </div>

        {foundUsers.map(found => (
          <div key={found.id} className="admin-item">
            <div className="admin-item-header">
              <span className="admin-item-author"> {found.nickname}{found.isAdmin ? ' ' : ''}</span>
            </div>
            <div className="admin-tg-row">
              <input
                type="text"
                placeholder="@telegram — виден на странице связи"
                value={tgDrafts[found.id] ?? found.telegram ?? ''}
                onChange={(e) => setTgDrafts(prev => ({ ...prev, [found.id]: e.target.value }))}
                maxLength={33}
              />
              <button className="btn-approve" onClick={() => saveTelegram(found)}>Сохранить TG</button>
            </div>
            <div className="admin-item-actions">
              <button className="btn-approve" onClick={() => issueResetLink(found.id)}>
                Выдать ссылку
              </button>
              <button className="btn-approve" onClick={() => toggleAdmin(found)}>
                {found.isAdmin ? 'Снять права' : 'Сделать админом'}
              </button>
            </div>
          </div>
        ))}

        {resetLink && (
          <div className="admin-fresh">
            <p>
              Ссылка для {resetLink.nickname}, действует до{' '}
              {new Date(resetLink.expiresAt).toLocaleString('ru-RU')}:
            </p>
            <code className="admin-reset-link">{resetLink.url}</code>
            <button className="btn-approve" onClick={() => copyText(resetLink.url, 'Ссылка в буфере')}>
              Скопировать ссылку
            </button>
          </div>
        )}
      </div>

      <div className="admin-section glass-card">
        <h2> Комментарии на модерации ({pendingComments.length})</h2>
        {pendingComments.length === 0 ? (
          <p className="admin-empty">Нет комментариев для проверки</p>
        ) : (
          <div className="admin-list">
            {pendingComments.map(c => (
              <div key={c._id} className="admin-item">
                <div className="admin-item-header">
                  <span className="admin-item-author"> {c.userId?.nickname || 'Пользователь'}</span>
                  <span className="admin-item-film"> {c.filmId?.title || 'Фильм'}</span>
                </div>
                <p className="admin-item-text">{c.text}</p>
                <div className="admin-item-actions">
                  <button className="btn-approve" onClick={() => approveComment(c._id)}> Одобрить</button>
                  <button className="btn-reject" onClick={() => rejectComment(c._id)}> Отклонить</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <section className="admin-section admin-reviews-section glass-card">
        <div className="admin-review-headline">
          <div>
            <p className="admin-section-kicker">Приём рецензий</p>
            <h2>
              Рецензии на модерации
              <span className="admin-count-badge">{pendingReviews.length}</span>
            </h2>
            <p className="admin-hint">
              Прочитайте текст, исправьте мат или опечатки, отметьте спойлер.
              При отклонении укажите причину — она сохранится и будет видна автору в профиле.
            </p>
          </div>
          <p className="admin-review-reminder">
            Без мата и оскорблений · без политики и запрещённых тем ·
            спойлеры — плашкой
          </p>
        </div>

        {pendingReviews.length === 0 ? (
          <div className="admin-review-empty">
            <span className="admin-review-empty-mark" aria-hidden="true">✓</span>
            <p>Очередь пуста — новых рецензий на проверке нет</p>
          </div>
        ) : (
          <div className="admin-review-list">
            {pendingReviews.map(review => {
              const author = review.userId || {};
              const film = review.filmId || {};
              const nickname = author.nickname || 'Пользователь';
              const initial = nickname.charAt(0).toUpperCase();
              const isEditing = editingReviewId === review._id;
              const isRejecting = rejectingReviewId === review._id;
              const isBusy = reviewBusyId === review._id;
              const draft = isEditing ? editReviewDraft : null;
              const draftTextLength = draft?.text?.trim().length || 0;
              const draftCanSave = Boolean(draft?.title?.trim()) && draftTextLength >= MIN_REVIEW_TEXT;

              return (
                <article
                  key={review._id}
                  className={`admin-review-card${isEditing ? ' is-editing' : ''}${isRejecting ? ' is-rejecting' : ''}`}
                >
                  <header className="admin-review-card-head">
                    <span className="admin-review-avatar" aria-hidden="true">{initial}</span>
                    <div className="admin-review-id">
                      <span className="admin-review-author">{nickname}</span>
                      <span className="admin-review-sub">
                        {film.title || 'Фильм'}
                        {film.year ? ` · ${film.year}` : ''}
                        {review.createdAt ? ` · ${formatReviewDate(review.createdAt)}` : ''}
                      </span>
                    </div>
                    <div className="admin-review-flags">
                      {review.isSpoiler && (
                        <span className="admin-flag admin-flag-spoiler">Спойлер</span>
                      )}
                      <span className="admin-flag admin-flag-pending">На модерации</span>
                    </div>
                  </header>

                  {isEditing ? (
                    <div className="admin-review-editor">
                      <label className="admin-field">
                        <span className="admin-field-label">Заголовок</span>
                        <input
                          type="text"
                          value={editReviewDraft.title}
                          maxLength={100}
                          onChange={event => setEditReviewDraft(prev => ({ ...prev, title: event.target.value }))}
                        />
                      </label>

                      <label className="admin-field">
                        <span className="admin-field-label">Текст рецензии</span>
                        <textarea
                          rows={10}
                          value={editReviewDraft.text}
                          maxLength={15000}
                          onChange={event => setEditReviewDraft(prev => ({ ...prev, text: event.target.value }))}
                        />
                        <span className={`admin-field-hint${draftTextLength < MIN_REVIEW_TEXT ? ' is-warning' : ''}`}>
                          {draftTextLength} / 15000 · минимум {MIN_REVIEW_TEXT} символов
                        </span>
                      </label>

                      <label className="admin-spoiler-toggle" htmlFor={`admin-review-spoiler-${review._id}`}>
                        <input
                          id={`admin-review-spoiler-${review._id}`}
                          type="checkbox"
                          checked={editReviewDraft.isSpoiler}
                          onChange={event => setEditReviewDraft(prev => ({ ...prev, isSpoiler: event.target.checked }))}
                        />
                        <span>Содержит спойлеры — скрыть текст под плашкой</span>
                      </label>

                      <div className="admin-review-editor-actions">
                        <button
                          type="button"
                          className="btn-approve"
                          onClick={() => saveReviewEdit(review)}
                          disabled={isBusy || !draftCanSave}
                        >
                          {isBusy ? 'Сохранение…' : 'Сохранить правки'}
                        </button>
                        <button
                          type="button"
                          className="btn-reject"
                          onClick={cancelEditReview}
                          disabled={isBusy}
                        >
                          Отмена
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <h3 className="admin-review-title">{review.title}</h3>
                      <p className="admin-review-text">{review.text}</p>

                      {!isRejecting && (
                        <div className="admin-review-actions">
                          <button
                            type="button"
                            className="btn-approve"
                            onClick={() => approveReview(review._id)}
                            disabled={isBusy}
                          >
                            Одобрить
                          </button>
                          <button
                            type="button"
                            className="btn-edit"
                            onClick={() => startEditReview(review)}
                            disabled={isBusy}
                          >
                            Редактировать
                          </button>
                          <button
                            type="button"
                            className="btn-edit"
                            onClick={() => toggleReviewSpoiler(review)}
                            disabled={isBusy}
                          >
                            {review.isSpoiler ? 'Снять спойлер' : 'Пометить спойлером'}
                          </button>
                          <button
                            type="button"
                            className="btn-reject"
                            onClick={() => startRejectReview(review)}
                            disabled={isBusy}
                          >
                            Отклонить
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {isRejecting && !isEditing && (
                    <div className="admin-reject-panel">
                      <p className="admin-reject-title">Почему отклоняем?</p>
                      <p className="admin-reject-hint">
                        Причина сохранится и будет видна автору в профиле — она поможет исправить рецензию.
                      </p>
                      <div className="admin-reason-presets">
                        {REJECT_REASON_PRESETS.map(preset => (
                          <button
                            type="button"
                            key={preset}
                            className={`admin-reason-chip${rejectReason === preset ? ' is-active' : ''}`}
                            aria-pressed={rejectReason === preset}
                            onClick={() => setRejectReason(preset)}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <textarea
                        className="admin-reason-input"
                        rows={2}
                        maxLength={500}
                        placeholder="Своя формулировка или выберите причину выше"
                        value={rejectReason}
                        onChange={event => setRejectReason(event.target.value)}
                      />
                      <div className="admin-reason-meta">{rejectReason.length} / 500</div>
                      <div className="admin-review-editor-actions">
                        <button
                          type="button"
                          className="btn-reject"
                          onClick={() => confirmRejectReview(review._id)}
                          disabled={isBusy}
                        >
                          {isBusy ? 'Отклонение…' : 'Отклонить рецензию'}
                        </button>
                        <button
                          type="button"
                          className="btn-edit"
                          onClick={cancelRejectReview}
                          disabled={isBusy}
                        >
                          Отмена
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="admin-section admin-reviews-section glass-card">
        <div className="admin-review-headline">
          <div>
            <p className="admin-section-kicker">Письма «Итогов года»</p>
            <h2>
              Тексты «После титров» на модерации
              <span className="admin-count-badge">{pendingYearReviews.length}</span>
            </h2>
            <p className="admin-hint">
              До одобрения посторонние видят на публичной странице только слово
              года и цифры. Письмо и цитата открываются после проверки;
              отклонённый текст автор увидит с причиной.
            </p>
          </div>
          <p className="admin-review-reminder">
            Без мата и оскорблений · без политики и запрещённых тем · без спойлеров к финалам
          </p>
        </div>

        {pendingYearReviews.length === 0 ? (
          <div className="admin-review-empty">
            <span className="admin-review-empty-mark" aria-hidden="true">✓</span>
            <p>Очередь пуста — писем на проверке нет</p>
          </div>
        ) : (
          <div className="admin-review-list">
            {pendingYearReviews.map(review => {
              const author = review.userId || {};
              const nickname = author.nickname || 'Пользователь';
              const initial = nickname.charAt(0).toUpperCase();
              const isRejecting = rejectingYearReviewId === review._id;
              const isBusy = yearReviewBusyId === review._id;
              return (
                <article
                  key={review._id}
                  className={`admin-review-card${isRejecting ? ' is-rejecting' : ''}`}
                >
                  <header className="admin-review-card-head">
                    <span className="admin-review-avatar" aria-hidden="true">{initial}</span>
                    <div className="admin-review-id">
                      <span className="admin-review-author">{nickname}</span>
                      <span className="admin-review-sub">
                        Итоги {review.year} года
                        {review.noteUpdatedAt ? ` · ${formatReviewDate(review.noteUpdatedAt)}` : ''}
                      </span>
                    </div>
                    <div className="admin-review-flags">
                      <span className="admin-flag admin-flag-pending">На модерации</span>
                    </div>
                  </header>

                  {review.word && (
                    <p className="admin-year-review-word">Слово года: {review.word}</p>
                  )}
                  {review.noteQuote && (
                    <blockquote className="admin-year-review-quote">{review.noteQuote}</blockquote>
                  )}
                  {review.note && (
                    <p className="admin-year-review-text">{review.note}</p>
                  )}

                  {!isRejecting && (
                    <div className="admin-review-actions">
                      <button
                        type="button"
                        className="btn-approve"
                        onClick={() => approveYearReview(review._id)}
                        disabled={isBusy}
                      >
                        Одобрить
                      </button>
                      <button
                        type="button"
                        className="btn-reject"
                        onClick={() => startRejectYearReview(review._id)}
                        disabled={isBusy}
                      >
                        Отклонить
                      </button>
                    </div>
                  )}

                  {isRejecting && (
                    <div className="admin-reject-panel">
                      <p className="admin-reject-title">Почему отклоняем?</p>
                      <p className="admin-reject-hint">
                        Причина сохранится и будет видна автору в итогах года — она поможет исправить текст.
                      </p>
                      <div className="admin-reason-presets">
                        {REJECT_REASON_PRESETS.map(preset => (
                          <button
                            type="button"
                            key={preset}
                            className={`admin-reason-chip${yearReviewRejectReason === preset ? ' is-active' : ''}`}
                            aria-pressed={yearReviewRejectReason === preset}
                            onClick={() => setYearReviewRejectReason(preset)}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <textarea
                        className="admin-reason-input"
                        rows={2}
                        maxLength={500}
                        placeholder="Своя формулировка или выберите причину выше"
                        value={yearReviewRejectReason}
                        onChange={event => setYearReviewRejectReason(event.target.value)}
                      />
                      <div className="admin-reason-meta">{yearReviewRejectReason.length} / 500</div>
                      <div className="admin-review-editor-actions">
                        <button
                          type="button"
                          className="btn-reject"
                          onClick={() => confirmRejectYearReview(review._id)}
                          disabled={isBusy}
                        >
                          {isBusy ? 'Отклонение…' : 'Отклонить текст'}
                        </button>
                        <button
                          type="button"
                          className="btn-edit"
                          onClick={() => {
                            setRejectingYearReviewId(null);
                            setYearReviewRejectReason('');
                          }}
                          disabled={isBusy}
                        >
                          Отмена
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default AdminPanel;
