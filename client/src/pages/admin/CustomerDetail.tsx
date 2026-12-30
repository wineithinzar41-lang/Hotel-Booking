import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, CircleDollarSign, Mail, Phone, ShieldCheck, Users } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatDate, formatDateTime, formatMoney, initials } from '../../lib/format';
import type { CustomerDetail } from '../../lib/types';
import { ErrorState, PageLoader, StatusBadge } from '../../components/ui';

export function AdminCustomerDetailPage() {
  const { id = '' } = useParams();
  const query = useQuery({
    queryKey: ['admin', 'customer', id],
    queryFn: async () => (await api.get<CustomerDetail>(`/admin/customers/${id}`)).data,
    enabled: Boolean(id),
  });

  if (query.isLoading) return <PageLoader />;
  if (query.isError || !query.data) {
    return (
      <div>
        <ErrorState message={errorMessage(query.error, 'Customer not found.')} onRetry={() => void query.refetch()} />
        <div className="mt-4"><Link to="/admin/customers" className="link">← Back to customers</Link></div>
      </div>
    );
  }

  const { customer, stats, bookings } = query.data;

  return (
    <div>
      <Link to="/admin/customers" className="inline-flex items-center gap-1.5 text-sm text-navy-500 transition hover:text-gold-700">
        <ArrowLeft className="h-4 w-4" /> Customers
      </Link>

      <div className="card mt-4 flex flex-wrap items-center gap-5 p-6">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-navy-900 font-serif text-2xl text-white">
          {initials(customer.firstName, customer.lastName)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-serif text-3xl text-navy-900">{customer.firstName} {customer.lastName}</h1>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-navy-600">
            <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-gold-600" /> {customer.email}</span>
            <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-gold-600" /> {customer.phone ?? '—'}</span>
            <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-gold-600" /> Joined {formatDate(customer.createdAt)}</span>
          </div>
        </div>
        <span className={`badge ${customer.isActive ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'}`}>
          {customer.isActive ? 'Active account' : 'Deactivated'}
        </span>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total bookings', value: String(stats.totalBookings), icon: CalendarDays },
          { label: 'Completed stays', value: String(stats.completedStays), icon: ShieldCheck },
          { label: 'Cancelled', value: String(stats.cancelled), icon: Users },
          { label: 'Lifetime net revenue', value: formatMoney(stats.netRevenue), hint: `${formatMoney(stats.totalPaid)} paid · ${formatMoney(stats.totalRefunded)} refunded`, icon: CircleDollarSign },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-navy-400">{item.label}</p>
                  <p className="mt-1.5 font-serif text-2xl text-navy-900">{item.value}</p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-50 text-gold-700"><Icon className="h-5 w-5" /></span>
              </div>
              {item.hint && <p className="mt-2 text-xs text-navy-400">{item.hint}</p>}
            </div>
          );
        })}
      </div>

      <div className="card mt-6 overflow-hidden">
        <div className="border-b border-navy-50 px-5 py-4">
          <h2 className="font-serif text-xl text-navy-900">Booking history</h2>
          <p className="mt-0.5 text-xs text-navy-400">Last login: {customer.lastLoginAt ? formatDateTime(customer.lastLoginAt) : 'never'} · Customer ID {customer.id}</p>
        </div>
        {bookings.length === 0 ? (
          <p className="px-5 py-8 text-sm text-navy-400">This customer has not booked a stay yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Room</th>
                  <th>Stay</th>
                  <th className="text-right">Total</th>
                  <th>Booking</th>
                  <th>Payment</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => (
                  <tr key={booking.id}>
                    <td>
                      <Link to={`/admin/bookings/${booking.id}`} className="font-mono text-xs font-semibold text-navy-900 hover:text-gold-700">{booking.reference}</Link>
                      <p className="mt-0.5 text-[11px] text-navy-400">{formatDate(booking.createdAt)}</p>
                    </td>
                    <td className="text-xs text-navy-600">{booking.roomTypeName}</td>
                    <td className="whitespace-nowrap text-xs text-navy-600">{formatDate(booking.checkInDate)} → {formatDate(booking.checkOutDate)}<span className="block text-[11px] text-navy-400">{booking.nights} night{booking.nights === 1 ? '' : 's'}</span></td>
                    <td className="whitespace-nowrap text-right text-sm font-medium text-navy-900">{formatMoney(booking.totalAmount, booking.currency)}</td>
                    <td><StatusBadge status={booking.status} /></td>
                    <td><StatusBadge status={booking.paymentStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
