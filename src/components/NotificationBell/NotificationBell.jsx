import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import useCurrentUser from '../../hooks/useCurrentUser';
import useNotifications from '../../hooks/useNotifications';
import { getTimeAgo } from '../../utils/ratingUtils';
import './NotificationBell.css';

function NotificationBell() {
  const { user } = useCurrentUser();
  const { items, unreadCount, isLoading, refetch } = useNotifications({ enabled: Boolean(user) });
  const queryClient = useQueryClient();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => { setOpen(false); }, [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = event => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const markRead = useMutation({
    mutationFn: payload => api.post('/notifications/read', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    }
  });

  if (!user) return null;

  const badge = unreadCount > 99 ? '99+' : String(unreadCount);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) refetch();
  };

  const handleItemClick = item => {
    if (!item.readAt) markRead.mutate({ ids: [item.id] });
    setOpen(false);
  };

  const itemBody = item => (
    <>
      <span className="bell-item-message">{item.message}</span>
      <span className="bell-item-meta">
        {item.actor?.nickname && <span className="bell-item-actor">{item.actor.nickname}</span>}
        {item.film?.title && <span className="bell-item-film">{item.film.title}</span>}
        <span className="bell-item-time">{getTimeAgo(item.createdAt)}</span>
      </span>
    </>
  );

  return (
    <div className="bell" ref={rootRef}>
      <button
        type="button"
        ref={buttonRef}
        className="bell-btn"
        aria-label={unreadCount > 0
          ? `Уведомления, непрочитанных: ${unreadCount}`
          : 'Уведомления'}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={handleToggle}
      >
        <svg className="bell-svg" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3a5 5 0 0 0-5 5v3.5L5 15h14l-2-3.5V8a5 5 0 0 0-5-5Z" />
          <path d="M9.5 18a2.5 2.5 0 0 0 5 0" />
        </svg>
        {unreadCount > 0 && <span className="bell-badge">{badge}</span>}
      </button>

      {open && (
        <div className="bell-pop" role="menu" aria-label="Уведомления">
          <div className="bell-pop-head">
            <span className="bell-pop-title">Уведомления</span>
            {unreadCount > 0 && (
              <button
                type="button"
                className="bell-mark"
                onClick={() => markRead.mutate({ all: true })}
                disabled={markRead.isPending}
              >
                Отметить всё прочитанным
              </button>
            )}
          </div>

          {isLoading && <p className="bell-empty">Загрузка…</p>}
          {!isLoading && items.length === 0 && (
            <p className="bell-empty">Пока нет уведомлений.</p>
          )}

          {!isLoading && items.length > 0 && (
            <ul className="bell-list">
              {items.map(item => (
                <li key={String(item.id)}>
                  {item.href ? (
                    <Link
                      to={item.href}
                      className={`bell-item${item.readAt ? '' : ' is-unread'}`}
                      onClick={() => handleItemClick(item)}
                    >
                      {itemBody(item)}
                    </Link>
                  ) : (
                    <div className={`bell-item${item.readAt ? '' : ' is-unread'}`}>
                      {itemBody(item)}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
