import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BedDouble,
  CalendarCheck,
  CalendarClock,
  CircleDollarSign,
  LogOut,
  Percent,
  Users,
  Wallet,
} from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import type { DashboardData } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { ErrorState, PageLoader, StatusBadge } from '../../components/ui';

export function AdminDashboardPage() {
  const { user } = useAuth();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: async () => (await api.get<DashboardData>('/admin/dashboard')).data,
  });

  if (isLoading) return <PageLoader />;
  if (isError || !data) return <ErrorState message={errorMessage(error, 'Unable to load dashboard.')} onRetry={() => void refetch()} />;

  const { stats } = data;
  const maxSeries = Math.max(1, ...data.revenueSeries.map((point) => Math.max(point.gross, point.refunds)));

  const cards = [
    { label: 'Arrivals today', value: String(stats.arrivalsToday), hint: 'Confirmed & pending', icon: CalendarCheck, tone: 'bg-emerald-50 text-emerald-600' },
    { label: 'Departures today', value: String(stats.departuresToday), hint: 'In-house checking out', icon: LogOut, tone: 'bg-sky-50 text-sky-600' },
    { label: 'In house now', value: String(stats.inHouse), hint: `${stats.occupiedRoomsTonight}/${stats.totalRooms} rooms tonight`, icon: BedDouble, tone: 'bg-gold-50 text-gold-700' },
    { label: 'Occupancy tonight', value: `${stats.occupancyRate}%`, hint: `${stats.availableRoomsTonight} rooms available`, icon: Percent, tone: 'bg-violet-50 text-violet-600' },
    { label: 'Net revenue today', value: formatMoney(stats.revenueNet, data.currency), hint: `Gross ${formatMoney(stats.revenueGross, data.currency)} · Refunds ${formatMoney(stats.refundsTotal, data.currency)}`, icon: CircleDollarSign, tone: 'bg-emerald-50 text-emerald-600' },
    { label: 'Revenue this month', value: formatMoney(stats.monthRevenue, data.currency), hint: 'Net of refunds', icon: Wallet, tone: 'bg-gold-50 text-gold-700' },
    { label: 'Pending payments', value: String(stats.pendingPaymentsCount), hint: `${formatMoney(stats.pendingPaymentsAmount, data.currency)} awaiting`, icon: CalendarClock, tone: 'bg-amber-50 text-amber-700' },
    { label: 'Bookings created today', value: String(stats.bookingsToday), hint: data.date, icon: Users, tone: 'bg-navy-100 text-navy-700' },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Overview</p>
          <h1 className="mt-1 font-serif text-3xl text-navy-900">Good to see you, {user?.firstName}</h1>
          <p className="mt-1 text-sm text-navy-500">Today is {formatDate(data.date, 'en-GB')} (hotel time, Asia/Yangon).</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/bookings" className="btn-outline btn-sm">All bookings</Link>
          <Link to="/admin/reports" className="btn-primary btn-sm">View reports <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-navy-400">{card.label}</p>
                  <p className="mt-1.5 font-serif text-2xl text-navy-900">{card.value}</p>
                </div>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.tone}`}>
                  <Icon className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-2 text-xs text-navy-400">{card.hint}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="card p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl text-navy-900">Revenue · last 12 months</h2>
              <p className="mt-0.5 text-xs text-navy-400">Gross payments received vs refunds</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-navy-500">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-navy-800" /> Gross</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-gold" /> Refunds</span>
            </div>
          </div>
          <div className="mt-6 flex h-52 items-end gap-2">
            {data.revenueSeries.map((point) => (
              <div key={point.period} className="group flex h-full min-w-0 flex-1 flex-col justify-end gap-1" title={`${point.period}: gross ${point.gross}, refunds ${point.refunds}, net ${point.net}`}>
                <div className="relative flex flex-1 items-end justify-center gap-0.5">
                  <span className="w-1/3 rounded-t bg-navy-800 transition group-hover:bg-navy-600" style={{ height: `${Math.max(2, (point.gross / maxSeries) * 100)}%` }} />
                  <span className="w-1/3 rounded-t bg-gold/80" style={{ height: `${point.refunds > 0 ? Math.max(2, (point.refunds / maxSeries) * 100) : 0}%` }} />
                </div>
                <span className="truncate text-center text-[10px] text-navy-400">{point.period.slice(5)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-6">
          <h2 className="font-serif text-xl text-navy-900">Arrivals today</h2>
          {data.arrivals.length === 0 ? (
            <p className="mt-3 text-sm text-navy-400">No arrivals scheduled for today.</p>
          ) : (
            <ul className="mt-4 divide-y divide-navy-50">
              {data.arrivals.map((booking) => (
                <li key={booking.id}>
                  <Link to={`/admin/bookings/${booking.id}`} className="flex items-center justify-between gap-3 py-3 transition hover:text-gold-700">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-navy-900">{booking.guest.firstName} {booking.guest.lastName}</p>
                      <p className="mt-0.5 truncate text-xs text-navy-400">{booking.reference} · {booking.roomTypeName} · {booking.roomsCount} room{booking.roomsCount === 1 ? '' : 's'}</p>
                    </div>
                    <StatusBadge status={booking.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <h2 className="mt-6 font-serif text-xl text-navy-900">Departures today</h2>
          {data.departures.length === 0 ? (
            <p className="mt-3 text-sm text-navy-400">No departures scheduled for today.</p>
          ) : (
            <ul className="mt-4 divide-y divide-navy-50">
              {data.departures.map((booking) => (
                <li key={booking.id}>
                  <Link to={`/admin/bookings/${booking.id}`} className="flex items-center justify-between gap-3 py-3 transition hover:text-gold-700">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-navy-900">{booking.guest.firstName} {booking.guest.lastName}</p>
                      <p className="mt-0.5 truncate text-xs text-navy-400">{booking.reference} · {booking.roomTypeName}</p>
                    </div>
                    <StatusBadge status={booking.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card mt-6 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-navy-50 px-5 py-4">
          <h2 className="font-serif text-xl text-navy-900">Recent bookings</h2>
          <Link to="/admin/bookings" className="link text-xs">View all →</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Guest</th>
                <th>Room</th>
                <th>Stay</th>
                <th className="text-right">Total</th>
                <th>Status</th>
                <th>Payment</th>
              </tr>
            </thead>
            <tbody>
              {data.recentBookings.map((booking) => (
                <tr key={booking.id}>
                  <td>
                    <Link to={`/admin/bookings/${booking.id}`} className="font-mono text-xs font-semibold text-navy-900 hover:text-gold-700">{booking.reference}</Link>
                  </td>
                  <td>
                    <p className="font-medium text-navy-900">{booking.guest.firstName} {booking.guest.lastName}</p>
                    <p className="text-xs text-navy-400">{booking.guest.email}</p>
                  </td>
                  <td className="text-xs text-navy-600">{booking.roomTypeName}</td>
                  <td className="whitespace-nowrap text-xs text-navy-600">{formatDate(booking.checkInDate)} → {formatDate(booking.checkOutDate)}</td>
                  <td className="whitespace-nowrap text-right font-medium text-navy-900">{formatMoney(booking.totalAmount, booking.currency)}</td>
                  <td><StatusBadge status={booking.status} /></td>
                  <td><StatusBadge status={booking.paymentStatus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
