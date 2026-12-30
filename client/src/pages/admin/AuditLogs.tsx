import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, ScrollText, Search, X } from 'lucide-react';
import { api, buildQuery, errorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { AuditLog, PaginationMeta } from '../../lib/types';
import { EmptyState, ErrorState, Pagination, PageLoader } from '../../components/ui';

const RESOURCE_TYPES = ['Booking', 'Payment', 'RoomType', 'Room', 'User', 'Role', 'Hotel', 'Amenity'];

export function AdminAuditLogsPage() {
  const [params, setParams] = useSearchParams();
  const search = params.get('search') ?? '';
  const action = params.get('action') ?? '';
  const resourceType = params.get('resourceType') ?? '';
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const page = Math.max(1, Number(params.get('page') ?? 1));

  const [draft, setDraft] = useState({ search, action, resourceType, from, to });
  const [expanded, setExpanded] = useState<string | null>(null);
  useEffect(() => setDraft({ search, action, resourceType, from, to }), [search, action, resourceType, from, to]);

  const query = useQuery({
    queryKey: ['admin', 'audit-logs', search, action, resourceType, from, to, page],
    queryFn: async () => {
      const res = await api.get<AuditLog[], PaginationMeta>(
        `/admin/audit-logs${buildQuery({ search: search || undefined, action: action || undefined, resourceType: resourceType || undefined, from: from || undefined, to: to || undefined, page, limit: 20 })}`,
      );
      return { items: res.data, meta: res.meta };
    },
  });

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

  const activeCount = [search, action, resourceType, from, to].filter(Boolean).length;

  return (
    <div>
      <div>
        <p className="eyebrow">Compliance</p>
        <h1 className="mt-1 font-serif text-3xl text-navy-900">Audit logs</h1>
        <p className="mt-1 text-sm text-navy-500">An append-only trail of staff actions: bookings, payments, settings, staff, roles and security events.</p>
      </div>

      <form className="card mt-6 p-5" onSubmit={(event) => { event.preventDefault(); apply(); }}>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <label className="relative block">
            <span className="label">Search</span>
            <Search className="pointer-events-none absolute left-3 top-[34px] h-4 w-4 text-navy-300" />
            <input value={draft.search} onChange={(event) => setDraft((prev) => ({ ...prev, search: event.target.value }))} className="input pl-9" placeholder="Summary, resource ID, IP" />
          </label>
          <label className="block">
            <span className="label">Action</span>
            <input value={draft.action} onChange={(event) => setDraft((prev) => ({ ...prev, action: event.target.value }))} className="input" placeholder="e.g. booking.cancel" />
          </label>
          <label className="block">
            <span className="label">Resource type</span>
            <select value={draft.resourceType} onChange={(event) => setDraft((prev) => ({ ...prev, resourceType: event.target.value }))} className="input">
              <option value="">All resources</option>
              {RESOURCE_TYPES.map((item) => <option key={item} value={item}>{item}</option>)}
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
          <div className="p-6"><EmptyState title="No audit entries found" description="Try widening the date range or clearing filters." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Resource</th>
                  <th>Summary</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {query.data!.items.map((log) => {
                  const open = expanded === log.id;
                  return (
                    <FragmentRow key={log.id} log={log} open={open} onToggle={() => setExpanded(open ? null : log.id)} />
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {query.data?.meta && (
          <div className="border-t border-navy-50 px-5 pb-2">
            <Pagination page={query.data.meta.page} totalPages={query.data.meta.totalPages} onChange={setPage} />
            <p className="pb-3 text-xs text-navy-400">{query.data.meta.total} entries</p>
          </div>
        )}
      </div>
    </div>
  );
}

function FragmentRow({ log, open, onToggle }: { log: AuditLog; open: boolean; onToggle: () => void }) {
  const hasDiff = log.before != null || log.after != null;
  return (
    <>
      <tr className={open ? 'bg-ivory/70' : undefined}>
        <td className="whitespace-nowrap text-xs text-navy-500">{formatDateTime(log.createdAt)}</td>
        <td>
          <p className="text-sm text-navy-800">{log.actor.name ?? log.actor.email ?? 'System'}</p>
          {log.actor.email && log.actor.name && <p className="text-[11px] text-navy-400">{log.actor.email}</p>}
        </td>
        <td><span className="rounded-md bg-navy-50 px-2 py-1 font-mono text-[11px] text-navy-700">{log.action}</span></td>
        <td>
          <p className="text-xs font-medium text-navy-800">{log.resourceType}</p>
          <p className="max-w-[140px] truncate font-mono text-[10px] text-navy-400" title={log.resourceId}>{log.resourceId}</p>
        </td>
        <td className="max-w-xs text-xs text-navy-600">{log.summary ?? '—'}</td>
        <td className="text-right">
          {hasDiff && (
            <button type="button" className="btn-ghost btn-sm" onClick={onToggle} aria-expanded={open}>
              {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />} Details
            </button>
          )}
        </td>
      </tr>
      {open && hasDiff && (
        <tr className="bg-ivory/70">
          <td colSpan={6} className="!py-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-navy-400">Before</p>
                <pre className="max-h-64 overflow-auto rounded-xl border border-navy-100 bg-white p-3 text-[11px] leading-relaxed text-navy-700">{log.before != null ? JSON.stringify(log.before, null, 2) : '—'}</pre>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-navy-400">After</p>
                <pre className="max-h-64 overflow-auto rounded-xl border border-navy-100 bg-white p-3 text-[11px] leading-relaxed text-navy-700">{log.after != null ? JSON.stringify(log.after, null, 2) : '—'}</pre>
              </div>
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-navy-400">
              <span className="flex items-center gap-1"><ScrollText className="h-3 w-3" /> Log ID: {log.id}</span>
              {log.ip && <span>IP: {log.ip}</span>}
              {log.userAgent && <span className="max-w-md truncate" title={log.userAgent}>User agent: {log.userAgent}</span>}
            </p>
          </td>
        </tr>
      )}
    </>
  );
}
