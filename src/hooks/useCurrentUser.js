import { useQuery } from '@tanstack/react-query';
import api, { getAccessToken } from '../api/client';
import { queryKeys } from '../api/queryKeys';

/**
 * Текущий пользователь из единственного запроса /auth/me на сессию.
 *
 * staleTime: Infinity — осознанное исключение из «персональные данные не
 * кэшировать дольше 60 секунд». /auth/me — не данные о человеке, а идентичность
 * сессии: она не меняется без login/logout/refresh. Инвалидацию выполняет
 * authSync (src/api/authSync.js) по AUTH_CHANGED_EVENT/AUTH_LOGOUT_EVENT,
 * поэтому «одна сессия — один запрос» достигается без устаревания данных.
 *
 * 401 трактуется как «гость»: interceptor уже почистил сессию, повторять
 * запрос и сыпать ошибкой в консоль незачем.
 */
export function useCurrentUser({ enabled = true } = {}) {
  const query = useQuery({
    queryKey: queryKeys.me,
    queryFn: async () => {
      try {
        const { data } = await api.get('/auth/me');
        return data;
      } catch (error) {
        if (error.response?.status === 401) return null;
        throw error;
      }
    },
    enabled: enabled && Boolean(getAccessToken()),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false
  });

  return {
    user: query.data ?? null,
    isAuthenticated: Boolean(query.data),
    isAdmin: Boolean(query.data?.isAdmin),
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    refetch: query.refetch
  };
}

export default useCurrentUser;
