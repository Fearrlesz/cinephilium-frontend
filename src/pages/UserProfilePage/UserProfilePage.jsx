import React from 'react';
import { useParams } from 'react-router-dom';
import useCurrentUser from '../../hooks/useCurrentUser';
import ProfileView from '../ProfilePage/ProfileView';

// Метаданные ставит ProfileView: только он знает никнейм и видимость профиля.
//
// DECISION: «свой ли это профиль» определяется по кэшированной сессии
// (useCurrentUser), без отдельного GET /auth/me на каждое открытие /user/:id.
function UserProfilePage() {
  const { id } = useParams();
  const { user } = useCurrentUser();

  const currentUserId = user?._id || user?.id;
  const isOwnProfile = Boolean(currentUserId) && String(currentUserId) === String(id);

  return (
    <ProfileView
      key={id}
      userId={id}
      isOwnProfile={isOwnProfile}
    />
  );
}

export default UserProfilePage;
