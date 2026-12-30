import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, CalendarRange } from 'lucide-react';
import { api, buildQuery, errorMessage } from '../../lib/api';
import { addDays, formatMoney, hotelToday } from '../../lib/format';
import type { BookingsReport, OccupancyReport, RevenueReport } from '../../lib/types';
import { EmptyState, ErrorState, PageLoader } from '../../components/ui';

type Tab = 'revenue' | 'bookings' | 'occupancy';

const TABS: Array<{ key: Tab; label: string; hint: string }> = [
  { key: 'revenue', label: 'Revenue', hint: 'Payments received net of refunds' },
  { key: 'bookings', label: 'Bookings', hint: 'Volume, cancellations and room nights' },
  { key: 'occupancy', label: 'Occupancy', hint: 'Rooms sold vs rooms available' },
];

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-navy-100 bg-ivory/60 px-4 py-4">
      <p className="text-[11px] font-medium uppercase tracking-wide text-navy-400">{label}</p>
      <p className="mt-1 font-serif text-2xl text-navy-900">{value}</p>
      {hint && <p className="mt-1 text-[11px] text-navy-400">{hint}</p>}
    </div>
  );
}

function SeriesBars({ data, valueKey, secondaryKey, label }: { data: Array<Record<string, unknown>>; valueKey: string; secondaryKey?: string; label: string }) {
  const max = Math.max(1, ...data.map((point) => Number(point[valueKey] ?? 0)));
  if (data.length === 0) return <p className="text-sm text-navy-400">No data in this range.</p>;
  return (
    <div className="mt-4 flex h-56 items-end gap-1.5 overflow-x-auto pb-1">
      {data.map((point, index) => {
        const value = Number(point[valueKey] ?? 0);
        const secondary = secondaryKey ? Number(point[secondaryKey] ?? 0) : 0;
        return (
          <div key={String(point.period ?? index)} className="group flex min-w-[28px] flex-1 flex-col items-center justify-end gap-1" title={`${String(point.period)}: ${label} ${value}${secondaryKey ? ` · secondary ${secondary}` : ''}`}>
            <div className="flex h-full w-full items-end justify-center gap-0.5">
              <span className="w-2/5 max-w-[18px] rounded-t bg-navy-800 transition group-hover:bg-gold" style={{ height: `${Math.max(2, (value / max) * 100)}%` }} />
              {secondaryKey && <span className="w-2/5 max-w-[18px] rounded-t bg-gold/70" style={{ height: `${secondary > 0 ? Math.max(2, (secondary / max) * 100) : 0}%` }} />}
            </div>
            <span className="max-w-full truncate text-[10px] text-navy-400">{String(point.period).slice(5)}</span>
          </div>
        );
      })}
    </div>
  );
}

