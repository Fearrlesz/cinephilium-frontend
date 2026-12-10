import { useCallback, useMemo } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../../api/client';
import { queryKeys } from '../../../api/queryKeys';
import { useCurrentUser } from '../../../hooks/useCurrentUser';

const COMMENTS_LIMIT = 10;
const REVIEWS_LIMIT = 10;
const USERS_LIMIT = 20;

/**
 * Текст ошибки запроса или пустая строка, если ошибки нет.
 *
 * DECISION: без `if (!err) return ''` фолбэк возвращался всегда — даже когда
 * запрос не падал. Первая страница списков приходит в бандле (initialData),
 * отдельный запрос при этом не уходит, `query.error` === null, и секции
 * рисовали «Не удалось загрузить комментарии/рецензии/оценивших» рядом с
 * корректными данными.
 */
export function errorMessage(err, fallback) {
  if (!err) return '';
  return err.response?.data?.error || fallback;
}

// Один запрос на экран: бандл уже содержит фильм, состояние зрителя и первые
// страницы трёх списков. Всё, что было пятью параллельными загрузчиками,
// приходит здесь.
export async function fetchFilmPage(filmId) {
  const { data } = await api.get(`/films/${filmId}/page`, {
    params: {
      commentLimit: COMMENTS_LIMIT,
      reviewLimit: REVIEWS_LIMIT,
      usersLimit: USERS_LIMIT
    }
  });
  return data;
}

function mergePages(data) {
  return (data?.pages || []).flatMap(page => page.items || []);
}

function lastPagination(data) {
  const pages = data?.pages || [];
  return pages.length > 0 ? pages[pages.length - 1].pagination : null;
}

// Лайк по элементу ленты: правим и корневые элементы, и ответы, чтобы
// оптимистичный клик не «отскакивал» после ответа сервера.
function toggleLikeInItems(items, itemId, userId) {
  return items.map(item => {
    let next = item;
    if (String(item._id) === String(itemId)) {
      const likes = Array.isArray(item.likes) ? item.likes : [];
      const hasLike = likes.some(id => String(id?._id || id) === String(userId));
      next = {
        ...item,
        likes: hasLike
          ? likes.filter(id => String(id?._id || id) !== String(userId))
          : [...likes, userId]
      };
    }
    if (Array.isArray(next.replies) && next.replies.length > 0) {
      next = { ...next, replies: toggleLikeInItems(next.replies, itemId, userId) };
    }
    return next;
  });
}

/**
 * Данные страницы фильма.
 *
 * DECISION: хук вызывается только после того, как бандл уже загружен (см.
 * FilmPageContent). Это не стилистика: initialData для useInfiniteQuery
 * вычисляется при монтировании, и если смонтировать ленты раньше бандла,
 * каждая из них сходит за первой страницей сама — вместо одного запроса
 * получилось бы три.
 *
 * Первая страница каждого списка приходит из бандла (initialData), «ещё» —
 * обычный fetch страницы N. Поэтому первый заход — ровно один запрос.
 */
