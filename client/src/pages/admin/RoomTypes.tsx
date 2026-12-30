import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, BedDouble, Edit3, Plus, RotateCcw } from 'lucide-react';
import { api, buildQuery, errorMessage } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import type { AdminRoomType } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { EmptyState, ErrorState, Modal, PageLoader } from '../../components/ui';

export function AdminRoomTypesPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<AdminRoomType | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'room-types', includeArchived],
    queryFn: async () => (await api.get<AdminRoomType[]>(`/admin/room-types${buildQuery({ includeArchived: includeArchived || undefined })}`)).data,
  });

  const archive = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/room-types/${id}`)).data,
    onSuccess: async () => {
      toast.success('Room category archived. Existing bookings are unaffected.');
      setArchiveTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'room-types'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'amenities'] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const restore = useMutation({
    mutationFn: async (id: string) => (await api.patch(`/admin/room-types/${id}`, { isActive: true })).data,
    onSuccess: async () => {
      toast.success('Room category restored and active.');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'room-types'] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Inventory</p>
          <h1 className="mt-1 font-serif text-3xl text-navy-900">Room categories</h1>
          <p className="mt-1 text-sm text-navy-500">Room types define pricing, capacity, amenities, photos and the public room pages.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-navy-100 bg-white px-3 py-2 text-sm text-navy-600">
            <input type="checkbox" checked={includeArchived} onChange={(event) => setIncludeArchived(event.target.checked)} className="accent-gold-600" />
            Show archived
          </label>
          {hasPermission('rooms.create') && (
            <Link to="/admin/room-types/new" className="btn-primary btn-sm"><Plus className="h-4 w-4" /> New room category</Link>
          )}
        </div>
      </div>

      {query.isLoading ? (
        <PageLoader />
      ) : query.isError ? (
        <div className="mt-6"><ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} /></div>
      ) : (query.data?.length ?? 0) === 0 ? (
        <div className="mt-6"><EmptyState title="No room categories yet" description="Create your first room category to start taking bookings." /></div>
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {query.data!.map((roomType) => (
            <article key={roomType.id} className={`overflow-hidden rounded-2xl border bg-white shadow-card ${roomType.isArchived ? 'border-navy-100 opacity-80' : 'border-navy-100'}`}>
              <div className="relative h-40 bg-navy-100">
                {roomType.images[0]?.url ? (
                  <img src={roomType.images[0].url} alt={roomType.name} className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <div className="flex h-full items-center justify-center text-navy-300"><BedDouble className="h-10 w-10" /></div>
                )}
                <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                  {roomType.isArchived ? (
                    <span className="badge bg-navy-900/85 text-white">Archived</span>
                  ) : roomType.isActive ? (
                    <span className="badge bg-emerald-600/90 text-white">Active</span>
                  ) : (
                    <span className="badge bg-navy-600/85 text-white">Hidden</span>
                  )}
                  {roomType.category && <span className="badge bg-white/90 text-navy-800">{roomType.category}</span>}
                </div>
              </div>
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-xl text-navy-900">{roomType.name}</h2>
                    <p className="mt-0.5 text-xs text-navy-400">/rooms/{roomType.slug}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-navy-900">{formatMoney(roomType.basePrice)}</p>
                    <p className="text-[11px] text-navy-400">per night</p>
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-ivory px-3 py-2.5 text-center">
                  <div><dt className="text-[10px] uppercase tracking-wide text-navy-400">Rooms</dt><dd className="mt-0.5 text-sm font-semibold text-navy-900">{roomType.roomsCount}</dd></div>
                  <div><dt className="text-[10px] uppercase tracking-wide text-navy-400">Max guests</dt><dd className="mt-0.5 text-sm font-semibold text-navy-900">{roomType.maxGuests}</dd></div>
                  <div><dt className="text-[10px] uppercase tracking-wide text-navy-400">Sort</dt><dd className="mt-0.5 text-sm font-semibold text-navy-900">{roomType.sortOrder}</dd></div>
                </dl>
                <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-navy-500">{roomType.descriptionEn}</p>
                <p className="mt-2 text-[11px] text-navy-400">{roomType.amenities.length} amenities · {roomType.images.length} photos · updated {formatDate(roomType.updatedAt)}</p>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-navy-50 pt-4">
                  <Link to={`/admin/room-types/${roomType.id}`} className="btn-outline btn-sm flex-1 justify-center">
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </Link>
                  {hasPermission('rooms.view') && (
                    <Link to={`/admin/rooms?roomTypeId=${roomType.id}`} className="btn-ghost btn-sm">Rooms</Link>
                  )}
                  {!roomType.isArchived && hasPermission('rooms.delete') && (
                    <button type="button" className="btn-ghost btn-sm text-red-600 hover:bg-red-50" onClick={() => setArchiveTarget(roomType)}>
                      <Archive className="h-3.5 w-3.5" /> Archive
                    </button>
                  )}
                  {roomType.isArchived && hasPermission('rooms.update') && (
                    <button type="button" className="btn-ghost btn-sm text-emerald-700 hover:bg-emerald-50" onClick={() => restore.mutate(roomType.id)} disabled={restore.isPending}>
                      <RotateCcw className="h-3.5 w-3.5" /> Restore
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={Boolean(archiveTarget)} onClose={() => setArchiveTarget(null)} title={`Archive ${archiveTarget?.name ?? 'room category'}?`}>
        <p className="text-sm leading-relaxed text-navy-600">
          The category will be hidden from the public site and cannot receive new bookings. Existing bookings and history stay intact.
          {archiveTarget && archiveTarget.roomsCount > 0 && ' Every room in this category must be archived first — or archive it after its rooms.'}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={() => setArchiveTarget(null)}>Cancel</button>
          <button
            type="button"
            className="btn-danger"
            disabled={archive.isPending}
            onClick={() => archiveTarget && archive.mutate(archiveTarget.id)}
          >
            {archive.isPending ? 'Archiving…' : 'Archive category'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