export function AdminReportsPage() {
  const today = hotelToday();
  const [tab, setTab] = useState<Tab>('revenue');
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);
  const [groupBy, setGroupBy] = useState<'day' | 'month'>('day');

  const rangeValid = Boolean(from && to && from <= to);
  const queryParams = useMemo(() => ({ from: from || undefined, to: to || undefined, groupBy }), [from, to, groupBy]);

  const revenue = useQuery({
    queryKey: ['admin', 'reports', 'revenue', queryParams],
    enabled: rangeValid && tab === 'revenue',
    queryFn: async () => (await api.get<RevenueReport>(`/admin/reports/revenue${buildQuery(queryParams)}`)).data,
  });
  const bookings = useQuery({
    queryKey: ['admin', 'reports', 'bookings', queryParams],
    enabled: rangeValid && tab === 'bookings',
    queryFn: async () => (await api.get<BookingsReport>(`/admin/reports/bookings${buildQuery(queryParams)}`)).data,
  });
  const occupancy = useQuery({
    queryKey: ['admin', 'reports', 'occupancy', queryParams],
    enabled: rangeValid && tab === 'occupancy',
    queryFn: async () => (await api.get<OccupancyReport>(`/admin/reports/occupancy${buildQuery(queryParams)}`)).data,
  });

  const active = tab === 'revenue' ? revenue : tab === 'bookings' ? bookings : occupancy;

  const preset = (days: number) => {
    setFrom(addDays(today, -(days - 1)));
    setTo(today);
    setGroupBy(days > 60 ? 'month' : 'day');
  };

  return (
    <div>
      <div>
        <p className="eyebrow">Analytics</p>
        <h1 className="mt-1 font-serif text-3xl text-navy-900">Reports</h1>
        <p className="mt-1 text-sm text-navy-500">Understand revenue, booking pace and room occupancy over any date range.</p>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`rounded-2xl border px-4 py-3 text-left transition ${tab === item.key ? 'border-navy-900 bg-navy-900 text-white shadow-card' : 'border-navy-100 bg-white text-navy-700 hover:border-navy-300'}`}
          >
            <span className="flex items-center gap-2 text-sm font-medium"><BarChart3 className="h-4 w-4" /> {item.label}</span>
            <span className={`mt-0.5 block text-[11px] ${tab === item.key ? 'text-white/60' : 'text-navy-400'}`}>{item.hint}</span>
          </button>
        ))}
      </div>

      <div className="card mt-5 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="label flex items-center gap-1.5"><CalendarRange className="h-3.5 w-3.5 text-gold-600" /> From</span>
            <input type="date" value={from} max={to || today} onChange={(event) => setFrom(event.target.value)} className="input" />
          </label>
          <label className="block">
            <span className="label">To</span>
            <input type="date" value={to} min={from} max={today} onChange={(event) => setTo(event.target.value)} className="input" />
          </label>
          <label className="block">
            <span className="label">Group by</span>
            <select value={groupBy} onChange={(event) => setGroupBy(event.target.value as 'day' | 'month')} className="input">
              <option value="day">Day</option>
              <option value="month">Month</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-2 pb-0.5">
            {[
              { label: '7 days', days: 7 },
              { label: '30 days', days: 30 },
              { label: '90 days', days: 90 },
              { label: '12 months', days: 365 },
            ].map((item) => (
              <button key={item.label} type="button" className="btn-ghost btn-sm" onClick={() => preset(item.days)}>{item.label}</button>
            ))}
          </div>
        </div>
        {!rangeValid && <p className="mt-3 text-xs text-red-600">“From” must be on or before “To”.</p>}
        <p className="mt-3 text-[11px] text-navy-400">Reports use hotel-local dates (Asia/Yangon). Long ranges grouped by day may be limited — switch to monthly grouping for a full year.</p>
      </div>

      <div className="mt-6">
        {!rangeValid ? (
          <EmptyState title="Choose a valid date range" description="Adjust the From and To dates to generate a report." />
        ) : active.isLoading ? (
          <PageLoader />
        ) : active.isError ? (
          <ErrorState message={errorMessage(active.error)} onRetry={() => void active.refetch()} />
        ) : tab === 'revenue' && revenue.data ? (
          <RevenueReportView report={revenue.data} />
        ) : tab === 'bookings' && bookings.data ? (
          <BookingsReportView report={bookings.data} />
        ) : tab === 'occupancy' && occupancy.data ? (
          <OccupancyReportView report={occupancy.data} />
        ) : null}
      </div>
    </div>
  );
}

