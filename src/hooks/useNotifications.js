import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api, { getAccessToken } from '../api/client';
import { queryKeys } from '../api/queryKeys';

/**
 * Личные уведомления.
 *
 * DECISION: один запрос GET /notifications?limit=10 вместо двух (список +
 * count): бэкенд уже возвращает unreadCount, а колокольчику нужны оба числа
 * одновременно. Опрос — 60 секунд и только при видимой вкладке, без
 * websocket: это дешевле, чем держать соединение, и не требует нового
 * инфраструктурного слоя.
 */
export function useNotifications({ enabled = true } = {}) {
  const [isVisible, setIsVisible] = useState(() => (
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  ));

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVisibilityChange = () => setIsVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const query = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: async () => {
      const response = await api.get('/notifications', { params: { limit: 10 } });
      return response.data;
    },
    enabled: enabled && Boolean(getAccessToken()),
    staleTime: 30_000,
    refetchInterval: isVisible ? 60_000 : false,
    refetchIntervalInBackground: false,
    retry: false
  });

  return {
    items: query.data?.items || [],
    unreadCount: query.data?.unreadCount || 0,
    isLoading: query.isPending,
    refetch: query.refetch
  };
}

export default useNotifications;
