import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import { queryKeys } from '../api/queryKeys';
import { getTimeAgo } from '../utils/ratingUtils';

const VALID_EVENT_TYPES = ['rating', 'vibe', 'review', 'comment', 'film_add', 'achievement'];

// Лента событий полностью серверная: бэкенд сам создаёт события при оценках,
// рецензиях, комментариях и модерации.
//
// DECISION: события живут в общем кэше react-query (queryKeys.events), а не в
// локальном useState. Из-за этого главная и страница фильма делят один список
// (addEvent пишет в тот же кэш), а возврат на главную не перезапрашивает ленту.
// Опрос — раз в 60 секунд и только при видимой вкладке: refetchInterval: false
// в фоне, плюс refetchIntervalInBackground: false страхует от тика в бэкграунде.
// enabled: false — странице нужен только addEvent (оптимистичная запись в кэш),
// а сама лента не читается. Так страница фильма не платит лишним GET /events
// и укладывается в «один запрос на экран».
function useActivityEvents({ enabled = true } = {}) {
  const queryClient = useQueryClient();
  const [isVisible, setIsVisible] = useState(() => (
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  ));

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVisibilityChange = () => setIsVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const eventsQuery = useQuery({
    queryKey: queryKeys.events,
    queryFn: async () => {
      const response = await api.get('/events');
      if (!Array.isArray(response.data)) return [];
      return response.data.map(event => ({
        ...event,
        time: event.time || getTimeAgo(event.createdAt) || 'только что',
        _synced: true
      }));
    },
    staleTime: 30_000,
    enabled,
    refetchInterval: isVisible ? 60_000 : false,
    refetchIntervalInBackground: false
  });

  const events = eventsQuery.data || [];

  // Локальное «оптимистичное» событие: сервер пришлёт настоящее при следующем
  // обновлении ленты, поэтому запрос на создание не отправляем.
  const addEvent = useCallback(async (eventData) => {
    if (!eventData.type || !VALID_EVENT_TYPES.includes(eventData.type)) {
      console.error('Некорректный тип события:', eventData.type);
      return false;
    }
    if (!eventData.user) {
      console.error('Не указан пользователь события');
      return false;
    }

    const filmId = eventData.filmId || eventData.metadata?.filmId || eventData.film?._id || eventData.film;
    if (eventData.type !== 'achievement' && !filmId) {
      console.error('Для события типа', eventData.type, 'не указан filmId');
      return false;
    }

    const newEvent = {
      _id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
      _synced: false,
      time: 'только что',
      createdAt: new Date().toISOString(),
      ...eventData,
      filmId: filmId || 'system'
    };

    queryClient.setQueryData(queryKeys.events, old => [newEvent, ...(old || [])].slice(0, 50));
    // Кэш помечаем устаревшим: на главной лента перезапросится и покажет
    // настоящее событие с сервера вместо локальной копии. Если главная не
    // открыта, запрос не уйдёт — данные обновятся при следующем монтировании.
    queryClient.invalidateQueries({ queryKey: queryKeys.events, refetchType: 'active' });
    return true;
  }, [queryClient]);

  const removeEvent = useCallback(async (eventId) => {
    // Серверные эндпоинты удаления событий не поддерживаются — скрываем локально.
    queryClient.setQueryData(queryKeys.events, old => (old || []).filter(event => event._id !== eventId));
  }, [queryClient]);

  const syncPendingEvents = useCallback(async () => {}, []);

  return {
    events,
    loading: eventsQuery.isPending,
    error: eventsQuery.error ? 'Не удалось загрузить события' : null,
    addEvent,
    removeEvent,
    refresh: eventsQuery.refetch,
    pendingEvents: 0,
    syncPendingEvents
  };
}

export default useActivityEvents;
