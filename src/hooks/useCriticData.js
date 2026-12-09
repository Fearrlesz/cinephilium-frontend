import { useQuery } from '@tanstack/react-query';
import api from '../api/client';
import { queryKeys } from '../api/queryKeys';
import { getUserIdByNickname } from '../api/critics';
import { CRITIC_NICKNAME, CRITIC_REVIEWS } from '../utils/mockCriticData';

/**
 * Данные страницы «Архитектора».
 *
 * ДО: lookup по нику → профиль → N запросов GET /films/:id только ради постеров
 * рецензий (N+1 на каждую рецензию).
 *
 * ПОСЛЕ: один query (['critic']) = lookup по нику + один батч `GET /films?ids=…`
 * (часть 3, лимит 50, сохраняет порядок). Профиль по нику здесь не нужен:
 * карточка героя показывает только ник/аватар, а `isExclusive` для этой
 * страницы известен по определению — она и есть страница Архитектора
 * (CRITIC_NICKNAME === EXCLUSIVE_NICKNAME на бэкенде).
 *
 * DECISION: массив ratings из старого профиля больше не приходит (B9/1B:
 * карточка профиля отдаёт только счётчики), поэтому блока топ-5 фактически не
 * было — сохраняем пустой topMovies, чтобы не менять разметку страницы.
 */
export default function useCriticData() {
  const criticQuery = useQuery({
    queryKey: queryKeys.critic,
    queryFn: async () => {
      const { data: basic } = await getUserIdByNickname(CRITIC_NICKNAME);

      const filmIds = CRITIC_REVIEWS
        .map(review => review.filmId)
        .filter(Boolean);

      let reviewPosters = {};
      if (filmIds.length > 0) {
        const { data: batch } = await api.get('/films', {
          params: { ids: filmIds.join(',') }
        });
        reviewPosters = (batch?.films || []).reduce((acc, film) => {
          if (film?._id && film.poster) acc[film._id] = film.poster;
          return acc;
        }, {});
      }

      return {
        critic: {
          id: basic?._id || basic?.id,
          _id: basic?._id || basic?.id,
          nickname: basic?.nickname || CRITIC_NICKNAME,
          avatar: basic?.avatar || null,
          isExclusive: true
        },
        reviewPosters
      };
    },
    staleTime: 10 * 60_000
  });

  return {
    critic: criticQuery.data?.critic ?? null,
    ratings: [],
    topMovies: [],
    reviewPosters: criticQuery.data?.reviewPosters ?? {},
    loading: criticQuery.isPending,
    error: criticQuery.error
      ? criticQuery.error.response?.data?.error || 'Не удалось загрузить данные критика'
      : null,
    refetch: criticQuery.refetch
  };
}
