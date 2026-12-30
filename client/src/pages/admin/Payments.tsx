import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { api, buildQuery, errorMessage } from '../../lib/api';
import { formatDateTime, formatMoney } from '../../lib/format';
import type { AdminPayment, PaginationMeta } from '../../lib/types';
import { EmptyState, ErrorState, Pagination, PageLoader, StatusBadge } from '../../components/ui';
import { PaymentActions } from './PaymentActions';

const STATUSES = ['UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'];
const EVENT_LABELS: Record<string, string> = {
  CREATED: 'Payment created',
  RECORDED: 'Payment recorded',
  PAID: 'Payment received',
  FAILED: 'Payment failed',
  REFUNDED: 'Refund issued',
  PARTIALLY_REFUNDED: 'Partial refund issued',
  SESSION_CREATED: 'Checkout session created',
};

export function AdminPaymentsPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const method = params.get('method') ?? '';
  const search = params.get('search') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = Math.max(1, Number(params.get('page') ?? 1));

  const [draft, setDraft] = useState({ search, status, method, from, to });
  const [expanded, setExpanded] = useState<string | null>(null);
  useEffect(() => setDraft({ search, status, method, from, to }), [search, status, method, from, to]);

  const apply = (overrides: Partial<typeof draft> = {}) => {
    const merged = { ...draft, ...overrides };
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(merged)) if (value) next.set(key, value);
    setParams(next);
  };

  const setPage = (next: number) => {
    const p = new URLSearchParams(params);
    if (next <= 1) p.delete('page');
    else p.set('page', String(next));
    setParams(p);
  };

  const query = useQuery({
    queryKey: ['admin', 'payments', status, method, search, from, to, page],
    queryFn: async () => {
      const res = await api.get<AdminPayment[], PaginationMeta>(
        `/admin/payments${buildQuery({ status: status || undefined, method: method || undefined, search: search || undefined, from: from || undefined, to: to || undefined, page, limit: 15 })}`,
      );
      return { items: res.data, meta: res.meta };
    },
  });

  const activeCount = [status, method, search, from, to].filter(Boolean).length;

  return (
    <div>
      <div>
        <p className="eyebrow">Finance</p>
        <h1 className="mt-1 font-serif text-3xl text-navy-900">Payments</h1>
        <p className="mt-1 text-sm text-navy-500">Every online and pay-at-hotel transaction. Record front-desk payments or issue refunds.</p>
      </div>

      <form
        className="card mt-6 p-5"
        onSubmit={(event) => { event.preventDefault(); apply(); }}
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <label className="relative block">
            <span className="label">Search</span>
            <Search className="pointer-events-none absolute left-3 top-[34px] h-4 w-4 text-navy-300" />
            <input value={draft.search} onChange={(event) => setDraft((prev) => ({ ...prev, search: event.target.value }))} className="input pl-9" placeholder="Booking ref, guest, provider ref" />
          </label>
          <label className="block">
            <span className="label">Status</span>
            <select value={draft.status} onChange={(event) => setDraft((prev) => ({ ...prev, status: event.target.value }))} className="input">
              <option value="">All statuses</option>
              {STATUSES.map((item) => <option key={item} value={item}>{item.replace('_', ' ')}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Method</span>
            <select value={draft.method} onChange={(event) => setDraft((prev) => ({ ...prev, method: event.target.value }))} className="input">
              <option value="">All methods</option>
              <option value="PAY_AT_HOTEL">Pay at hotel</option>
              <option value="ONLINE">Online</option>
            </select>
          </label>
          <label className="block">
            <span className="label">From</span>
            <input type="date" value={draft.from} onChange={(event) => setDraft((prev) => ({ ...prev, from: event.target.value }))} className="input" />
          </label>
          <label className="block">
            <span className="label">To</span>
            <input type="date" value={draft.to} onChange={(event) => setDraft((prev) => ({ ...prev, to: event.target.value }))} className="input" />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="submit" className="btn-primary">Apply filters</button>
          {activeCount > 0 && (
            <button type="button" className="btn-ghost" onClick={() => setParams(new URLSearchParams())}>
              <X className="h-4 w-4" /> Clear ({activeCount})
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
          <div className="p-6"><EmptyState title="No payments found" description="Try changing the filters." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Created</th>
                  <th>Booking</th>
                  <th>Guest</th>
                  <th>Method</th>
                  <th className="text-right">Amount</th>
                  <th className="text-right">Refunded</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {query.data!.items.map((payment) => {
                  const open = expanded === payment.id;
                  return (
                    <FragmentRow
                      key={payment.id}
                      open={open}
                      onToggle={() => setExpanded(open ? null : payment.id)}
                      payment={payment}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {query.data?.meta && (
          <div className="border-t border-navy-50 px-5 pb-2">
            <Pagination page={query.data.meta.page} totalPages={query.data.meta.totalPages} onChange={setPage} />
            <p className="pb-3 text-xs text-navy-400">{query.data.meta.total} payment{query.data.meta.total === 1 ? '' : 's'}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function FragmentRow({ payment, open, onToggle }: { payment: AdminPayment; open: boolean; onToggle: () => void }) {
  return (
    <>
      <tr className={open ? 'bg-ivory/70' : undefined}>
        <td className="whitespace-nowrap text-xs text-navy-500">{formatDateTime(payment.createdAt)}</td>
        <td>
          <Link to={`/admin/bookings/${payment.booking.id}`} className="font-mono text-xs font-semibold text-navy-900 hover:text-gold-700">{payment.booking.reference}</Link>
          <p className="mt-0.5 text-[11px] text-navy-400">{payment.booking.roomTypeName}</p>
        </td>
        <td>
          <p className="text-sm text-navy-800">{payment.booking.customer.firstName} {payment.booking.customer.lastName}</p>
          <p className="text-[11px] text-navy-400">{payment.booking.customer.email}</p>
        </td>
        <td className="text-xs text-navy-600">
          {payment.method === 'ONLINE' ? 'Online' : 'Pay at hotel'}
          <span className="block text-[11px] text-navy-400">{payment.provider}{payment.providerRef ? ` · ${payment.providerRef}` : ''}</span>
        </td>
        <td className="whitespace-nowrap text-right text-sm font-medium text-navy-900">{formatMoney(payment.amount, payment.currency)}</td>
        <td className="whitespace-nowrap text-right text-sm text-violet-700">{Number(payment.refundedAmount) > 0 ? formatMoney(payment.refundedAmount, payment.currency) : '—'}</td>
        <td><StatusBadge status={payment.status} /></td>
        <td className="text-right">
          <button type="button" className="btn-ghost btn-sm" onClick={onToggle} aria-expanded={open}>
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />} Details
          </button>
        </td>
      </tr>
      {open && (
        <tr className="bg-ivory/70">
          <td colSpan={8} className="!py-4">
            <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
              <div>
                <PaymentActions payment={payment} />
                {payment.paidAt && (
                  <p className="mt-3 text-xs text-navy-500">
                    Paid {formatDateTime(payment.paidAt)}{payment.recordedBy ? ` · recorded by ${payment.recordedBy.name}` : ''} · Refundable {formatMoney(payment.refundableAmount, payment.currency)}
                  </p>
                )}
                {payment.failureReason && <p className="mt-1 text-xs text-red-600">Failure: {payment.failureReason}</p>}
                {payment.events.length === 0 && !payment.paidAt && <p className="text-xs text-navy-400">No payment events yet.</p>}
                {payment.events.length > 0 && (
                  <ol className="relative mt-4 ml-2 space-y-3 border-l border-navy-100 pl-5">
                    {payment.events.map((event) => (
                      <li key={event.id} className="relative text-sm">
                        <span className="absolute -left-[27px] top-1.5 h-2 w-2 rounded-full bg-gold" />
                        <p className="font-medium text-navy-800">{EVENT_LABELS[event.type] ?? event.type.replace(/_/g, ' ').toLowerCase()}{event.amount ? ` · ${formatMoney(event.amount, payment.currency)}` : ''}</p>
                        <p className="text-xs text-navy-400">{formatDateTime(event.createdAt)}{event.note ? ` · ${event.note}` : ''}{event.actorName ? ` · by ${event.actorName}` : ''}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              <div className="rounded-2xl border border-navy-100 bg-white p-4 text-xs text-navy-500">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Payment record</p>
                <dl className="mt-2 space-y-1.5">
                  <div className="flex justify-between gap-3"><dt>Payment ID</dt><dd className="truncate font-mono text-[11px] text-navy-700">{payment.id}</dd></div>
                  <div className="flex justify-between gap-3"><dt>Provider</dt><dd className="text-navy-700">{payment.provider}</dd></div>
                  <div className="flex justify-between gap-3"><dt>Provider ref</dt><dd className="truncate font-mono text-[11px] text-navy-700">{payment.providerRef ?? '—'}</dd></div>
                  <div className="flex justify-between gap-3"><dt>Booking status</dt><dd className="text-navy-700">{payment.booking.status.replace('_', ' ')}</dd></div>
                </dl>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
