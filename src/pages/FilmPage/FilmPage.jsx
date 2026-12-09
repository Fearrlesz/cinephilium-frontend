import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useNotification } from '../../context/NotificationContext';
import useActivityEvents from '../../hooks/useActivityEvents';
import Seo from '../../components/Seo/Seo';
import { buildMovieJsonLd, buildReviewJsonLd, filmOgImage, truncateDescription } from '../../utils/seo';
import api from '../../api/client';
import { openLoginPrompt } from '../../utils/authPrompt';
import { getGrade, formatVibe } from '../../utils/scoring';
import { getPosterUrl, handleImgError } from '../../utils/posterUrl';
import { normalizeCredit, normalizeCredits, normalizeStudios, splitCredits } from '../../utils/credits';
import FilmInfo from './components/FilmInfo/FilmInfo';
import FilmActions from './components/FilmActions/FilmActions';
import RatingSection from './components/RatingSection/RatingSection';
import CommentsSection from './components/CommentsSection/CommentsSection';
import ReviewsSection from './components/ReviewsSection/ReviewsSection';
import UsersList from './components/UsersList/UsersList';
import Credits from './components/Credits/Credits';
import useFilmData from './hooks/useFilmData';
import RatingDetailsModal from '../../components/RatingDetailsModal/RatingDetailsModal';
import useModal from '../../hooks/useModal';
import './FilmPage.css';

function FilmPageSkeleton() {
  return (
    <div className="film-page film-page--skeleton" aria-busy="true" aria-label="Загрузка фильма">
      <section className="film-hero">
        <div className="film-hero-in">
          <div className="film-poster-col">
            <div className="film-skel film-skel--poster" />
          </div>
          <div className="film-skel-info">
            <div className="film-skel film-skel--kicker" />
            <div className="film-skel film-skel--title" />
            <div className="film-skel film-skel--meta" />
            <div className="film-skel film-skel--actions" />
          </div>
        </div>
      </section>

      <main className="film-layout">
        <div className="film-main">
          <div className="film-skel film-skel--block" />
          <div className="film-skel film-skel--block" />
          <div className="film-skel film-skel--block" />
        </div>
        <aside className="film-side">
          <div className="film-skel film-skel--side" />
          <div className="film-skel film-skel--side" />
        </aside>
      </main>
    </div>
  );
}

