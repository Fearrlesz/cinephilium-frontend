import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import FollowButton from '../../components/FollowButton/FollowButton';
import FollowListModal from '../../components/FollowListModal/FollowListModal';
import { formatDate } from '../../utils/ratingUtils';
import ProfileSettings from './ProfileSettings';
import ProfileFavorites from './ProfileFavorites';

function ProfileCard({ user, isOwnProfile, onPrivacyChange, onFollowChange }) {
  const [listKind, setListKind] = useState(null);

  if (!user) return null;

  const counters = user.counters || {};
  const ratingCount = (counters.ratings || 0) + (counters.vibes || 0);
  const achievementsCount = user.achievementsCount
    ?? (Array.isArray(user.achievements) ? user.achievements.length : 0);
  const pinned = user.pinnedAchievement;
  const hiddenForViewer = Boolean(user.isHidden) && !isOwnProfile;
  const targetUserId = user._id || user.id;

  // Аддитивные followersCount/followingCount из GET /users/:id; counters —
  // фолбэк для старых ответов и собственного /auth/me.
  const followersCount = user.followersCount ?? counters.followers ?? 0;
  const followingCount = user.followingCount ?? counters.following ?? 0;

  const stats = hiddenForViewer
    ? []
    : [
        { label: 'Оценки', value: ratingCount },
        { label: 'Рецензии', value: counters.reviewsApproved || 0 },
        { label: 'Комментарии', value: counters.commentsApproved || 0 },
        { label: 'Дневник', value: counters.watches || 0 },
        { label: 'Watchlist', value: counters.watchlist || 0 },
        { label: 'Понравившиеся', value: counters.filmLikes || 0 },
      ];

  return (
    <section className="profile-card" aria-label="Карточка профиля">
      <div className="profile-avatar" aria-hidden="true">
        {user.nickname?.[0]?.toUpperCase() || '?'}
      </div>

      <div className="profile-card-body">
        <div className="profile-name-row">
          <h1 className="profile-name">{user.nickname || 'Пользователь'}</h1>
          {user.isAdmin && <span className="profile-badge">Админ</span>}
          {user.isExclusive && (
            <span className="profile-badge profile-badge--exclusive">
              Архитектор Синефилиума
            </span>
          )}
          {isOwnProfile && <span className="profile-own">Это вы</span>}
          {!hiddenForViewer && pinned && (
            <Link
              className="profile-pinned"
              to="?tab=achievements"
              title="Закреплённое достижение"
            >
              <span className="profile-pinned-mark" aria-hidden="true">◆</span>
              <span>{pinned}</span>
            </Link>
          )}
          {isOwnProfile && <ProfileSettings onPrivacyChange={onPrivacyChange} />}
        </div>

        {hiddenForViewer && (
          <p className="profile-hidden-note">
            Профиль скрыт. Показаны только ник и аватар.
          </p>
        )}

        {isOwnProfile && user.isHidden && (
          <p className="profile-hidden-note">
            Профиль скрыт от других. Вы видите его полностью.
          </p>
        )}

        {!hiddenForViewer && user.registeredAt && (
          <p className="profile-registered">
            Зарегистрирован {formatDate(user.registeredAt)}
          </p>
        )}

        {!hiddenForViewer && (
          <div className="profile-stats">
            {stats.map(stat => (
              <div className="profile-stat" key={stat.label}>
                <span className="profile-stat-label">{stat.label}</span>
                <strong className="profile-stat-value">{stat.value}</strong>
              </div>
            ))}
          </div>
        )}

        {!hiddenForViewer && (
          <div className="profile-social">
            <button
              type="button"
              className="profile-social-btn"
              onClick={() => setListKind('followers')}
            >
              <span className="profile-social-label">Подписчики</span>
              <strong className="profile-social-value">{followersCount}</strong>
            </button>

            <button
              type="button"
              className="profile-social-btn"
              onClick={() => setListKind('following')}
            >
              <span className="profile-social-label">Подписки</span>
              <strong className="profile-social-value">{followingCount}</strong>
            </button>

            {!isOwnProfile && targetUserId && (
              <FollowButton
                userId={targetUserId}
                initialFollowing={Boolean(user.isFollowing)}
                onChanged={onFollowChange}
              />
            )}
          </div>
        )}

        {!hiddenForViewer && (
          <div className="profile-achievement-row">
            {!pinned && (
              <span className="profile-pinned-empty">Достижение не закреплено</span>
            )}
            <Link className="profile-achievements-link" to="?tab=achievements">
              Достижения <span className="profile-ach-count">{achievementsCount}</span>
            </Link>
            {isOwnProfile && (
              <Link
                className="profile-year-link"
                to={`/me/year/${new Date().getFullYear()}`}
              >
                Итоги года
              </Link>
            )}
          </div>
        )}

        {!hiddenForViewer && targetUserId && (
          <ProfileFavorites userId={targetUserId} />
        )}
      </div>

      {listKind && targetUserId && (
        <FollowListModal
          userId={targetUserId}
          kind={listKind}
          onClose={() => setListKind(null)}
        />
      )}
    </section>
  );
}

export default ProfileCard;