function useFilmData(filmId, bundle, pageError = null) {
  const queryClient = useQueryClient();
  const { user: currentUser } = useCurrentUser();

  const pageKey = queryKeys.filmPage(filmId);
  const commentsKey = queryKeys.comments(filmId);
  const reviewsKey = queryKeys.reviews(filmId);
  const usersKey = queryKeys.filmUsers(filmId);

  const commentsQuery = useInfiniteQuery({
    queryKey: commentsKey,
    queryFn: async ({ pageParam = 1 }) => {
      const { data } = await api.get('/comments', {
        params: { targetType: 'film', targetId: filmId, page: pageParam, limit: COMMENTS_LIMIT }
      });
      return { items: data?.items || [], pagination: data?.pagination || null };
    },
    initialPageParam: 1,
    getNextPageParam: last => {
      const pagination = last?.pagination;
      return pagination && pagination.page < pagination.pages ? pagination.page + 1 : undefined;
    },
    initialData: { pages: [bundle.comments], pageParams: [1] },
    staleTime: 60_000
  });

  const reviewsQuery = useInfiniteQuery({
    queryKey: reviewsKey,
    queryFn: async ({ pageParam = 1 }) => {
      const { data } = await api.get(`/reviews/${filmId}`, {
        params: { page: pageParam, limit: REVIEWS_LIMIT }
      });
      return { items: data?.reviews || [], pagination: data?.pagination || null };
    },
    initialPageParam: 1,
    getNextPageParam: last => {
      const pagination = last?.pagination;
      return pagination && pagination.page < pagination.pages ? pagination.page + 1 : undefined;
    },
    initialData: { pages: [bundle.reviews], pageParams: [1] },
    staleTime: 60_000
  });

  const usersQuery = useInfiniteQuery({
    queryKey: usersKey,
    queryFn: async ({ pageParam = 1 }) => {
      const { data } = await api.get(`/films/${filmId}/users`, {
        params: { page: pageParam, limit: USERS_LIMIT }
      });
      return { items: data?.users || [], pagination: data?.pagination || null };
    },
    initialPageParam: 1,
    getNextPageParam: last => {
      const pagination = last?.pagination;
      return pagination && pagination.page < pagination.pages ? pagination.page + 1 : undefined;
    },
    initialData: { pages: [{ items: bundle.users.items, pagination: bundle.users.pagination }], pageParams: [1] },
    staleTime: 60_000
  });

  const patchBundle = useCallback(updater => {
    queryClient.setQueryData(pageKey, old => (old ? updater(old) : old));
  }, [queryClient, pageKey]);

  // Оптимистичная запись оценки в кэш: гейты комментариев/рецензий читают
  // film.userRating, панель оценки — userRating, и оба обновляются сразу.
  const setUserRating = useCallback(rating => {
    patchBundle(old => ({
      ...old,
      user: { ...old.user, userRating: rating || null },
      film: { ...old.film, userRating: rating || null }
    }));
  }, [patchBundle]);

  const updateViewer = useCallback(partial => {
    patchBundle(old => ({
      ...old,
      user: { ...old.user, ...partial },
      film: {
        ...old.film,
        ...(partial.liked !== undefined ? { liked: partial.liked } : null),
        ...(partial.inWatchlist !== undefined ? { inWatchlist: partial.inWatchlist } : null),
        ...(partial.watched !== undefined ? { watched: partial.watched } : null),
        ...(partial.likesCount !== undefined ? { likesCount: partial.likesCount } : null)
      }
    }));
  }, [patchBundle]);

  // После оценки/лайка фильма: фоновое обновление бандла (данные уже есть,
  // скелетон не показывается) и карточки фильма в каталоге.
  const reloadFilm = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: pageKey });
    queryClient.invalidateQueries({ queryKey: queryKeys.film(filmId) });
  }, [queryClient, pageKey, filmId]);

  const reloadUsers = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: pageKey });
    queryClient.invalidateQueries({ queryKey: queryKeys.filmUsers(filmId) });
  }, [queryClient, pageKey, filmId]);

  const refreshComments = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: commentsKey });
    queryClient.invalidateQueries({ queryKey: pageKey });
  }, [queryClient, commentsKey, pageKey]);

  const refreshReviews = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: reviewsKey });
    queryClient.invalidateQueries({ queryKey: pageKey });
  }, [queryClient, reviewsKey, pageKey]);

  const likeComment = useCallback(async commentId => {
    const userId = currentUser?._id;
    if (userId) {
      queryClient.setQueryData(commentsKey, old => (old ? {
        ...old,
        pages: old.pages.map(page => ({ ...page, items: toggleLikeInItems(page.items, commentId, userId) }))
      } : old));
    }
    await api.post(`/comments/${commentId}/like`);
    // Сервер — авторитет по составу likes: сверяем фоном, без мигания списка.
    queryClient.invalidateQueries({ queryKey: commentsKey });
  }, [queryClient, commentsKey, currentUser?._id]);

  const likeReview = useCallback(async reviewId => {
    const userId = currentUser?._id;
    if (userId) {
      queryClient.setQueryData(reviewsKey, old => (old ? {
        ...old,
        pages: old.pages.map(page => ({ ...page, items: toggleLikeInItems(page.items, reviewId, userId) }))
      } : old));
    }
    await api.post(`/reviews/${reviewId}/like`);
    queryClient.invalidateQueries({ queryKey: reviewsKey });
  }, [queryClient, reviewsKey, currentUser?._id]);

  const addComment = useCallback(async text => {
    const { data } = await api.post('/comments', { filmId, text });
    if (data?._id) {
      // Оптимистично ставим свой комментарий первым: сервер вернул его с
      // populated userId, поэтому лента выглядит как после полной загрузки.
      queryClient.setQueryData(commentsKey, old => (old ? {
        ...old,
        pages: old.pages.map((page, index) => (index === 0
          ? {
            ...page,
            items: [data, ...page.items],
            pagination: page.pagination
              ? { ...page.pagination, total: (page.pagination.total || 0) + 1 }
              : page.pagination
          }
          : page))
      } : old));
    }
    refreshComments();
    return data;
  }, [filmId, queryClient, commentsKey, refreshComments]);

  const addReview = useCallback(async payload => {
    const { data } = await api.post('/reviews', { filmId, ...payload });
    refreshReviews();
    return data;
  }, [filmId, refreshReviews]);

  const film = useMemo(() => {
    if (!bundle?.film) return null;
    const viewer = bundle.user || {};
    return {
      ...bundle.film,
      liked: Boolean(viewer.liked),
      inWatchlist: Boolean(viewer.inWatchlist),
      watchlisted: Boolean(viewer.inWatchlist),
      watched: Boolean(viewer.watched),
      userRating: viewer.userRating || null
    };
  }, [bundle]);

  const errors = {
    film: errorMessage(pageError, ''),
    filmUsers: errorMessage(usersQuery.error, 'Не удалось загрузить список оценивших.'),
    comments: errorMessage(commentsQuery.error, 'Не удалось загрузить комментарии.'),
    reviews: errorMessage(reviewsQuery.error, 'Не удалось загрузить рецензии.')
  };

  return {
    film,
    viewer: bundle?.user || null,
    loading: !bundle,
    errors,
    userRating: bundle?.user?.userRating || null,
    setUserRating,
    updateViewer,

    filmUsers: mergePages(usersQuery.data),
    filmUsersPagination: lastPagination(usersQuery.data),
    loadingMoreFilmUsers: usersQuery.isFetchingNextPage,
    loadMoreFilmUsers: usersQuery.fetchNextPage,

    comments: mergePages(commentsQuery.data),
    commentsPagination: lastPagination(commentsQuery.data),
    loadingMoreComments: commentsQuery.isFetchingNextPage,
    loadMoreComments: commentsQuery.fetchNextPage,

    reviews: mergePages(reviewsQuery.data),
    reviewsPagination: lastPagination(reviewsQuery.data),
    loadingMoreReviews: reviewsQuery.isFetchingNextPage,
    loadMoreReviews: reviewsQuery.fetchNextPage,

    currentUser,
    reloadFilm,
    reloadUsers,
    refreshComments,
    refreshReviews,
    likeComment,
    likeReview,
    addComment,
    addReview
  };
}

// Ошибка самого бандла приходит третьим аргументом из FilmPage: кэш
// react-query хранит данные, а не ошибку, и дублировать её в хуке незачем.

export default useFilmData;