function FilmPage() {
  const { id } = useParams();
  const { showNotification } = useNotification();
  const { addEvent } = useActivityEvents();
  const [selectedRating, setSelectedRating] = useState(null);
  const [showUsersModal, setShowUsersModal] = useState(false);
  const usersModalRef = useModal(() => setShowUsersModal(false), showUsersModal);

  const {
    film,
    loading,
    errors,
    userRating,
    setUserRating,
    filmUsers,
    setFilmUsers,
    filmUsersPagination,
    comments,
    setComments,
    commentsPagination,
    reviews,
    setReviews,
    reviewsPagination,
    loadingMore,
    currentUser,
    loadFilm,
    loadFilmUsers,
    loadMoreFilmUsers,
    loadComments,
    loadMoreComments,
    loadReviews,
    loadMoreReviews,
    loadCurrentUser
  } = useFilmData(id);

  // Заголовок и метаданные ставит <Seo /> ниже: до ответа API он не рендерится,
  // поэтому вкладка не мигает «undefined», а старые og:* не остаются в <head>.

  useEffect(() => {
    loadFilm();
    loadFilmUsers();
    loadComments();
    loadReviews();
    loadCurrentUser();
  }, [id]);

  const addComment = async (text) => {
    if (!localStorage.getItem('token')) {
      // F-AUTH: вместо перехода на /login показываем окно входа поверх
      // страницы — читать дальше и закрыть его можно без потери контекста.
      openLoginPrompt('comment');
      return { ok: false, code: 'UNAUTHORIZED', message: 'Войдите, чтобы комментировать' };
    }
    try {
      // DECISION: API-CONTRACT.md описывает { targetType, targetId, text }, но
      // работающий код и бэкенд используют { filmId, text }. Верил коду.
      await api.post('/comments', { filmId: id, text });
      await loadComments();
      if (currentUser && film) {
        await addEvent({
          type: 'comment',
          user: currentUser.nickname,
          film: film.title,
          filmId: film._id
        });
      }
      showNotification({ title: 'Комментарий добавлен', message: 'Ваш комментарий опубликован', type: 'success' });
      return { ok: true };
    } catch (err) {
      const code = err.response?.data?.errorCode;
      const message = err.response?.data?.error || 'Не удалось добавить комментарий';

      // DECISION: F2/3B — 403 ловим по errorCode, не по тексту. Inline-гейт
      // рисует CommentsSection, поэтому глобальную модалку здесь не показываем.
      if (code === 'RATING_REQUIRED_FOR_COMMENT') {
        return {
          ok: false,
          code,
          message: 'Чтобы комментировать, оцените фильм'
        };
      }

      showNotification({ title: 'Ошибка', message, type: 'error' });
      return { ok: false, code, message };
    }
  };

  // DECISION: F2/2A — «Оценить» из гейта комментариев скроллит к блоку оценки
  // на этой же странице. RatingSection.jsx (F1) не трогаем, поэтому ищем его
  // по существующему классу .rating-section.
  const scrollToRating = () => {
    const section = document.querySelector('.rating-section');
    if (!section) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  };

  const requireAuth = () => {
    // F-AUTH: watchlist/«хочу посмотреть» без аккаунта — окно поверх страницы.
    openLoginPrompt('watch');
  };

  const likeComment = async (commentId) => {
    if (!localStorage.getItem('token')) {
      openLoginPrompt('like');
      return;
    }
    try {
      await api.post(`/comments/${commentId}/like`);
      await loadComments();
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось поставить лайк', type: 'error' });
    }
  };

  const addReview = async (title, text, isSpoiler = false) => {
    if (!localStorage.getItem('token')) {
      openLoginPrompt('review');
      return { ok: false, code: 'UNAUTHORIZED', message: 'Войдите, чтобы написать рецензию' };
    }
    try {
      // DECISION: F3/7 — ratingId убран: по B4 сервер сам берёт Rating
      // пользователя. isSpoiler — B4, булево в теле POST /api/reviews.
      await api.post('/reviews', {
        filmId: id,
        title,
        text,
        isSpoiler: Boolean(isSpoiler)
      });
      await loadReviews();
      if (currentUser && film) {
        await addEvent({
          type: 'review',
          user: currentUser.nickname,
          film: film.title,
          filmId: film._id
        });
      }
      showNotification({ title: 'Рецензия добавлена!', message: 'Ваша рецензия опубликована', type: 'success' });
      return { ok: true };
    } catch (err) {
      const code = err.response?.data?.errorCode;
      const message = err.response?.data?.error || 'Не удалось добавить рецензию';

      // DECISION: F3/3A — 403 ловим по errorCode, не по тексту. Inline-гейт
      // рисует ReviewsSection, поэтому глобальную модалку здесь не показываем.
      if (code === 'FULL_RATING_REQUIRED_FOR_REVIEW') {
        return {
          ok: false,
          code,
          message: 'Рецензия доступна после полной оценки — 15 критериев'
        };
      }

      showNotification({ title: 'Ошибка', message, type: 'error' });
      return { ok: false, code, message };
    }
  };

  // F3/2A: после сохранения полной оценки из модалки ReviewsSection
  // обновляем film.userRating и список оценивших, чтобы гейт снялся без reload.
  const handleRatingSaved = (rating) => {
    setUserRating(rating);
    loadFilm({ silent: true });
    loadFilmUsers();
  };

  const likeReview = async (reviewId) => {
    if (!localStorage.getItem('token')) {
      openLoginPrompt('like');
      return;
    }
    try {
      await api.post(`/reviews/${reviewId}/like`);
      await loadReviews();
    } catch (err) {
      showNotification({ title: 'Ошибка', message: err.response?.data?.error || 'Не удалось поставить лайк', type: 'error' });
    }
  };

  const openRatingDetails = async (ratingData) => {
    try {
      if (ratingData.base1 && ratingData.base1.length === 5) {
        setSelectedRating(ratingData);
        return;
      }
      const response = await api.get(`/ratings/${ratingData._id}/details`);
      setSelectedRating(response.data);
    } catch (err) {
      console.error('Ошибка загрузки деталей оценки:', err);
      showNotification({ title: 'Ошибка', message: 'Не удалось загрузить детали оценки', type: 'error' });
    }
  };

  if (loading) return <FilmPageSkeleton />;
  if (errors.film && !film) {
    return (
      <div className="film-page film-load-state">
        <p className="film-load-error" role="alert">{errors.film}</p>
        <button type="button" className="btn-ghost" onClick={() => loadFilm()}>
          Повторить
        </button>
      </div>
    );
  }
  if (!film) return <div className="error">Фильм не найден</div>;

  const posterUrl = getPosterUrl(film.poster);
  // DECISION: фон hero — только широкий кадр из TMDB, без fallback на постер:
  // вертикальный постер в роли фона выглядит как растянутая картинка.
  // Предпочитаем кадр без языка (обычно без надписей), иначе первый доступный.
  const backdrops = (film.media?.backdrops || []).filter(item => item?.filePath);
  const backdropPath = film.backdrop
    || (backdrops.find(item => !item.lang) || backdrops[0])?.filePath
    || '';
  const hasBackdrop = Boolean(backdropPath);
  const backdropUrl = hasBackdrop ? getPosterUrl(backdropPath, 'w1280') : '';
  const genres = film.genres || [];
  // Старые фильмы приходят со строками в director/actors, новые — с объектами
  // credits. normalizeCredit приводит оба варианта к { id, name }. В сайдбаре
  // держим пять актёров, как в легаси-поле actors, но берём их из credits,
  // чтобы у имён был id для перехода на /person/:id.
  const { cast: creditCast, crew: creditCrew } = splitCredits(film.credits);
  const director = creditCrew.find(person => person.job === 'Director') || normalizeCredit(film.director);
  const actorCredits = creditCast.length > 0 ? creditCast.slice(0, 5) : normalizeCredits(film.actors);
  const studios = normalizeStudios(film.studios);

  // Метаданные: заголовок, описание, OG-картинка от бэкенда и schema.org.
  // AggregateRating внутри buildMovieJsonLd появляется только при fullCount > 0.
  const seoTitle = `${film.title}${film.year ? ` (${film.year})` : ''} — оценки и рецензии`;
  const seoDescription = truncateDescription(film.description, 160)
    || `${film.title}: оценки, рецензии и обсуждение на Cinephilium.`;
  const movieJsonLd = buildMovieJsonLd(film, { cast: actorCredits, director });
  const reviewJsonLd = (reviews || [])
    .slice(0, 3)
    .map(review => buildReviewJsonLd(review, film))
    .filter(Boolean);

  return (
    <div className="film-page">
      <Seo
        title={seoTitle}
        description={seoDescription}
        image={filmOgImage(film)}
        type="video.movie"
        canonical={`/film/${film._id || id}`}
        jsonLd={[movieJsonLd, ...reviewJsonLd]}
      />
      <section className={`film-hero ${hasBackdrop ? '' : 'no-image'}`}>
        <div
          className={`film-hero-bd ${hasBackdrop ? 'has-image' : ''}`}
          style={hasBackdrop ? { backgroundImage: `url("${backdropUrl}")` } : undefined}
          aria-hidden="true"
        />

        <div className="film-hero-in">
          <div className="film-poster-col">
            <div className="film-poster">
              <img src={posterUrl} alt={film.title} onError={handleImgError} />
            </div>
          </div>

          <FilmInfo film={film}>
            <RatingSection
              film={film}
              userRating={userRating}
              setUserRating={setUserRating}
              reloadFilm={loadFilm}
              reloadUsers={loadFilmUsers}
              showNotification={showNotification}
              currentUser={currentUser}
            />

            <FilmActions
              film={film}
              currentUser={currentUser}
              onRequireAuth={requireAuth}
            />
          </FilmInfo>
        </div>
      </section>

      <main className="film-layout">
        <div className="film-main">
          <UsersList
            filmUsers={filmUsers}
            usersLoading={false}
            error={errors.filmUsers}
            onShowUsers={() => setShowUsersModal(true)}
            onOpenRatingDetails={openRatingDetails}
          />

          <Credits film={film} />

          {film.trailer && (
            <section className="film-trailer">
              <h2 className="sec-title">Трейлер</h2>
              <iframe
                src={film.trailer}
                title="Трейлер" allowFullScreen
                sandbox="allow-scripts allow-same-origin allow-presentation"
              />
            </section>
          )}

          <ReviewsSection
            reviews={reviews}
            reviewsPagination={reviewsPagination}
            loadingMore={loadingMore.reviews}
            onLoadMoreReviews={loadMoreReviews}
            error={errors.reviews}
            currentUser={currentUser}
            film={film}
            userRating={userRating}
            onAddReview={addReview}
            onLikeReview={likeReview}
            onRatingSaved={handleRatingSaved}
            showNotification={showNotification}
          />

          <CommentsSection
            comments={comments}
            commentsPagination={commentsPagination}
            loadingMore={loadingMore.comments}
            onLoadMoreComments={loadMoreComments}
            error={errors.comments}
            currentUser={currentUser}
            film={film}
            onAddComment={addComment}
            onLikeComment={likeComment}
            onRate={scrollToRating}
          />
        </div>

        <aside className="film-side">
          {genres.length > 0 && (
            <div className="side-block">
              <h3 className="sec-title">Жанры</h3>
              <div className="side-chips">
                {genres.map(genre => (
                  <span className="chip" key={genre}>{genre}</span>
                ))}
              </div>
            </div>
          )}

          <div className="side-block">
            <h3 className="sec-title">О фильме</h3>
            <dl className="side-facts">
              {film.year && (
                <div>
                  <dt>Год</dt>
                  <dd>{film.year}</dd>
                </div>
              )}
              {director && director.name && (
                <div>
                  <dt>Режиссёр</dt>
                  <dd>
                    {director.id
                      ? <Link className="side-link" to={`/person/${director.id}`}>{director.name}</Link>
                      : director.name}
                  </dd>
                </div>
              )}
              {actorCredits.length > 0 && (
                <div>
                  <dt>В ролях</dt>
                  <dd>
                    {actorCredits.map((actor, index) => (
                      <React.Fragment key={`${actor.id || actor.name}-${index}`}>
                        {index > 0 && ', '}
                        {actor.id
                          ? <Link className="side-link" to={`/person/${actor.id}`}>{actor.name}</Link>
                          : actor.name}
                      </React.Fragment>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {studios.length > 0 && (
            <div className="side-block">
              <h3 className="sec-title">Студии</h3>
              <div className="side-chips">
                {studios.map((studio, index) => (
                  studio.id ? (
                    <Link
                      className="chip chip--link"
                      to={`/studio/${studio.id}`}
                      key={`${studio.id}-${index}`}
                    >
                      {studio.name}
                    </Link>
                  ) : (
                    <span className="chip" key={`${studio.name}-${index}`}>{studio.name}</span>
                  )
                ))}
              </div>
            </div>
          )}
        </aside>
      </main>

      {showUsersModal && (
        <div className="modal-overlay" onClick={() => setShowUsersModal(false)}>
          <div
            className="modal-content users-modal"
            ref={usersModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="filmUsersTitle"
            tabIndex={-1}
            onClick={e => e.stopPropagation()}
          >
            <button type="button" className="modal-close" onClick={() => setShowUsersModal(false)} aria-label="Закрыть">×</button>
            <p className="modal-kicker">Оценки</p>
            <h2 className="modal-title" id="filmUsersTitle">Все оценки фильма</h2>
            <p className="modal-sub">Всего <strong>{filmUsersPagination?.total ?? filmUsers.length}</strong> человек</p>
            <div className="users-modal-list">
              {filmUsers.map((item) => {
                // F1-fix: для vibe-only finalScore на бэке = 0, не показываем цифру.
                const isVibeOnly = item.rating.completeness === 'vibe';
                return (
                  <div key={`${item.user._id}-${item.rating._id}`} className="user-rating-item-full">
                    <Link to={`/user/${item.user._id}`} className="user-link">
                      {item.user.nickname || 'Пользователь'}
                    </Link>
                    <div className="rating-info">
                      <span
                        className={`user-rating-score${isVibeOnly ? ' is-vibe' : ''}`}
                        style={{ color: isVibeOnly ? 'var(--cyan)' : (getGrade(item.rating.finalScore)?.color || 'var(--ink)') }}
                        title={isVibeOnly ? 'Только вайб — технический и комбинированный не вычислены' : undefined}
                      >
                        {isVibeOnly ? formatVibe(item.rating.vibe) : item.rating.finalScore}
                      </span>
                      <button
                        className="details-btn" onClick={() => {
                          setShowUsersModal(false);
                          openRatingDetails(item.rating);
                        }}
                      >
                        Детали
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {filmUsersPagination && (
              <div className="users-modal-more">
                <span className="users-modal-shown">
                  Показано {filmUsers.length} из {filmUsersPagination.total}
                </span>
                {filmUsersPagination.page < filmUsersPagination.pages && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={loadMoreFilmUsers}
                    disabled={loadingMore.filmUsers}
                  >
                    {loadingMore.filmUsers ? 'Загрузка…' : 'Показать ещё'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <RatingDetailsModal rating={selectedRating} onClose={() => setSelectedRating(null)} />
    </div>
  );
}

export default FilmPage;
