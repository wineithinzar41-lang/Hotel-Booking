import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarDays, CreditCard, Hotel, Users } from 'lucide-react';
import { api, buildQuery, errorMessage } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import type { Booking, PaginationMeta } from '../../lib/types';
import { EmptyState, ErrorState, Pagination, PageLoader, StatusBadge } from '../../components/ui';

const TABS: Array<{ key: string; label: string }> = [
  { key: '', label: 'All bookings' },
  { key: 'PENDING', label: 'Pending payment' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'CHECKED_IN', label: 'In house' },
  { key: 'CHECKED_OUT', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

export function MyBookingsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const page = Math.max(1, Number(params.get('page') ?? 1));

  const query = useQuery({
    queryKey: ['bookings', 'my', status, page],
    queryFn: async () => {
      const res = await api.get<Booking[], PaginationMeta>(`/bookings/my${buildQuery({ status: status || undefined, page, limit: 6 })}`);
      return { items: res.data, meta: res.meta };
    },
  });

  const setStatus = (next: string) => {
    const p = new URLSearchParams();
    if (next) p.set('status', next);
    setParams(p);
  };
  const setPage = (next: number) => {
    const p = new URLSearchParams(params);
    p.set('page', String(next));
    setParams(p);
  };

  return (
    <div className="bg-ivory">
      <section className="bg-navy-900 py-12 text-white">
        <div className="section">
          <p className="eyebrow text-gold">{t('account.eyebrow')}</p>
          <h1 className="mt-2 font-serif text-4xl">{t('account.myBookings')}</h1>
          <p className="mt-2 text-sm text-white/70">{t('account.myBookingsSubtitle')}</p>
        </div>
      </section>

      <section className="section py-10">
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatus(tab.key)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                status === tab.key ? 'bg-navy-900 text-white' : 'bg-white text-navy-600 ring-1 ring-navy-100 hover:ring-navy-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-6">
          {query.isLoading ? (
            <PageLoader />
          ) : query.isError ? (
            <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
          ) : (query.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              title={t('account.noBookings')}
              description={status ? 'There are no bookings with this status yet.' : 'When you book a stay it will appear here with all your payment and stay details.'}
              action={<Link to="/rooms" className="btn-primary">{t('home.viewAllRooms')} <ArrowRight className="h-4 w-4" /></Link>}
            />
          ) : (
            <div className="space-y-4">
              {query.data!.items.map((booking) => {
                const pendingOnline = booking.status === 'PENDING';
                const latest = booking.latestPayment;
                return (
                  <article key={booking.id} className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-50 bg-ivory/60 px-5 py-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-sm font-semibold tracking-wide text-navy-900">{booking.reference}</span>
                        <StatusBadge status={booking.status} />
                        <StatusBadge status={booking.paymentStatus} />
                      </div>
                      <span className="text-xs text-navy-400">Booked {formatDate(booking.createdAt)}</span>
                    </div>
                    <div className="grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
                      <div className="grid gap-3 text-sm sm:grid-cols-2">
                        <div className="flex items-start gap-3">
                          <Hotel className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
                          <div>
                            <p className="font-medium text-navy-900">{booking.roomTypeName}</p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-navy-500"><Users className="h-3.5 w-3.5" /> {booking.adults + booking.children} guests · {booking.roomsCount} {booking.roomsCount === 1 ? t('common.room') : t('common.rooms')}</p>
                          </div>
                        </div>
                        <div className="flex items-start gap-3">
                          <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
                          <div>
                            <p className="font-medium text-navy-900">{formatDate(booking.checkInDate)} → {formatDate(booking.checkOutDate)}</p>
                            <p className="mt-0.5 text-xs text-navy-500">{booking.nights} night{booking.nights === 1 ? '' : 's'}</p>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 sm:flex-col sm:items-end">
                        <div className="text-right">
                          <p className="font-serif text-xl text-navy-900">{formatMoney(booking.totalAmount, booking.currency)}</p>
                          <p className="text-[11px] text-navy-400">
                            {pendingOnline
                              ? 'Complete payment to confirm'
                              : booking.paymentStatus === 'PAID'
                                ? 'Fully paid'
                                : `Balance ${formatMoney(booking.paymentSummary.balanceDue, booking.currency)}`}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          {pendingOnline && latest && (
                            <Link to={`/sandbox-payment/${latest.id}`} className="btn-gold btn-sm"><CreditCard className="h-3.5 w-3.5" /> {t('booking.payNow')}</Link>
                          )}
                          <Link to={`/my-bookings/${booking.id}`} className="btn-outline btn-sm">View details</Link>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {query.data?.meta && <Pagination page={query.data.meta.page} totalPages={query.data.meta.totalPages} onChange={setPage} />}
      </section>
    </div>
  );
}
