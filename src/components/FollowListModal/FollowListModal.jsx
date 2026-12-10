import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useInfiniteQuery } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import useModal from '../../hooks/useModal';
import './FollowListModal.css';

/**
 * Список подписчиков или подписок в модалке.
 *
 * DECISION: тот же useModal, что у остальных диалогов (Esc, focus-trap,
 * возврат фокуса), но собственный оверлей без backdrop-filter: дизайн-правила
 * проекта запрещают новые стеклянные эффекты.
 */
function FollowListModal({ userId, kind, onClose }) {
  const modalRef = useModal(onClose, true);
  const title = kind === 'followers' ? 'Подписчики' : 'Подписки';

  const query = useInfiniteQuery({
    queryKey: queryKeys.follows(userId, kind),
    queryFn: async ({ pageParam }) => {
      const response = await api.get(`/users/${userId}/${kind}`, {
        params: { page: pageParam, limit: 20 }
      });
      return response.data;
    },
    enabled: Boolean(userId),
    initialPageParam: 1,
    getNextPageParam: last => {
      const pagination = last?.pagination;
      if (!pagination || !pagination.pages) return undefined;
      return pagination.page < pagination.pages ? pagination.page + 1 : undefined;
    },
    staleTime: 30_000
  });

  const items = useMemo(
    () => (query.data?.pages || []).flatMap(page => page.items || []),
    [query.data]
  );
  const lastPage = query.data?.pages?.[query.data.pages.length - 1];
  const pagination = lastPage?.pagination || null;
  const errorMessage = query.error
    ? (query.error.response?.data?.error?.message
      || query.error.response?.data?.error
      || 'Не удалось загрузить список')
    : '';

  return (
    <div className="follow-modal-overlay" onClick={onClose}>
      <div
        className="follow-modal"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="follow-modal-title"
        onClick={event => event.stopPropagation()}
      >
        <button
          type="button"
          className="follow-modal-close"
          onClick={onClose}
          aria-label="Закрыть"
        >
          ×
        </button>

        <h2 className="follow-modal-title" id="follow-modal-title">
          {title}
          {pagination && <span className="follow-modal-total">{pagination.total}</span>}
        </h2>

        {query.isPending && <p className="follow-modal-state">Загрузка…</p>}
        {errorMessage && <p className="follow-modal-state is-error" role="alert">{errorMessage}</p>}
        {!query.isPending && !errorMessage && items.length === 0 && (
          <p className="follow-modal-state">
            {kind === 'followers' ? 'Подписчиков пока нет.' : 'Подписок пока нет.'}
          </p>
        )}

        {items.length > 0 && (
          <ul className="follow-modal-list">
            {items.map(item => (
              <li className="follow-modal-row" key={String(item.id)}>
                <Link to={`/user/${item.id}`} className="follow-modal-user" onClick={onClose}>
                  <span className="follow-modal-avatar" aria-hidden="true">
                    {(item.nickname || '?').charAt(0).toUpperCase()}
                  </span>
                  <span className="follow-modal-name">{item.nickname || 'Участник'}</span>
                </Link>
                {item.isFollowing && <span className="follow-modal-note">вы подписаны</span>}
              </li>
            ))}
          </ul>
        )}

        {query.hasNextPage && (
          <button
            type="button"
            className="follow-modal-more"
            onClick={() => query.fetchNextPage()}
            disabled={query.isFetchingNextPage}
          >
            {query.isFetchingNextPage ? 'Загрузка…' : 'Показать ещё'}
          </button>
        )}
      </div>
    </div>
  );
}

export default FollowListModal;
