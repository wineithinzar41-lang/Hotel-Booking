import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, UserRound } from 'lucide-react';
import { api, buildQuery, errorMessage } from '../../lib/api';
import { formatDate, formatMoney, initials } from '../../lib/format';
import type { CustomerListItem, PaginationMeta } from '../../lib/types';
import { EmptyState, ErrorState, Pagination, PageLoader } from '../../components/ui';

export function AdminCustomersPage() {
  const [params, setParams] = useSearchParams();
  const search = params.get('search') ?? '';
  const page = Math.max(1, Number(params.get('page') ?? 1));
  const [draft, setDraft] = useState(search);
  useEffect(() => setDraft(search), [search]);

  const query = useQuery({
    queryKey: ['admin', 'customers', search, page],
    queryFn: async () => {
      const res = await api.get<CustomerListItem[], PaginationMeta>(`/admin/customers${buildQuery({ search: search || undefined, page, limit: 15 })}`);
      return { items: res.data, meta: res.meta };
    },
  });

  const applySearch = (value: string) => {
    const next = new URLSearchParams();
    if (value.trim()) next.set('search', value.trim());
    setParams(next);
  };

  const setPage = (next: number) => {
    const p = new URLSearchParams(params);
    if (next <= 1) p.delete('page');
    else p.set('page', String(next));
    setParams(p);
  };

  return (
    <div>
      <div>
        <p className="eyebrow">Guests</p>
        <h1 className="mt-1 font-serif text-3xl text-navy-900">Customers</h1>
        <p className="mt-1 text-sm text-navy-500">Everyone who has registered a guest account, with lifetime booking value.</p>
      </div>

      <form
        className="card mt-6 flex flex-wrap items-end gap-3 p-4"
        onSubmit={(event) => { event.preventDefault(); applySearch(draft); }}
      >
        <label className="relative block min-w-0 flex-1">
          <span className="label">Search customers</span>
          <Search className="pointer-events-none absolute left-3 top-[34px] h-4 w-4 text-navy-300" />
          <input value={draft} onChange={(event) => setDraft(event.target.value)} className="input pl-9" placeholder="Name, email or phone" />
        </label>
        <button type="submit" className="btn-primary">Search</button>
        {search && (
          <button type="button" className="btn-ghost" onClick={() => { setDraft(''); setParams(new URLSearchParams()); }}>Clear</button>
        )}
      </form>

      <div className="card mt-5 overflow-hidden">
        {query.isLoading ? (
          <div className="p-10"><PageLoader /></div>
        ) : query.isError ? (
          <div className="p-6"><ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} /></div>
        ) : (query.data?.items.length ?? 0) === 0 ? (
          <div className="p-6"><EmptyState title="No customers found" description={search ? 'Try a different search term.' : 'Customer accounts will appear here after registration.'} /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th className="text-center">Bookings</th>
                  <th className="text-center">Completed</th>
                  <th className="text-center">Upcoming</th>
                  <th className="text-right">Total paid</th>
                  <th>Joined</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {query.data!.items.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-medium text-white">
                          {initials(customer.firstName, customer.lastName)}
                        </span>
                        <div>
                          <Link to={`/admin/customers/${customer.id}`} className="text-sm font-medium text-navy-900 hover:text-gold-700">{customer.firstName} {customer.lastName}</Link>
                          <p className="text-[11px] text-navy-400">{customer.isActive ? 'Active' : 'Deactivated'}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <p className="text-xs text-navy-700">{customer.email}</p>
                      <p className="text-[11px] text-navy-400">{customer.phone ?? '—'}</p>
                    </td>
                    <td className="text-center text-sm font-medium text-navy-900">{customer.totalBookings}</td>
                    <td className="text-center text-sm text-navy-600">{customer.completedStays}</td>
                    <td className="text-center text-sm text-navy-600">{customer.upcoming}</td>
                    <td className="whitespace-nowrap text-right text-sm font-medium text-navy-900">{formatMoney(customer.totalPaid)}</td>
                    <td className="whitespace-nowrap text-xs text-navy-500">{formatDate(customer.createdAt)}</td>
                    <td className="text-right"><Link to={`/admin/customers/${customer.id}`} className="btn-outline btn-sm">View</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {query.data?.meta && (
          <div className="border-t border-navy-50 px-5 pb-2">
            <Pagination page={query.data.meta.page} totalPages={query.data.meta.totalPages} onChange={setPage} />
            <p className="pb-3 text-xs text-navy-400">{query.data.meta.total} customer{query.data.meta.total === 1 ? '' : 's'}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export function CustomerAvatarFallback() {
  return <UserRound className="h-4 w-4" />;
}
