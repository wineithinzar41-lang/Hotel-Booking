import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarRange, Search, X } from 'lucide-react';
import { api, buildQuery, errorMessage } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import type { Booking, PaginationMeta } from '../../lib/types';
import { EmptyState, ErrorState, Pagination, PageLoader, StatusBadge } from '../../components/ui';

const BOOKING_STATUSES = ['PENDING', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW'];
const PAYMENT_STATUSES = ['UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'];

export function AdminBookingsPage() {
  const [params, setParams] = useSearchParams();

  const status = params.get('status') ?? '';
  const paymentStatus = params.get('paymentStatus') ?? '';
  const search = params.get('search') ?? '';
  const checkInFrom = params.get('checkInFrom') ?? '';
  const checkInTo = params.get('checkInTo') ?? '';
  const sort = params.get('sort') ?? 'createdAt_desc';
  const page = Math.max(1, Number(params.get('page') ?? 1));

  const [draft, setDraft] = useState({ search, status, paymentStatus, checkInFrom, checkInTo, sort });
  useEffect(() => setDraft({ search, status, paymentStatus, checkInFrom, checkInTo, sort }), [search, status, paymentStatus, checkInFrom, checkInTo, sort]);

  const apply = (overrides: Partial<typeof draft> & { page?: null } = {}) => {
    const merged = { ...draft, ...overrides };
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(merged)) if (value) next.set(key, value);
    if (merged.sort === 'createdAt_desc') next.delete('sort');
    setParams(next);
  };

  const query = useQuery({
    queryKey: ['admin', 'bookings', status, paymentStatus, search, checkInFrom, checkInTo, sort, page],
    queryFn: async () => {
      const res = await api.get<Booking[], PaginationMeta>(
        `/admin/bookings${buildQuery({
          status: status || undefined,
          paymentStatus: paymentStatus || undefined,
          search: search || undefined,
          checkInFrom: checkInFrom || undefined,
          checkInTo: checkInTo || undefined,
          sort,
          page,
          limit: 15,
        })}`,
      );
      return { items: res.data, meta: res.meta };
    },
  });

  const setPage = (next: number) => {
    const p = new URLSearchParams(params);
    if (next <= 1) p.delete('page');
    else p.set('page', String(next));
    setParams(p);
  };

  const activeCount = [status, paymentStatus, search, checkInFrom, checkInTo].filter(Boolean).length;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Reservations</p>
          <h1 className="mt-1 font-serif text-3xl text-navy-900">Bookings</h1>
          <p className="mt-1 text-sm text-navy-500">Search, filter and open any reservation to manage its lifecycle and payments.</p>
        </div>
      </div>

      <form
        className="card mt-6 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="relative block md:col-span-2 xl:col-span-1">
            <span className="label">Search</span>
            <Search className="pointer-events-none absolute left-3 top-[34px] h-4 w-4 text-navy-300" />
            <input value={draft.search} onChange={(event) => setDraft((prev) => ({ ...prev, search: event.target.value }))} className="input pl-9" placeholder="Reference, guest, email, phone" />
          </label>
          <label className="block">
            <span className="label">Booking status</span>
            <select value={draft.status} onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))} className="input">
              <option value="">All statuses</option>
              {BOOKING_STATUSES.map((item) => <option key={item} value={item}>{item.replace('_', ' ')}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Payment status</span>
            <select value={draft.paymentStatus} onChange={(event) => setDraft((prev) => ({ ...prev, paymentStatus: event.target.value }))} className="input">
              <option value="">All payment statuses</option>
              {PAYMENT_STATUSES.map((item) => <option key={item} value={item}>{item.replace('_', ' ')}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Sort</span>
            <select value={draft.sort} onChange={(event) => setDraft((prev) => ({ ...prev, sort: event.target.value }))} className="input">
              <option value="createdAt_desc">Newest first</option>
              <option value="createdAt_asc">Oldest first</option>
              <option value="checkIn_asc">Check-in soonest</option>
              <option value="checkIn_desc">Check-in latest</option>
            </select>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-navy-50 pt-3">
          <label className="block">
            <span className="label flex items-center gap-1.5"><CalendarRange className="h-3.5 w-3.5 text-gold-600" /> Check-in from</span>
            <input type="date" value={draft.checkInFrom} onChange={(event) => setDraft((prev) => ({ ...prev, checkInFrom: event.target.value }))} className="input" />
          </label>
          <label className="block">
            <span className="label">Check-in to</span>
            <input type="date" value={draft.checkInTo} onChange={(event) => setDraft((prev) => ({ ...prev, checkInTo: event.target.value }))} className="input" />
          </label>
          <button type="submit" className="btn-primary">Apply filters</button>
          {activeCount > 0 && (
            <button type="button" className="btn-ghost" onClick={() => setParams(new URLSearchParams())}>
              <X className="h-4 w-4" /> Clear
            </button>
          )}
        </div>
      </form>

      <div className="card mt-5 overflow-hidden">
        {query.isLoading ? (
          <div className="p-10"><PageLoader /></div>
        ) : query.isError ? (
          <div className="p-6"><ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} /></div>
        ) : (query.data?.items.length ?? 0) === 0 ? (
          <div className="p-6"><EmptyState title="No bookings found" description="Try changing the filters or search term." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Guest</th>
                  <th>Room type</th>
                  <th>Stay</th>
                  <th className="text-right">Total</th>
                  <th>Booking</th>
                  <th>Payment</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {query.data!.items.map((booking) => (
                  <tr key={booking.id}>
                    <td>
                      <Link to={`/admin/bookings/${booking.id}`} className="font-mono text-xs font-semibold text-navy-900 hover:text-gold-700">{booking.reference}</Link>
                      <p className="mt-0.5 text-[11px] text-navy-400">{formatDate(booking.createdAt)}</p>
                    </td>
                    <td>
                      <p className="font-medium text-navy-900">{booking.guest.firstName} {booking.guest.lastName}</p>
                      <p className="text-xs text-navy-400">{booking.guest.email}</p>
                    </td>
                    <td className="text-xs text-navy-600">{booking.roomTypeName}<span className="block text-[11px] text-navy-400">{booking.roomsCount} room{booking.roomsCount === 1 ? '' : 's'}</span></td>
                    <td className="whitespace-nowrap text-xs text-navy-600">
                      {formatDate(booking.checkInDate)} → {formatDate(booking.checkOutDate)}
                      <span className="block text-[11px] text-navy-400">{booking.nights} night{booking.nights === 1 ? '' : 's'} · {booking.adults + booking.children} guests</span>
                    </td>
                    <td className="whitespace-nowrap text-right font-medium text-navy-900">{formatMoney(booking.totalAmount, booking.currency)}</td>
                    <td><StatusBadge status={booking.status} /></td>
                    <td><StatusBadge status={booking.paymentStatus} /></td>
                    <td className="text-right">
                      <Link to={`/admin/bookings/${booking.id}`} className="btn-outline btn-sm">Manage</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {query.data?.meta && (
          <div className="border-t border-navy-50 px-5 pb-2">
            <Pagination page={query.data.meta.page} totalPages={query.data.meta.totalPages} onChange={setPage} />
            <p className="pb-3 text-xs text-navy-400">{query.data.meta.total} booking{query.data.meta.total === 1 ? '' : 's'} total</p>
          </div>
        )}
      </div>
    </div>
  );
}
