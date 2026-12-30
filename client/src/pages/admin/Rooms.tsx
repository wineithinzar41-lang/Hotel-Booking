import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Edit3, Plus, Search } from 'lucide-react';
import { api, buildQuery, errorMessage } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import type { AdminRoom, AdminRoomType, PaginationMeta, RoomStatus } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { EmptyState, ErrorState, Modal, Pagination, PageLoader, StatusBadge } from '../../components/ui';

const STATUSES: RoomStatus[] = ['AVAILABLE', 'CLEANING', 'MAINTENANCE', 'OUT_OF_ORDER'];

interface RoomFormState {
  roomNumber: string;
  roomTypeId: string;
  floor: string;
  status: RoomStatus;
  notes: string;
  isActive: boolean;
}

export function AdminRoomsPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();

  const search = params.get('search') ?? '';
  const roomTypeId = params.get('roomTypeId') ?? '';
  const status = params.get('status') ?? '';
  const archived = params.get('archived') ?? 'active';
  const page = Math.max(1, Number(params.get('page') ?? 1));

  const [draftSearch, setDraftSearch] = useState(search);
  useEffect(() => setDraftSearch(search), [search]);

  const [modal, setModal] = useState<{ mode: 'create' } | { mode: 'edit'; room: AdminRoom } | null>(null);
  const [archiveRoom, setArchiveRoom] = useState<AdminRoom | null>(null);
  const [form, setForm] = useState<RoomFormState>({ roomNumber: '', roomTypeId: '', floor: '1', status: 'AVAILABLE', notes: '', isActive: true });
  const [formError, setFormError] = useState('');

  const roomTypesQuery = useQuery({
    queryKey: ['admin', 'room-types', false],
    queryFn: async () => (await api.get<AdminRoomType[]>('/admin/room-types')).data,
  });

  const query = useQuery({
    queryKey: ['admin', 'rooms', search, roomTypeId, status, archived, page],
    queryFn: async () => {
      const res = await api.get<AdminRoom[], PaginationMeta>(
        `/admin/rooms${buildQuery({
          search: search || undefined,
          roomTypeId: roomTypeId || undefined,
          status: status || undefined,
          archived,
          page,
          limit: 20,
        })}`,
      );
      return { items: res.data, meta: res.meta };
    },
  });

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value && !(key === 'archived' && value === 'active')) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const openCreate = () => {
    setForm({ roomNumber: '', roomTypeId: roomTypesQuery.data?.[0]?.id ?? '', floor: '1', status: 'AVAILABLE', notes: '', isActive: true });
    setFormError('');
    setModal({ mode: 'create' });
  };

  const openEdit = (room: AdminRoom) => {
    setForm({ roomNumber: room.roomNumber, roomTypeId: room.roomTypeId, floor: String(room.floor), status: room.status, notes: room.notes ?? '', isActive: room.isActive });
    setFormError('');
    setModal({ mode: 'edit', room });
  };

  const saveRoom = useMutation({
    mutationFn: async () => {
      const body = {
        roomNumber: form.roomNumber.trim(),
        roomTypeId: form.roomTypeId,
        floor: Number(form.floor || 0),
        status: form.status,
        notes: form.notes.trim() || null,
      };
      if (modal?.mode === 'edit') return (await api.patch<AdminRoom>(`/admin/rooms/${modal.room.id}`, { ...body, isActive: form.isActive })).data;
      return (await api.post<AdminRoom>('/admin/rooms', body)).data;
    },
    onSuccess: async () => {
      toast.success(modal?.mode === 'edit' ? 'Room updated.' : 'Room created.');
      setModal(null);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'rooms'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'room-types'] });
    },
    onError: (err) => setFormError(errorMessage(err)),
  });

  const archiveMutation = useMutation({
    mutationFn: async (id: string) => (await api.delete(`/admin/rooms/${id}`)).data,
    onSuccess: async () => {
      toast.success('Room archived.');
      setArchiveRoom(null);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'rooms'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'room-types'] });
    },
    onError: (err) => { setArchiveRoom(null); toast.error(errorMessage(err)); },
  });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Inventory</p>
          <h1 className="mt-1 font-serif text-3xl text-navy-900">Rooms</h1>
          <p className="mt-1 text-sm text-navy-500">Physical rooms, their housekeeping status and current occupancy.</p>
        </div>
        {hasPermission('rooms.create') && (
          <button type="button" className="btn-primary btn-sm" onClick={openCreate}><Plus className="h-4 w-4" /> Add room</button>
        )}
      </div>

      <div className="card mt-6 p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <form
            className="relative xl:col-span-2"
            onSubmit={(event) => { event.preventDefault(); setParam('search', draftSearch.trim()); }}
          >
            <span className="label">Search</span>
            <Search className="pointer-events-none absolute left-3 top-[34px] h-4 w-4 text-navy-300" />
            <input value={draftSearch} onChange={(event) => setDraftSearch(event.target.value)} onBlur={() => setParam('search', draftSearch.trim())} className="input pl-9" placeholder="Room number or guest name" />
          </form>
          <label className="block">
            <span className="label">Room category</span>
            <select value={roomTypeId} onChange={(event) => setParam('roomTypeId', event.target.value)} className="input">
              <option value="">All categories</option>
              {(roomTypesQuery.data ?? []).map((rt) => <option key={rt.id} value={rt.id}>{rt.name}{rt.isArchived ? ' (archived)' : ''}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Housekeeping status</span>
            <select value={status} onChange={(event) => setParam('status', event.target.value)} className="input">
              <option value="">All statuses</option>
              {STATUSES.map((item) => <option key={item} value={item}>{item.replace('_', ' ')}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Archived</span>
            <select value={archived} onChange={(event) => setParam('archived', event.target.value)} className="input">
              <option value="active">Active rooms</option>
              <option value="archived">Archived only</option>
              <option value="all">All rooms</option>
            </select>
          </label>
        </div>
        {roomTypeId && (
          <p className="mt-3 text-xs text-navy-500">
            Filtered by category.{' '}
            <Link to={`/admin/room-types/${roomTypeId}`} className="link">Edit this category →</Link>
          </p>
        )}
      </div>

      <div className="card mt-5 overflow-hidden">
        {query.isLoading ? (
          <div className="p-10"><PageLoader /></div>
        ) : query.isError ? (
          <div className="p-6"><ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} /></div>
        ) : (query.data?.items.length ?? 0) === 0 ? (
          <div className="p-6"><EmptyState title="No rooms found" description="Adjust the filters or add a new room." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Room</th>
                  <th>Category</th>
                  <th>Floor</th>
                  <th>Housekeeping</th>
                  <th>Current stay</th>
                  <th className="text-right">Rate / night</th>
                  <th>Visibility</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {query.data!.items.map((room) => (
                  <tr key={room.id}>
                    <td>
                      <p className="font-mono text-sm font-semibold text-navy-900">#{room.roomNumber}</p>
                      {room.notes && <p className="mt-0.5 max-w-[180px] truncate text-[11px] text-navy-400" title={room.notes}>{room.notes}</p>}
                    </td>
                    <td>
                      <p className="text-sm text-navy-800">{room.roomType.name}</p>
                      <p className="text-[11px] text-navy-400">max {room.roomType.maxGuests} guests</p>
                    </td>
                    <td className="text-sm text-navy-600">{room.floor}</td>
                    <td><StatusBadge status={room.status} /></td>
                    <td>
                      {room.currentStay ? (
                        <Link to={`/admin/bookings/${room.currentStay.bookingId}`} className="block text-xs">
                          <span className="font-mono font-semibold text-navy-900 hover:text-gold-700">{room.currentStay.reference}</span>
                          <span className="mt-0.5 block text-navy-500">{room.currentStay.guestName} · until {formatDate(room.currentStay.checkOutDate)}</span>
                        </Link>
                      ) : (
                        <span className="text-xs text-navy-400">Vacant</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right text-sm font-medium text-navy-900">
                      {formatMoney(room.roomType.basePrice)}
                      <span className="block text-[11px] font-normal text-navy-400">floor {room.floor}</span>
                    </td>
                    <td>
                      {room.isArchived ? (
                        <span className="badge bg-slate-100 text-slate-600 ring-1 ring-slate-200">Archived</span>
                      ) : room.isActive ? (
                        <StatusBadge status="ACTIVE" />
                      ) : (
                        <StatusBadge status="INACTIVE" />
                      )}
                    </td>
                    <td>
                      <div className="flex justify-end gap-1.5">
                        {!room.isArchived && hasPermission('rooms.update') && (
                          <button type="button" className="btn-ghost btn-sm" onClick={() => openEdit(room)}><Edit3 className="h-3.5 w-3.5" /> Edit</button>
                        )}
                        {!room.isArchived && hasPermission('rooms.delete') && (
                          <button type="button" className="btn-ghost btn-sm text-red-600 hover:bg-red-50" onClick={() => setArchiveRoom(room)} title="Archive room"><Archive className="h-3.5 w-3.5" /></button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {query.data?.meta && (
          <div className="border-t border-navy-50 px-5 pb-2">
            <Pagination page={query.data.meta.page} totalPages={query.data.meta.totalPages} onChange={(next) => setParam('page', String(next))} />
            <p className="pb-3 text-xs text-navy-400">{query.data.meta.total} room{query.data.meta.total === 1 ? '' : 's'}</p>
          </div>
        )}
      </div>

      <Modal open={Boolean(modal)} onClose={() => setModal(null)} title={modal?.mode === 'edit' ? `Edit room #${modal.room.roomNumber}` : 'Add a new room'}>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setFormError('');
            saveRoom.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Room number *</span>
              <input required value={form.roomNumber} onChange={(event) => setForm((prev) => ({ ...prev, roomNumber: event.target.value }))} className="input" maxLength={20} placeholder="e.g. 501" />
            </label>
            <label className="block">
              <span className="label">Room category *</span>
              <select required value={form.roomTypeId} onChange={(event) => setForm((prev) => ({ ...prev, roomTypeId: event.target.value }))} className="input">
                <option value="" disabled>Select category</option>
                {(roomTypesQuery.data ?? []).filter((rt) => !rt.isArchived).map((rt) => <option key={rt.id} value={rt.id}>{rt.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">Floor</span>
              <input type="number" min={0} max={200} value={form.floor} onChange={(event) => setForm((prev) => ({ ...prev, floor: event.target.value }))} className="input" />
            </label>
            <label className="block">
              <span className="label">Housekeeping status</span>
              <select value={form.status} onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value as RoomStatus }))} className="input">
                {STATUSES.map((item) => <option key={item} value={item}>{item.replace('_', ' ')}</option>)}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Internal notes</span>
              <textarea rows={2} maxLength={500} value={form.notes} onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))} className="input resize-y" placeholder="e.g. Connecting door to 502, quiet side" />
            </label>
            {modal?.mode === 'edit' && (
              <label className="flex items-center gap-2.5 text-sm text-navy-700 sm:col-span-2">
                <input type="checkbox" checked={form.isActive} onChange={(event) => setForm((prev) => ({ ...prev, isActive: event.target.checked }))} className="accent-gold-600" />
                Room is active and can be assigned to bookings
              </label>
            )}
          </div>
          {formError && <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{formError}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-outline" onClick={() => setModal(null)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saveRoom.isPending}>{saveRoom.isPending ? 'Saving…' : modal?.mode === 'edit' ? 'Save changes' : 'Create room'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(archiveRoom)} onClose={() => setArchiveRoom(null)} title={`Archive room #${archiveRoom?.roomNumber ?? ''}?`}>
        <p className="text-sm leading-relaxed text-navy-600">
          Archived rooms are removed from availability and future bookings. Past bookings keep their room history. Rooms with an active stay cannot be archived until the guest checks out.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={() => setArchiveRoom(null)}>Cancel</button>
          <button type="button" className="btn-danger" disabled={archiveMutation.isPending} onClick={() => archiveRoom && archiveMutation.mutate(archiveRoom.id)}>
            {archiveMutation.isPending ? 'Archiving…' : 'Archive room'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