function RevenueReportView({ report }: { report: RevenueReport }) {
  const money = (value: number) => formatMoney(value, report.currency);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Gross collected" value={money(report.totals.gross)} />
        <StatCard label="Refunds" value={money(report.totals.refunds)} />
        <StatCard label="Net revenue" value={money(report.totals.net)} />
        <StatCard label="Transactions" value={String(report.totals.transactions)} />
        <StatCard label="Average net / txn" value={money(report.totals.averageNet)} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="card p-6">
          <h2 className="font-serif text-xl text-navy-900">Net revenue by {report.groupBy}</h2>
          <p className="mt-0.5 text-xs text-navy-400">{report.from} → {report.to}</p>
          <SeriesBars data={report.series as unknown as Array<Record<string, unknown>>} valueKey="net" label="Net" />
        </div>
        <div className="card overflow-hidden">
          <div className="border-b border-navy-50 px-5 py-4"><h2 className="font-serif text-xl text-navy-900">By payment method</h2></div>
          <table className="table-base">
            <thead><tr><th>Method</th><th className="text-right">Gross</th><th className="text-right">Refunds</th><th className="text-right">Net</th><th className="text-right">Txns</th></tr></thead>
            <tbody>
              {(['PAY_AT_HOTEL', 'ONLINE'] as const).map((method) => {
                const row = report.byMethod[method];
                return (
                  <tr key={method}>
                    <td className="text-sm font-medium text-navy-900">{method === 'ONLINE' ? 'Online' : 'Pay at hotel'}</td>
                    <td className="text-right text-sm text-navy-700">{money(row.gross)}</td>
                    <td className="text-right text-sm text-violet-700">{row.refunds > 0 ? money(row.refunds) : '—'}</td>
                    <td className="text-right text-sm font-medium text-navy-900">{money(row.net)}</td>
                    <td className="text-right text-sm text-navy-600">{row.transactions}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Period</th><th className="text-right">Gross</th><th className="text-right">Refunds</th><th className="text-right">Net</th><th className="text-right">Transactions</th></tr></thead>
            <tbody>
              {report.series.map((row) => (
                <tr key={row.period}>
                  <td className="text-sm font-medium text-navy-900">{row.period}</td>
                  <td className="text-right text-sm text-navy-700">{money(row.gross)}</td>
                  <td className="text-right text-sm text-violet-700">{row.refunds > 0 ? money(row.refunds) : '—'}</td>
                  <td className="text-right text-sm font-medium text-navy-900">{money(row.net)}</td>
                  <td className="text-right text-sm text-navy-600">{row.transactions}</td>
                </tr>
              ))}
              {report.series.length === 0 && <tr><td colSpan={5} className="text-center text-sm text-navy-400">No payments in this range.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function BookingsReportView({ report }: { report: BookingsReport }) {
  const money = (value: number) => formatMoney(value, report.currency);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total bookings" value={String(report.totals.totalBookings)} hint={`${report.totals.netBookings} net of cancellations`} />
        <StatCard label="Cancelled" value={String(report.totals.cancelled)} hint={`${report.totals.cancellationRate.toFixed(1)}% cancellation rate`} />
        <StatCard label="Room nights" value={String(report.totals.roomNights)} />
        <StatCard label="Booked value" value={money(report.totals.bookedValue)} hint={`Avg ${money(report.totals.averageBookingValue)} per booking`} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="card p-6">
          <h2 className="font-serif text-xl text-navy-900">Bookings by {report.groupBy}</h2>
          <p className="mt-0.5 text-xs text-navy-400">Check-in dates · {report.from} → {report.to}</p>
          <SeriesBars data={report.series as unknown as Array<Record<string, unknown>>} valueKey="roomNights" label="Room nights" />
        </div>
        <div className="card p-6">
          <h2 className="font-serif text-xl text-navy-900">By status</h2>
          <div className="mt-4 space-y-2.5">
            {Object.entries(report.byStatus).map(([status, count]) => (
              <div key={status} className="flex items-center gap-3">
                <span className="w-28 text-xs text-navy-500">{status.replace('_', ' ').toLowerCase()}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-navy-50">
                  <span className="block h-full rounded-full bg-navy-800" style={{ width: `${report.totals.totalBookings ? (count / report.totals.totalBookings) * 100 : 0}%` }} />
                </div>
                <span className="w-8 text-right text-xs font-medium text-navy-800">{count}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 border-t border-navy-50 pt-4">
            <p className="text-xs text-navy-400">Previous 30 days for comparison</p>
            <p className="mt-1 font-serif text-2xl text-navy-900">{report.from} → {report.to}</p>
          </div>
        </div>
      </div>
      <div className="card overflow-hidden">
        <div className="border-b border-navy-50 px-5 py-4"><h2 className="font-serif text-xl text-navy-900">By room category</h2></div>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Room category</th><th className="text-right">Bookings</th><th className="text-right">Room nights</th><th className="text-right">Value</th></tr></thead>
            <tbody>
              {report.byRoomType.map((row) => (
                <tr key={row.roomTypeId}>
                  <td className="text-sm font-medium text-navy-900">{row.roomTypeName}</td>
                  <td className="text-right text-sm text-navy-700">{row.bookings}</td>
                  <td className="text-right text-sm text-navy-700">{row.roomNights}</td>
                  <td className="text-right text-sm font-medium text-navy-900">{money(row.value)}</td>
                </tr>
              ))}
              {report.byRoomType.length === 0 && <tr><td colSpan={4} className="text-center text-sm text-navy-400">No bookings in this range.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function OccupancyReportView({ report }: { report: OccupancyReport }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total rooms" value={String(report.totalRooms)} />
        <StatCard label="Occupancy rate" value={`${report.summary.occupancyRate.toFixed(1)}%`} hint={`${report.summary.days} day${report.summary.days === 1 ? '' : 's'}`} />
        <StatCard label="Occupied room nights" value={String(report.summary.occupiedRoomNights)} />
        <StatCard label="Available room nights" value={String(report.summary.availableRoomNights)} />
      </div>
      <div className="card p-6">
        <h2 className="font-serif text-xl text-navy-900">Occupancy by {report.groupBy}</h2>
        <p className="mt-0.5 text-xs text-navy-400">{report.from} → {report.to} · nightly occupancy is capped at 100% even for past or future dates</p>
        <SeriesBars data={report.series as unknown as Array<Record<string, unknown>>} valueKey="occupiedRoomNights" secondaryKey="availableRoomNights" label="Occupied room nights" />
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead><tr><th>Period</th><th className="text-right">Occupied</th><th className="text-right">Available</th><th className="text-right">Occupancy</th></tr></thead>
            <tbody>
              {report.series.map((row) => (
                <tr key={row.period}>
                  <td className="text-sm font-medium text-navy-900">{row.period}</td>
                  <td className="text-right text-sm text-navy-700">{row.occupiedRoomNights}</td>
                  <td className="text-right text-sm text-navy-700">{row.availableRoomNights}</td>
                  <td className="text-right text-sm font-medium text-navy-900">{row.occupancyRate.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
