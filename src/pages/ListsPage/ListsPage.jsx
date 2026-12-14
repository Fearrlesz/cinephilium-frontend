import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../api/client';
import { queryKeys } from '../../api/queryKeys';
import { getErrorMessage } from '../../utils/apiError';
import { openLoginPrompt } from '../../utils/authPrompt';
import useCurrentUser from '../../hooks/useCurrentUser';
import { useNotification } from '../../context/NotificationContext';
import Seo from '../../components/Seo/Seo';
import ListCard from '../../components/ListCard/ListCard';
import './ListsPage.css';

async function fetchLists(featuredOnly) {
  const { data } = featuredOnly
    ? await api.get('/lists/featured', { params: { limit: 50 } })
    : await api.get('/lists', { params: { limit: 50 } });
  return {
    lists: Array.isArray(data?.lists) ? data.lists : [],
    pagination: data?.pagination || null
  };
}

/**
 * Каталог списков. Публичные подборки видят все, свои приватные — владелец.
 * Создание списка доступно только авторизованному; гостю показываем окно
 * входа вместо формы, чтобы не уводить со страницы.
 */
function ListsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useCurrentUser();
  const { showNotification } = useNotification();

  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const listsQuery = useQuery({
    queryKey: featuredOnly ? queryKeys.listsFeatured : queryKeys.lists(),
    queryFn: () => fetchLists(featuredOnly),
    staleTime: 60_000
  });

  const lists = listsQuery.data?.lists || [];

  const openCreate = () => {
    if (!user) {
      openLoginPrompt('lists');
      return;
    }
    setCreating(true);
    setFormError('');
  };

  const submit = async event => {
    event.preventDefault();
    if (saving) return;

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Название не должно быть пустым');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const { data } = await api.post('/lists', {
        title: cleanTitle,
        description: description.trim(),
        isPublic
      });
      const created = data?.list;
      await queryClient.invalidateQueries({ queryKey: ['lists'] });
      showNotification({
        title: 'Список создан',
        message: 'Добавьте фильмы на странице списка',
        type: 'success'
      });
      navigate(`/list/${created?._id || created?.id}`);
    } catch (error) {
      const message = getErrorMessage(error, 'Не удалось создать список');
      setFormError(message);
      showNotification({ title: 'Ошибка', message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="lists-page">
      <Seo
        title="Списки фильмов"
        description="Подборки фильмов от участников Cinephilium: кураторские списки, тематические коллекции и любимые фильмы."
        canonical="/lists"
      />

      <header className="lists-head">
        <div>
          <p className="lists-kicker">Подборки</p>
          <h1 className="lists-title">Списки фильмов</h1>
          <p className="lists-lead">
            Кураторские и зрительские подборки. Список можно клонировать себе
            и выгрузить в CSV для Letterboxd.
          </p>
        </div>
        <button type="button" className="lists-create-btn" onClick={openCreate}>
          Создать список
        </button>
      </header>

      {creating && (
        <form className="lists-form" onSubmit={submit} aria-label="Новый список">
          <div className="lists-form-field">
            <label htmlFor="list-create-title">Название</label>
            <input
              id="list-create-title"
              value={title}
              onChange={event => setTitle(event.target.value)}
              maxLength={120}
              autoFocus
              required
            />
          </div>
          <div className="lists-form-field">
            <label htmlFor="list-create-desc">Описание</label>
            <textarea
              id="list-create-desc"
              value={description}
              onChange={event => setDescription(event.target.value)}
              rows={3}
              maxLength={2000}
            />
          </div>
          <label className="lists-check">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={event => setIsPublic(event.target.checked)}
            />
            <span>Публичный список</span>
          </label>

          {formError && <p className="lists-error" role="alert">{formError}</p>}

          <div className="lists-form-actions">
            <button type="submit" className="lists-submit" disabled={saving}>
              {saving ? 'Создаём…' : 'Создать'}
            </button>
            <button
              type="button"
              className="lists-cancel"
              onClick={() => setCreating(false)}
              disabled={saving}
            >
              Отмена
            </button>
          </div>
        </form>
      )}

      <div className="lists-filters" role="tablist" aria-label="Фильтр списков">
        <button
          type="button"
          role="tab"
          aria-selected={!featuredOnly}
          className={`lists-filter${!featuredOnly ? ' is-active' : ''}`}
          onClick={() => setFeaturedOnly(false)}
        >
          Все списки
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={featuredOnly}
          className={`lists-filter${featuredOnly ? ' is-active' : ''}`}
          onClick={() => setFeaturedOnly(true)}
        >
          Выбор редакции
        </button>
      </div>

      {listsQuery.isPending && (
        <div className="lists-status">Загружаем списки…</div>
      )}

      {listsQuery.isError && (
        <div className="lists-status lists-status--error" role="alert">
          {getErrorMessage(listsQuery.error, 'Не удалось загрузить списки')}
          <button type="button" className="lists-retry" onClick={() => listsQuery.refetch()}>
            Повторить
          </button>
        </div>
      )}

      {!listsQuery.isPending && !listsQuery.isError && lists.length === 0 && (
        <div className="lists-status">
          {featuredOnly
            ? 'Выбор редакции пока пуст.'
            : 'Списков пока нет. Создайте первый.'}
        </div>
      )}

      {lists.length > 0 && (
        <div className="lists-grid">
          {lists.map(list => <ListCard key={list._id || list.id} list={list} />)}
        </div>
      )}
    </div>
  );
}

export default ListsPage;
