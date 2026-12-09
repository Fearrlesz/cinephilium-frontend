import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../../api/client';
import Seo from '../../components/Seo/Seo';
import { absoluteUrl } from '../../utils/seo';
import PersonAvatar from '../../components/PersonAvatar/PersonAvatar';
import Filmography from '../../components/Filmography/Filmography';
import PageState from '../../components/PageState/PageState';
import { departmentLabel } from '../../utils/credits';
import './PersonPage.css';

const PAGE_SIZE = 24;

function isNotFound(error) {
  return error?.response?.status === 404;
}

function messageOf(error, fallback) {
  return error?.response?.data?.error || fallback;
}

function PersonPage() {
  const { id } = useParams();
  const [person, setPerson] = useState(null);
  const [status, setStatus] = useState('loading');
  const [personError, setPersonError] = useState('');
  const [films, setFilms] = useState([]);
  const [filmPaging, setFilmPaging] = useState(null);
  const [filmsLoading, setFilmsLoading] = useState(false);
  const [filmsError, setFilmsError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    setStatus('loading');
    setPerson(null);
    setPersonError('');
    setFilms([]);
    setFilmPaging(null);
    setFilmsError('');
    setFilmsLoading(true);

    (async () => {
      try {
        const response = await api.get(`/persons/${encodeURIComponent(id)}`);
        if (cancelled) return;
        setPerson(response.data);
        setStatus('ready');

        try {
          const filmsResponse = await api.get(
            `/persons/${encodeURIComponent(id)}/films`,
            { params: { page: 1, limit: PAGE_SIZE } }
          );
          if (cancelled) return;
          setFilms(filmsResponse.data.items || []);
          setFilmPaging(filmsResponse.data.pagination || null);
        } catch (error) {
          if (!cancelled) {
            setFilmsError(messageOf(error, 'Не удалось загрузить фильмографию'));
          }
        } finally {
          if (!cancelled) setFilmsLoading(false);
        }
      } catch (error) {
        if (cancelled) return;
        setFilmsLoading(false);
        if (isNotFound(error)) {
          setStatus('notfound');
        } else {
          setStatus('error');
          setPersonError(messageOf(error, 'Не удалось загрузить персону'));
        }
      }
    })();

    return () => { cancelled = true; };
  }, [id, retryKey]);

  const loadMore = async () => {
    if (!filmPaging || loadingMore) return;
    setLoadingMore(true);
    setFilmsError('');

    try {
      const response = await api.get(
        `/persons/${encodeURIComponent(id)}/films`,
        { params: { page: filmPaging.page + 1, limit: PAGE_SIZE } }
      );
      const incoming = response.data.items || [];
      setFilms(previous => {
        const seen = new Set(previous.map(film => String(film._id)));
        return [...previous, ...incoming.filter(film => !seen.has(String(film._id)))];
      });
      setFilmPaging(response.data.pagination || filmPaging);
    } catch (error) {
      setFilmsError(messageOf(error, 'Не удалось загрузить фильмографию'));
    } finally {
      setLoadingMore(false);
    }
  };

  if (status === 'loading') return <div className="loading">Загрузка...</div>;

  if (status === 'notfound') {
    return (
      <PageState
        title="Персона не найдена"
        text="Возможно, ссылка устарела или в титрах нет этой персоны."
        actionLabel="В каталог"
        actionTo="/catalog"
      />
    );
  }

  if (status === 'error') {
    return (
      <PageState
        kicker="Ошибка"
        title="Не удалось открыть страницу"
        text={personError}
        actionLabel="В каталог"
        actionTo="/catalog"
        onRetry={() => setRetryKey(key => key + 1)}
      />
    );
  }

  const personJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: person.name,
    url: absoluteUrl(`/person/${id}`),
    ...(person.department ? { jobTitle: departmentLabel(person.department) } : {}),
    ...(person.originalName && person.originalName !== person.name
      ? { alternateName: person.originalName }
      : {})
  };

  return (
    <div className="person-page">
      <Seo
        title={person.name}
        description={`${person.name}: фильмография и оценки фильмов на Cinephilium.`}
        type="profile"
        canonical={`/person/${id}`}
        jsonLd={personJsonLd}
      />
      <header className="person-hero">
        <div className="person-hero-in">
          <PersonAvatar
            path={person.profilePath}
            name={person.name}
            size={132}
            className="person-hero-avatar"
          />

          <div className="person-hero-text">
            <p className="person-kicker">Персона</p>
            <h1 className="person-name">{person.name}</h1>
            {person.originalName && person.originalName !== person.name && (
              <p className="person-original">{person.originalName}</p>
            )}

            <dl className="person-facts">
              {person.department && (
                <div>
                  <dt>Отдел</dt>
                  <dd>{departmentLabel(person.department)}</dd>
                </div>
              )}
              <div>
                <dt>Фильмов</dt>
                <dd>{person.filmographyCount ?? '—'}</dd>
              </div>
            </dl>
          </div>
        </div>
      </header>

      <div className="person-body">
        <Filmography
          films={films}
          pagination={filmPaging}
          loading={filmsLoading}
          error={filmsError}
          loadingMore={loadingMore}
          onLoadMore={loadMore}
          onRetry={() => setRetryKey(key => key + 1)}
          emptyText="Фильмов с участием этой персоны пока нет"
        />
      </div>
    </div>
  );
}

export default PersonPage;
