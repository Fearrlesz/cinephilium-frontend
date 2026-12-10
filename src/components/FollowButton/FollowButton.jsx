import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import './FollowButton.css';

/**
 * Кнопка подписки на чужой профиль.
 *
 * DECISION: состояние переключается оптимистично после ответа сервера, а
 * профиль инвалидируется: счётчики подписчиков меняются и в карточке, и в
 * открытом списке. Подписка/отписка на бэкенде идемпотентна, поэтому двойной
 * клик не создаёт второй запрос с другим смыслом.
 */
function FollowButton({ userId, initialFollowing = false, onChanged }) {
  const queryClient = useQueryClient();
  const [following, setFollowing] = useState(Boolean(initialFollowing));
  const [error, setError] = useState('');

  useEffect(() => {
    setFollowing(Boolean(initialFollowing));
    setError('');
  }, [initialFollowing, userId]);

  const mutation = useMutation({
    mutationFn: next => (
      next
        ? api.post(`/users/${userId}/follow`)
        : api.delete(`/users/${userId}/follow`)
    ),
    onSuccess: (response, next) => {
      setFollowing(next);
      setError('');
      onChanged?.(next, response.data);
      queryClient.invalidateQueries({ queryKey: queryKeys.profile(userId) });
    },
    onError: err => {
      const message = err.response?.data?.error?.message
        || err.response?.data?.error
        || 'Не удалось сохранить подписку';
      setError(message);
    }
  });

  const handleClick = () => {
    setError('');
    mutation.mutate(!following);
  };

  return (
    <div className="follow-button">
      <button
        type="button"
        className={`follow-btn${following ? ' is-on' : ''}`}
        onClick={handleClick}
        disabled={mutation.isPending}
        aria-pressed={following}
      >
        {mutation.isPending ? 'Сохраняем…' : (following ? 'Вы подписаны' : 'Подписаться')}
      </button>
      {error && <p className="follow-error" role="alert">{error}</p>}
    </div>
  );
}

export default FollowButton;
