import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ImagePlus, Save, Star, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import type { AdminRoomType, Amenity } from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { ErrorState, PageLoader } from '../../components/ui';

const CATEGORIES = ['Standard', 'Deluxe', 'Executive', 'Suite', 'Presidential Suite'];

interface FormState {
  name: string;
  nameMm: string;
  category: string;
  descriptionEn: string;
  descriptionMm: string;
  basePrice: string;
  maxGuests: string;
  bedType: string;
  sizeSqm: string;
  sortOrder: string;
  isActive: boolean;
  amenityIds: string[];
}

const EMPTY_FORM: FormState = {
  name: '',
  nameMm: '',
  category: 'Standard',
  descriptionEn: '',
  descriptionMm: '',
  basePrice: '',
  maxGuests: '2',
  bedType: 'King bed',
  sizeSqm: '',
  sortOrder: '0',
  isActive: true,
  amenityIds: [],
};

export function AdminRoomTypeFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');
  const [imageForm, setImageForm] = useState({ url: '', altEn: '', isPrimary: false });
  const [imageError, setImageError] = useState('');

  const amenitiesQuery = useQuery({
    queryKey: ['admin', 'amenities'],
    queryFn: async () => (await api.get<Amenity[]>('/admin/amenities')).data,
  });

  const roomTypeQuery = useQuery({
    queryKey: ['admin', 'room-type', id],
    enabled: isEdit,
    queryFn: async () => (await api.get<AdminRoomType>(`/admin/room-types/${id}`)).data,
  });

  useEffect(() => {
    const rt = roomTypeQuery.data;
    if (!rt) return;
    setForm({
      name: rt.name,
      nameMm: rt.nameMm ?? '',
      category: rt.category ?? 'Standard',
      descriptionEn: rt.descriptionEn,
      descriptionMm: rt.descriptionMm ?? '',
      basePrice: rt.basePrice,
      maxGuests: String(rt.maxGuests),
      bedType: rt.bedType,
      sizeSqm: rt.sizeSqm != null ? String(rt.sizeSqm) : '',
      sortOrder: String(rt.sortOrder),
      isActive: rt.isActive,
      amenityIds: rt.amenities.map((amenity) => amenity.id),
    });
  }, [roomTypeQuery.data]);

  const payload = () => ({
    name: form.name.trim(),
    nameMm: form.nameMm.trim() || null,
    category: form.category.trim() || null,
    descriptionEn: form.descriptionEn.trim(),
    descriptionMm: form.descriptionMm.trim() || null,
    basePrice: Number(form.basePrice),
    maxGuests: Number(form.maxGuests),
    bedType: form.bedType.trim(),
    sizeSqm: form.sizeSqm ? Number(form.sizeSqm) : null,
    sortOrder: Number(form.sortOrder || 0),
    isActive: form.isActive,
    amenityIds: form.amenityIds,
  });

  const save = useMutation({
    mutationFn: async () => {
      if (isEdit) return (await api.patch<AdminRoomType>(`/admin/room-types/${id}`, payload())).data;
      return (await api.post<AdminRoomType>('/admin/room-types', payload())).data;
    },
    onSuccess: async (rt) => {
      setError('');
      toast.success(isEdit ? 'Room category saved.' : 'Room category created. Add photos and rooms next.');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'room-types'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'room-type', rt.id] });
      if (!isEdit) navigate(`/admin/room-types/${rt.id}`, { replace: true });
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const addImage = useMutation({
    mutationFn: async () => (await api.post(`/admin/room-types/${id}/images`, { url: imageForm.url.trim(), altEn: imageForm.altEn.trim() || undefined, isPrimary: imageForm.isPrimary || undefined })).data,
    onSuccess: async () => {
      toast.success('Photo added.');
      setImageForm({ url: '', altEn: '', isPrimary: false });
      setImageError('');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'room-type', id] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'room-types'] });
    },
    onError: (err) => setImageError(errorMessage(err)),
  });

  const updateImage = useMutation({
    mutationFn: async ({ imageId, body }: { imageId: string; body: Record<string, unknown> }) => (await api.patch(`/admin/room-types/${id}/images/${imageId}`, body)).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'room-type', id] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'room-types'] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const deleteImage = useMutation({
    mutationFn: async (imageId: string) => (await api.delete(`/admin/room-types/${id}/images/${imageId}`)).data,
    onSuccess: async () => {
      toast.success('Photo removed.');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'room-type', id] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'room-types'] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const toggleAmenity = (amenityId: string) =>
    setForm((prev) => ({
      ...prev,
      amenityIds: prev.amenityIds.includes(amenityId) ? prev.amenityIds.filter((item) => item !== amenityId) : [...prev.amenityIds, amenityId],
    }));

  const roomType = roomTypeQuery.data;

  if (isEdit && roomTypeQuery.isLoading) return <PageLoader />;
  if (isEdit && (roomTypeQuery.isError || !roomType)) {
    return (
      <div>
        <ErrorState message={errorMessage(roomTypeQuery.error, 'Room category not found.')} onRetry={() => void roomTypeQuery.refetch()} />
        <div className="mt-4"><Link to="/admin/room-types" className="link">← Back to room categories</Link></div>
      </div>
    );
  }

  return (
    <div>
      <Link to="/admin/room-types" className="inline-flex items-center gap-1.5 text-sm text-navy-500 transition hover:text-gold-700">
        <ArrowLeft className="h-4 w-4" /> Room categories
      </Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{isEdit ? 'Edit category' : 'New category'}</p>
          <h1 className="mt-1 font-serif text-3xl text-navy-900">{isEdit ? roomType?.name : 'Create a room category'}</h1>
        </div>
        {isEdit && (
          <Link to={`/admin/rooms?roomTypeId=${id}`} className="btn-outline btn-sm">Manage rooms in this category</Link>
        )}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_0.9fr]">
        <form
          className="space-y-6"
          onSubmit={(event) => {
            event.preventDefault();
            setError('');
            save.mutate();
          }}
        >
          <div className="card p-6">
            <h2 className="font-serif text-xl text-navy-900">Basic information</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">Name (English) *</span>
                <input required minLength={2} maxLength={80} value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} className="input" placeholder="Deluxe River View Room" />
              </label>
              <label className="block">
                <span className="label">Name (Myanmar)</span>
                <input value={form.nameMm} onChange={(event) => setForm((prev) => ({ ...prev, nameMm: event.target.value }))} className="input" maxLength={80} />
              </label>
              <label className="block">
                <span className="label">Category</span>
                <input list="room-categories" value={form.category} onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))} className="input" maxLength={60} />
                <datalist id="room-categories">{CATEGORIES.map((item) => <option key={item} value={item} />)}</datalist>
              </label>
              <label className="block">
                <span className="label">Bed type *</span>
                <input required minLength={2} maxLength={80} value={form.bedType} onChange={(event) => setForm((prev) => ({ ...prev, bedType: event.target.value }))} className="input" placeholder="King bed" />
              </label>
              <label className="block sm:col-span-2">
                <span className="label">Description (English) *</span>
                <textarea required minLength={20} maxLength={6000} rows={4} value={form.descriptionEn} onChange={(event) => setForm((prev) => ({ ...prev, descriptionEn: event.target.value }))} className="input resize-y" placeholder="Describe the room, views, design and what makes it special (min. 20 characters)." />
              </label>
              <label className="block sm:col-span-2">
                <span className="label">Description (Myanmar)</span>
                <textarea rows={3} maxLength={6000} value={form.descriptionMm} onChange={(event) => setForm((prev) => ({ ...prev, descriptionMm: event.target.value }))} className="input resize-y" />
              </label>
            </div>
          </div>

          <div className="card p-6">
            <h2 className="font-serif text-xl text-navy-900">Pricing & capacity</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block">
                <span className="label">Base price / night (USD) *</span>
                <input type="number" required min={1} step="0.01" value={form.basePrice} onChange={(event) => setForm((prev) => ({ ...prev, basePrice: event.target.value }))} className="input" placeholder="260" />
                <span className="mt-1 block text-[11px] text-navy-400">Before tax and service charge.</span>
              </label>
              <label className="block">
                <span className="label">Max guests / room *</span>
                <input type="number" required min={1} max={20} value={form.maxGuests} onChange={(event) => setForm((prev) => ({ ...prev, maxGuests: event.target.value }))} className="input" />
              </label>
              <label className="block">
                <span className="label">Size (m²)</span>
                <input type="number" min={5} max={3000} value={form.sizeSqm} onChange={(event) => setForm((prev) => ({ ...prev, sizeSqm: event.target.value }))} className="input" placeholder="e.g. 48" />
              </label>
              <label className="block">
                <span className="label">Display order</span>
                <input type="number" min={0} max={999} value={form.sortOrder} onChange={(event) => setForm((prev) => ({ ...prev, sortOrder: event.target.value }))} className="input" />
                <span className="mt-1 block text-[11px] text-navy-400">Lower numbers appear first.</span>
              </label>
              <label className="flex items-center gap-2.5 rounded-xl border border-navy-100 px-3.5 py-3 text-sm text-navy-700 sm:mt-6">
                <input type="checkbox" checked={form.isActive} onChange={(event) => setForm((prev) => ({ ...prev, isActive: event.target.checked }))} className="accent-gold-600" />
                Visible & bookable on the website
              </label>
            </div>
          </div>

          <div className="card p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-serif text-xl text-navy-900">Amenities</h2>
              <span className="text-xs text-navy-400">{form.amenityIds.length} selected</span>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(amenitiesQuery.data ?? []).map((amenity) => (
                <label key={amenity.id} className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm transition ${form.amenityIds.includes(amenity.id) ? 'border-gold bg-gold-50/60 text-navy-900' : 'border-navy-100 text-navy-600 hover:border-navy-200'}`}>
                  <input type="checkbox" checked={form.amenityIds.includes(amenity.id)} onChange={() => toggleAmenity(amenity.id)} className="accent-gold-600" />
                  {amenity.name}
                </label>
              ))}
            </div>
          </div>

          {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

          <div className="flex flex-wrap gap-3">
            <button type="submit" className="btn-primary" disabled={save.isPending}>
              <Save className="h-4 w-4" /> {save.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Create room category'}
            </button>
            <Link to="/admin/room-types" className="btn-outline">Cancel</Link>
          </div>
        </form>

        <div className="space-y-6">
          <div className="card p-6">
            <h2 className="font-serif text-xl text-navy-900">Summary</h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between"><dt className="text-navy-400">Rate</dt><dd className="font-medium text-navy-900">{form.basePrice ? formatMoney(Number(form.basePrice)) + ' / night' : '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-navy-400">Max guests</dt><dd className="text-navy-800">{form.maxGuests || '—'} per room</dd></div>
              <div className="flex justify-between"><dt className="text-navy-400">Bed</dt><dd className="text-navy-800">{form.bedType || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-navy-400">Rooms assigned</dt><dd className="text-navy-800">{roomType?.roomsCount ?? (isEdit ? '…' : '0')}</dd></div>
              <div className="flex justify-between"><dt className="text-navy-400">Visibility</dt><dd>{form.isActive ? <span className="badge bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">Active</span> : <span className="badge bg-slate-100 text-slate-600 ring-1 ring-slate-200">Hidden</span>}</dd></div>
            </dl>
          </div>

          {isEdit ? (
            <div className="card p-6">
              <h2 className="font-serif text-xl text-navy-900">Photos</h2>
              <p className="mt-1 text-xs text-navy-400">Add photos by URL. The first photo (or the primary one) is used on cards and the room page.</p>
              <form
                className="mt-4 space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  setImageError('');
                  addImage.mutate();
                }}
              >
                <label className="block">
                  <span className="label">Image URL *</span>
                  <input type="url" required value={imageForm.url} onChange={(event) => setImageForm((prev) => ({ ...prev, url: event.target.value }))} className="input" placeholder="https://images.unsplash.com/..." />
                </label>
                <label className="block">
                  <span className="label">Alt text</span>
                  <input value={imageForm.altEn} onChange={(event) => setImageForm((prev) => ({ ...prev, altEn: event.target.value }))} className="input" maxLength={160} placeholder="Describe the photo" />
                </label>
                <label className="flex items-center gap-2 text-sm text-navy-600">
                  <input type="checkbox" checked={imageForm.isPrimary} onChange={(event) => setImageForm((prev) => ({ ...prev, isPrimary: event.target.checked }))} className="accent-gold-600" />
                  Use as primary photo
                </label>
                {imageError && <p className="field-error">{imageError}</p>}
                <button type="submit" className="btn-outline btn-sm w-full justify-center" disabled={addImage.isPending}>
                  <ImagePlus className="h-4 w-4" /> {addImage.isPending ? 'Adding…' : 'Add photo'}
                </button>
              </form>

              <div className="mt-5 space-y-3">
                {(roomType?.images ?? []).map((image) => (
                  <div key={image.id} className="flex items-center gap-3 rounded-xl border border-navy-100 p-2.5">
                    <img src={image.url} alt={image.altEn ?? ''} className="h-14 w-20 shrink-0 rounded-lg object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-navy-600">{image.altEn ?? 'No alt text'}</p>
                      {image.isPrimary ? (
                        <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-gold-700"><Star className="h-3 w-3 fill-current" /> Primary</span>
                      ) : (
                        <button type="button" className="link mt-1 text-[11px]" onClick={() => updateImage.mutate({ imageId: image.id, body: { isPrimary: true } })}>
                          Make primary
                        </button>
                      )}
                    </div>
                    <button type="button" className="rounded-lg p-2 text-navy-300 transition hover:bg-red-50 hover:text-red-600" onClick={() => deleteImage.mutate(image.id)} aria-label="Delete photo">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                {(roomType?.images.length ?? 0) === 0 && <p className="text-sm text-navy-400">No photos yet.</p>}
              </div>
            </div>
          ) : (
            <div className="card p-6 text-sm text-navy-500">
              Save the category first — you can then add photos, amenities and individual rooms.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
