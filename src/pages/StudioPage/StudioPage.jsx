import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../../api/client';
import Seo from '../../components/Seo/Seo';
import { absoluteUrl } from '../../utils/seo';
import Filmography from '../../components/Filmography/Filmography';
import PageState from '../../components/PageState/PageState';
import { getPosterUrl } from '../../utils/posterUrl';
import './StudioPage.css';

const PAGE_SIZE = 24;

function isNotFound(error) {
  return error?.response?.status === 404;
}

function messageOf(error, fallback) {
  return error?.response?.data?.error || fallback;
}

function monogramOf(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return words.slice(0, 2).map(word => word[0].toUpperCase()).join('');
}

function StudioLogo({ path, name }) {
  const [failed, setFailed] = useState(false);

  if (!path || failed) {
    return <span className="studio-monogram" aria-hidden="true">{monogramOf(name)}</span>;
  }

  return (
    <img
      className="studio-logo"
      src={getPosterUrl(path, 'w185')}
      alt={`Логотип ${name}`}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

function StudioPage() {
  const { id } = useParams();
  const [studio, setStudio] = useState(null);
  const [status, setStatus] = useState('loading');
  const [studioError, setStudioError] = useState('');
  const [films, setFilms] = useState([]);
  const [filmPaging, setFilmPaging] = useState(null);
  const [filmsLoading, setFilmsLoading] = useState(false);
  const [filmsError, setFilmsError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    setStatus('loading');
    setStudio(null);
    setStudioError('');
    setFilms([]);
    setFilmPaging(null);
    setFilmsError('');
    setFilmsLoading(true);

    (async () => {
      try {
        const response = await api.get(`/studios/${encodeURIComponent(id)}`);
        if (cancelled) return;
        setStudio(response.data);
        setStatus('ready');

        try {
          const filmsResponse = await api.get(
            `/studios/${encodeURIComponent(id)}/films`,
            { params: { page: 1, limit: PAGE_SIZE } }
          );
          if (cancelled) return;
          setFilms(filmsResponse.data.items || []);
          setFilmPaging(filmsResponse.data.pagination || null);
        } catch (error) {
          if (!cancelled) {
            setFilmsError(messageOf(error, 'Не удалось загрузить фильмы студии'));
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
          setStudioError(messageOf(error, 'Не удалось загрузить студию'));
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
        `/studios/${encodeURIComponent(id)}/films`,
        { params: { page: filmPaging.page + 1, limit: PAGE_SIZE } }
      );
      const incoming = response.data.items || [];
      setFilms(previous => {
        const seen = new Set(previous.map(film => String(film._id)));
        return [...previous, ...incoming.filter(film => !seen.has(String(film._id)))];
      });
      setFilmPaging(response.data.pagination || filmPaging);
    } catch (error) {
      setFilmsError(messageOf(error, 'Не удалось загрузить фильмы студии'));
    } finally {
      setLoadingMore(false);
    }
  };

  if (status === 'loading') return <div className="loading">Загрузка...</div>;

  if (status === 'notfound') {
    return (
      <PageState
        title="Студия не найдена"
        text="Возможно, ссылка устарела или у этой студии нет фильмов в каталоге."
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
        text={studioError}
        actionLabel="В каталог"
        actionTo="/catalog"
        onRetry={() => setRetryKey(key => key + 1)}
      />
    );
  }

  return (
    <div className="studio-page">
      <Seo
        title={studio.name}
        description={`${studio.name}: фильмы студии и оценки сообщества Cinephilium.`}
        type="website"
        canonical={`/studio/${id}`}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: studio.name,
          url: absoluteUrl(`/studio/${id}`),
          ...(studio.country ? { address: { '@type': 'PostalAddress', addressCountry: studio.country } } : {})
        }}
      />
      <header className="studio-hero">
        <div className="studio-hero-in">
          <div className="studio-logo-box">
            <StudioLogo key={studio.id || id} path={studio.logoPath} name={studio.name} />
          </div>

          <div className="studio-hero-text">
            <p className="studio-kicker">Студия</p>
            <h1 className="studio-name">{studio.name}</h1>

            <dl className="studio-facts">
              {studio.country && (
                <div>
                  <dt>Страна</dt>
                  <dd>{studio.country}</dd>
                </div>
              )}
              <div>
                <dt>Фильмов</dt>
                <dd>{studio.filmsCount ?? '—'}</dd>
              </div>
            </dl>
          </div>
        </div>
      </header>

      <div className="studio-body">
        <Filmography
          title="Фильмы студии"
          films={films}
          pagination={filmPaging}
          loading={filmsLoading}
          error={filmsError}
          loadingMore={loadingMore}
          onLoadMore={loadMore}
          onRetry={() => setRetryKey(key => key + 1)}
          emptyText="Фильмов этой студии в каталоге пока нет"
        />
      </div>
    </div>
  );
}

export default StudioPage;
