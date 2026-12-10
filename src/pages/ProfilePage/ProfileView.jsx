import React, { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import Seo from '../../components/Seo/Seo';
import TasteMap from '../../components/TasteMap/TasteMap';
import { absoluteUrl } from '../../utils/seo';
import ProfileCard from './ProfileCard';
import ProfileTabs from './ProfileTabs';
import './ProfilePage.css';

async function fetchProfile(userId) {
  const { data } = await api.get(`/users/${userId}`);
  return { user: data?.user || null };
}

/**
 * Профиль (свой и публичный).
 *
 * DECISION: карточка профиля живёт в общем кэше (['profile', id], 60 секунд).
 * Приватность/закреплённое достижение/счётчики патчим прямо в кэш, а не в
 * локальный state — тогда вкладки и шапка читают один источник и переключение
 * вкладок назад не требует сети.
 */
function ProfileView({ userId, isOwnProfile, initialUser = null }) {
  const queryClient = useQueryClient();

  const profileQuery = useQuery({
    queryKey: queryKeys.profile(userId),
    queryFn: () => fetchProfile(userId),
    enabled: Boolean(userId),
    initialData: initialUser ? { user: initialUser } : undefined,
    staleTime: 60_000
  });

  const user = profileQuery.data?.user || null;

  const patchUser = useCallback(updater => {
    if (!userId) return;
    queryClient.setQueryData(queryKeys.profile(userId), current => (
      current?.user ? { ...current, user: updater(current.user) } : current
    ));
  }, [queryClient, userId]);

  const handlePrivacyChange = useCallback((field, value) => {
    if (field !== 'hideProfile') return;
    patchUser(current => ({ ...current, isHidden: value }));
  }, [patchUser]);

  const handlePinnedChange = useCallback(value => {
    patchUser(current => ({ ...current, pinnedAchievement: value }));
  }, [patchUser]);

  const handleWatchlistRemoved = useCallback(() => {
    patchUser(current => ({
      ...current,
      counters: {
        ...(current.counters || {}),
        watchlist: Math.max(0, (current.counters?.watchlist || 0) - 1)
      }
    }));
  }, [patchUser]);

  // Подписка/отписка: сервер уже вернул новый followersCount, поэтому патчим
  // карточку сразу, не ожидая refetch профиля.
  const handleFollowChange = useCallback((following, data) => {
    patchUser(current => ({
      ...current,
      isFollowing: following,
      followersCount: data?.followersCount ?? current.followersCount,
      counters: {
        ...(current.counters || {}),
        followers: data?.followersCount ?? current.counters?.followers
      }
    }));
  }, [patchUser]);

  const handleWatchRemoved = useCallback(() => {
    patchUser(current => ({
      ...current,
      counters: {
        ...(current.counters || {}),
        watches: Math.max(0, (current.counters?.watches || 0) - 1)
      }
    }));
  }, [patchUser]);

  if (!userId) {
    return (
      <div className="profile-page">
        <p className="profile-error" role="alert">Профиль не найден</p>
      </div>
    );
  }

  if (profileQuery.isLoading) {
    return (
      <div className="profile-page">
        <div className="profile-skeleton profile-skeleton--card" aria-label="Загрузка">
          <div className="profile-skel-card">
            <div className="profile-skel-line profile-skel-line--wide" />
            <div className="profile-skel-line" />
            <div className="profile-skel-line profile-skel-line--short" />
          </div>
        </div>
      </div>
    );
  }

  if (profileQuery.error || !user) {
    const notFound = profileQuery.error?.response?.status === 404;
    const message = notFound
      ? 'Пользователь не найден'
      : 'Не удалось загрузить профиль';
    return (
      <div className="profile-page">
        <p className="profile-error" role="alert">
          {notFound ? message : `${message}. `}
          {!notFound && (
            <button type="button" className="link-btn" onClick={() => profileQuery.refetch()}>
              Повторить
            </button>
          )}
        </p>
      </div>
    );
  }

  const targetUserId = user._id || user.id;

  const hiddenForViewer = Boolean(user.isHidden) && !isOwnProfile;
  const nickname = user.nickname || 'Участник';

  // DECISION: скрытый профиль и свой собственный не индексируются. Скрытый —
  // потому что privacy.hideProfile означает «не показывать меня», и попадание
  // в индекс Google этому прямо противоречит; свой — потому что /profile
  // целиком закрыт в robots.txt.
  const noindex = hiddenForViewer || Boolean(isOwnProfile);

  return (
    <div className="profile-page">
      <Seo
        title={noindex ? 'Профиль участника' : `${nickname} — профиль участника`}
        description={
          hiddenForViewer
            ? 'Профиль участника Cinephilium скрыт настройками приватности.'
            : `Оценки, рецензии и статистика участника ${nickname} на Cinephilium.`
        }
        type="profile"
        canonical={`/user/${targetUserId}`}
        noindex={noindex}
        jsonLd={noindex ? null : {
          '@context': 'https://schema.org',
          '@type': 'ProfilePage',
          url: absoluteUrl(`/user/${targetUserId}`),
          mainEntity: {
            '@type': 'Person',
            name: nickname,
            identifier: String(targetUserId)
          }
        }}
      />
      <ProfileCard
        user={user}
        isOwnProfile={isOwnProfile}
        onPrivacyChange={handlePrivacyChange}
        onFollowChange={handleFollowChange}
      />

      {/* Карта вкуса — только владельцу: это агрегаты его оценок, не публичная
          статистика профиля. */}
      {isOwnProfile && <TasteMap enabled={isOwnProfile} />}

      {!hiddenForViewer && (
        <ProfileTabs
          userId={targetUserId}
          isOwnProfile={isOwnProfile}
          counters={user.counters}
          pinnedAchievement={user.pinnedAchievement}
          onPinnedChange={handlePinnedChange}
          onWatchlistRemoved={handleWatchlistRemoved}
          onWatchRemoved={handleWatchRemoved}
        />
      )}
    </div>
  );
}

export default ProfileView;
