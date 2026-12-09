import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import useCurrentUser from '../../hooks/useCurrentUser';
import ProfileView from './ProfileView';
import './ProfilePage.css';

// Метаданные ставит ProfileView с noindex: /profile закрыт от индексации.
//
// DECISION: свой профиль больше не запрашивает /auth/me сам — сессию знает
// useCurrentUser (staleTime: Infinity, сбрасывается authSync), поэтому переход
// «форум → профиль» не делает лишний запрос. initialUser = кэшированный me.
function ProfilePage() {
  const navigate = useNavigate();
  const { user, isLoading } = useCurrentUser();

  useEffect(() => {
    if (!isLoading && !user) navigate('/login', { replace: true });
  }, [isLoading, user, navigate]);

  if (isLoading) return <div className="loading">Загрузка…</div>;
  if (!user) return null;

  return (
    <ProfileView
      userId={user._id || user.id}
      isOwnProfile
      initialUser={user}
    />
  );
}

export default ProfilePage;
