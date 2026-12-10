import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';

const PRIVACY_ROWS = [
  {
    field: 'hideProfile',
    label: 'Скрыть профиль',
    hint: 'Другие увидят только ник и аватар. Ваши оценки и дневник останутся видны вам.',
  },
  {
    field: 'hideFromFeed',
    label: 'Не показывать в ленте',
    hint: 'Ваши оценки, рецензии и отметки не появятся в «Последних событиях».',
  },
];

const NOTIFICATION_ROWS = [
  {
    field: 'inApp',
    label: 'Уведомления в приложении',
    hint: 'Колокольчик в шапке: лайки, комментарии, подписки и решения модерации.',
  },
  {
    field: 'telegram',
    label: 'Дайджест в Telegram',
    hint: 'Раз в неделю — топ-5 событий от тех, на кого вы подписаны.',
  },
];

function ProfileSettings({ onPrivacyChange }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [privacy, setPrivacy] = useState(null);
  const [notifications, setNotifications] = useState(null);
  const [telegramLinked, setTelegramLinked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || (privacy && notifications)) return undefined;

    let cancelled = false;
    setLoading(true);
    setError('');

    Promise.all([
      api.get('/users/me/privacy'),
      api.get('/users/me/notifications')
    ])
      .then(([privacyResponse, notificationResponse]) => {
        if (cancelled) return;
        setPrivacy(privacyResponse.data);
        setNotifications(notificationResponse.data);
        setTelegramLinked(Boolean(notificationResponse.data?.telegramLinked));
      })
      .catch(() => {
        if (!cancelled) setError('Не удалось загрузить настройки');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [open, privacy, notifications]);

  const toggle = async (kind, field) => {
    const state = kind === 'privacy' ? privacy : notifications;
    if (!state || saving) return;

    const previous = Boolean(state[field]);
    const nextValue = !previous;
    const setState = kind === 'privacy' ? setPrivacy : setNotifications;
    const key = `${kind}.${field}`;

    setError('');
    setSaving(key);
    setState(current => ({ ...current, [field]: nextValue }));

    try {
      if (kind === 'privacy') {
        await api.put('/users/me/privacy', { [field]: nextValue });
        onPrivacyChange?.(field, nextValue);
      } else {
        await api.put('/users/me/notifications', { [field]: nextValue });
        // /auth/me хранит settings в том же кэше: после сохранения он должен
        // совпадать с тем, что показано в панели.
        queryClient.invalidateQueries({ queryKey: queryKeys.me });
      }
    } catch (err) {
      setState(current => ({ ...current, [field]: previous }));
      setError(
        err.response?.data?.error?.message
        || err.response?.data?.error
        || 'Не удалось сохранить настройку'
      );
    } finally {
      setSaving('');
    }
  };

  const renderRows = (rows, kind, source) => rows.map(row => {
    const checked = Boolean(source[row.field]);
    const busy = saving === `${kind}.${row.field}`;
    const hint = kind === 'notifications' && row.field === 'telegram' && !telegramLinked
      ? `${row.hint} Telegram не указан — дайджест не придёт.`
      : row.hint;

    return (
      <div className="profile-settings-row" key={`${kind}.${row.field}`}>
        <div className="profile-settings-copy">
          <span className="profile-settings-label">{row.label}</span>
          <span className="profile-settings-hint">{hint}</span>
        </div>
        <button
          type="button"
          className={`profile-switch${checked ? ' is-on' : ''}`}
          role="switch"
          aria-checked={checked}
          aria-label={row.label}
          disabled={Boolean(saving)}
          onClick={() => toggle(kind, row.field)}
        >
          <span className="profile-switch-knob" aria-hidden="true" />
        </button>
        {busy && <span className="profile-settings-saving">Сохраняем…</span>}
      </div>
    );
  });

  return (
    <div className="profile-settings">
      <button
        type="button"
        className="profile-edit"
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
      >
        {open ? 'Закрыть' : 'Настройки'}
      </button>

      {open && (
        <div className="profile-settings-panel">
          {loading && <p className="profile-settings-hint">Загружаем…</p>}
          {error && <p className="profile-settings-error" role="alert">{error}</p>}

          {privacy && (
            <>
              <p className="profile-settings-title">Приватность</p>
              {renderRows(PRIVACY_ROWS, 'privacy', privacy)}
            </>
          )}

          {notifications && (
            <>
              <p className="profile-settings-title is-sub">Уведомления</p>
              {renderRows(NOTIFICATION_ROWS, 'notifications', notifications)}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default ProfileSettings;
