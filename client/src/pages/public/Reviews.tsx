import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, MessageSquarePlus, Star } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { EligibleBooking, PaginationMeta, Review, ReviewSummary } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { EmptyState, ErrorState, Pagination, SectionHeading, Spinner, Stars } from '../../components/ui';

interface ReviewsMeta extends PaginationMeta {
  summary: ReviewSummary;
}

export function ReviewsPage() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page') ?? 1));
  const ratingFilter = params.get('rating') ?? '';
  const preselect = params.get('booking') ?? '';

  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [bookingId, setBookingId] = useState(preselect);
  const [error, setError] = useState('');

  const reviews = useQuery({
    queryKey: ['reviews', 'public', page, ratingFilter],
    queryFn: async () => {
      const res = await api.get<Review[], ReviewsMeta>('/reviews', { page, limit: 6, rating: ratingFilter || undefined });
      return { items: res.data, meta: res.meta };
    },
  });

  const eligible = useQuery({
    queryKey: ['reviews', 'eligible'],
    enabled: !!user,
    queryFn: async () => (await api.get<EligibleBooking[]>('/reviews/eligible')).data,
  });

  useEffect(() => {
    if (preselect) setBookingId(preselect);
  }, [preselect]);

  useEffect(() => {
    if (!bookingId && eligible.data && eligible.data.length > 0) setBookingId(eligible.data[0].bookingId);
  }, [eligible.data, bookingId]);

  const createReview = useMutation({
    mutationFn: async () => (await api.post('/reviews', { bookingId, rating, title: title.trim() || undefined, comment: comment.trim() })).data,
    onSuccess: async () => {
      toast.success('Thank you! Your review has been published.');
      setTitle('');
      setComment('');
      setRating(5);
      setError('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['reviews'] }),
        queryClient.invalidateQueries({ queryKey: ['room'] }),
      ]);
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const summary = reviews.data?.meta?.summary;
  const items = reviews.data?.items ?? [];
  const meta = reviews.data?.meta;
  const eligibleList = eligible.data ?? [];

  return (
    <div>
      <section className="bg-navy-900 py-16 text-white">
        <div className="section max-w-3xl">
          <p className="eyebrow text-gold">{t('nav.reviews')}</p>
          <h1 className="mt-3 font-serif text-4xl sm:text-5xl">{t('reviews.title')}</h1>
          <p className="mt-4 text-white/75">{t('reviews.subtitle')}</p>
        </div>
      </section>

      <section className="section grid gap-10 py-16 lg:grid-cols-[0.85fr_1.15fr]">
        <div className="space-y-6">
          <div className="card p-6">
            <p className="eyebrow">Guest rating</p>
            <div className="mt-3 flex items-end gap-3">
              <p className="font-serif text-5xl text-navy-900">{summary && summary.totalReviews > 0 ? summary.averageRating.toFixed(1) : '—'}</p>
              <div className="pb-1">
                <Stars rating={Math.round(summary?.averageRating ?? 0)} />
                <p className="mt-1 text-xs text-navy-400">{summary?.totalReviews ?? 0} {t('reviews.reviews')}</p>
              </div>
            </div>
            {summary && summary.totalReviews > 0 && (
              <div className="mt-5 space-y-2">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = summary.distribution[String(star)] ?? 0;
                  const pct = summary.totalReviews ? Math.round((count / summary.totalReviews) * 100) : 0;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => updateParam('rating', ratingFilter === String(star) ? '' : String(star))}
                      className={`flex w-full items-center gap-3 rounded-lg px-2 py-1 text-left text-xs transition hover:bg-navy-50 ${ratingFilter === String(star) ? 'bg-gold-50' : ''}`}
                    >
                      <span className="flex w-10 items-center gap-1 text-navy-600">{star} <Star className="h-3 w-3 fill-gold text-gold" /></span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-navy-100">
                        <span className="block h-full rounded-full bg-gold" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="w-8 text-right text-navy-400">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {ratingFilter && (
              <button type="button" className="link mt-3 text-xs" onClick={() => updateParam('rating', '')}>
                Clear rating filter ({ratingFilter} stars)
              </button>
            )}
          </div>

          {!loading && user && user.userType === 'CUSTOMER' && (
            <div className="card p-6">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="h-5 w-5 text-gold-600" />
                <h2 className="font-serif text-xl text-navy-900">{t('reviews.writeTitle')}</h2>
              </div>
              {eligible.isLoading ? (
                <div className="mt-4"><Spinner /></div>
              ) : eligibleList.length === 0 ? (
                <div className="mt-4 rounded-xl bg-ivory p-4 text-sm text-navy-500">
                  <p>{t('reviews.noEligible')}</p>
                  <p className="mt-1 text-xs text-navy-400">Reviews can be written after a completed stay.</p>
                </div>
              ) : (
                <form
                  className="mt-4 space-y-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setError('');
                    createReview.mutate();
                  }}
                >
                  <label className="block">
                    <span className="label">{t('reviews.selectBooking')}</span>
                    <select value={bookingId} onChange={(event) => setBookingId(event.target.value)} className="input" required>
                      {eligibleList.map((item) => (
                        <option key={item.bookingId} value={item.bookingId}>
                          {item.roomTypeName} · {formatDate(item.checkInDate)} → {formatDate(item.checkOutDate)} ({item.reference})
                        </option>
                      ))}
                    </select>
                  </label>
                  <div>
                    <span className="label">Your rating</span>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((value) => (
                        <button
                          key={value}
                          type="button"
                          aria-label={`${value} star${value > 1 ? 's' : ''}`}
                          onClick={() => setRating(value)}
                          className="rounded p-0.5 transition hover:scale-110"
                        >
                          <Star className={`h-7 w-7 ${value <= rating ? 'fill-gold text-gold' : 'text-navy-200'}`} />
                        </button>
                      ))}
                      <span className="ml-2 text-sm text-navy-500">{rating}/5</span>
                    </div>
                  </div>
                  <label className="block">
                    <span className="label">{t('reviews.reviewTitle')}</span>
                    <input value={title} onChange={(event) => setTitle(event.target.value)} className="input" maxLength={120} placeholder="A memorable stay" />
                  </label>
                  <label className="block">
                    <span className="label">{t('reviews.yourReview')} *</span>
                    <textarea required minLength={10} maxLength={2000} rows={4} value={comment} onChange={(event) => setComment(event.target.value)} className="input resize-y" placeholder="Tell future guests about your stay..." />
                  </label>
                  {error && <p className="field-error">{error}</p>}
                  <button type="submit" className="btn-primary w-full" disabled={createReview.isPending || !bookingId}>
                    {createReview.isPending ? t('common.loading') : t('reviews.submit')}
                  </button>
                </form>
              )}
            </div>
          )}
          {!loading && !user && (
            <div className="card p-6 text-sm text-navy-500">
              <BadgeCheck className="h-5 w-5 text-gold-600" />
              <p className="mt-3">Stayed with us? <Link to="/login" state={{ from: '/reviews' }} className="link">Sign in</Link> to share your experience.</p>
            </div>
          )}
        </div>

        <div>
          <SectionHeading title={t('reviews.guestReviews')} />
          <div className="mt-5 space-y-4">
            {reviews.isLoading ? (
              <div className="flex justify-center py-12"><Spinner /></div>
            ) : reviews.isError ? (
              <ErrorState message={errorMessage(reviews.error)} onRetry={() => void reviews.refetch()} />
            ) : items.length === 0 ? (
              <EmptyState title="No reviews yet" description={ratingFilter ? 'No reviews match this rating. Try clearing the filter.' : 'Be the first to share your LuxeStay experience.'} />
            ) : (
              items.map((review) => (
                <article key={review.id} className="card p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Stars rating={review.rating} />
                      {review.title && <h3 className="mt-2 font-serif text-xl text-navy-900">{review.title}</h3>}
                    </div>
                    <span className="text-xs text-navy-400">{formatDate(review.createdAt)}</span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-navy-600">{review.comment}</p>
                  <div className="mt-4 flex items-center gap-2 border-t border-navy-50 pt-3 text-xs text-navy-400">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-[10px] font-medium text-white">
                      {review.guestName.split(' ').map((part) => part[0]).slice(0, 2).join('')}
                    </span>
                    <span className="font-medium text-navy-700">{review.guestName}</span>
                    <span>·</span>
                    <Link to={`/rooms/${review.roomType.slug}`} className="hover:text-gold-700">{review.roomType.name}</Link>
                  </div>
                </article>
              ))
            )}
          </div>
          {meta && meta.totalPages > 1 && (
            <div className="mt-6">
              <Pagination page={meta.page} totalPages={meta.totalPages} onChange={(next) => updateParam('page', String(next))} />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
