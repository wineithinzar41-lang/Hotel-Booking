import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, RotateCcw, Search, SlidersHorizontal, Users } from 'lucide-react';
import { api, buildQuery, errorMessage } from '../../lib/api';
import { addDays, hotelToday, nightsBetween, nightsLabel } from '../../lib/format';
import type { PaginationMeta, RoomTypePublic } from '../../lib/types';
import { RoomCard } from '../../components/RoomCard';
import { EmptyState, ErrorState, PageLoader, Pagination } from '../../components/ui';

const CATEGORIES = ['Standard', 'Deluxe', 'Executive', 'Suite', 'Presidential Suite'];
const AMENITY_OPTIONS: Array<{ key: string; label: string }> = [
  { key: 'wifi', label: 'High-speed Wi-Fi' },
  { key: 'breakfast', label: 'Gourmet breakfast' },
  { key: 'bathtub', label: 'Soaking bathtub' },
  { key: 'balcony', label: 'Private balcony' },
  { key: 'city-view', label: 'City skyline view' },
  { key: 'pool-access', label: 'Infinity pool access' },
  { key: 'lounge-access', label: 'Executive lounge access' },
  { key: 'jacuzzi', label: 'Private jacuzzi' },
  { key: 'butler-service', label: '24-hour butler service' },
  { key: 'workspace', label: 'Executive workspace' },
];

interface RoomsMeta extends PaginationMeta {
  range: { checkIn: string; checkOut: string; nights: number } | null;
}

export function RoomsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const today = hotelToday();

  const urlCheckIn = params.get('checkIn') ?? '';
  const urlCheckOut = params.get('checkOut') ?? '';
  const urlAdults = params.get('adults') ?? '2';
  const urlChildren = params.get('children') ?? '0';
  const urlRooms = params.get('rooms') ?? '1';
  const search = params.get('search') ?? '';
  const category = params.get('category') ?? '';
  const amenity = params.get('amenity') ?? '';
  const minPrice = params.get('minPrice') ?? '';
  const maxPrice = params.get('maxPrice') ?? '';
  const sort = params.get('sort') ?? 'recommended';
  const page = Math.max(1, Number(params.get('page') ?? 1));

  const [draft, setDraft] = useState({
    checkIn: urlCheckIn,
    checkOut: urlCheckOut,
    adults: urlAdults,
    children: urlChildren,
    rooms: urlRooms,
    search,
    category,
    amenity,
    minPrice,
    maxPrice,
  });
  const [dateError, setDateError] = useState('');

  useEffect(() => {
    setDraft({ checkIn: urlCheckIn, checkOut: urlCheckOut, adults: urlAdults, children: urlChildren, rooms: urlRooms, search, category, amenity, minPrice, maxPrice });
  }, [urlCheckIn, urlCheckOut, urlAdults, urlChildren, urlRooms, search, category, amenity, minPrice, maxPrice]);

  const apply = (overrides: Partial<typeof draft & { sort?: string; page?: string }> = {}) => {
    const merged = { ...draft, ...overrides };
    if (Boolean(merged.checkIn) !== Boolean(merged.checkOut)) {
      setDateError('Choose both a check-in and check-out date to see live availability and prices.');
      return;
    }
    if (merged.checkIn && merged.checkOut) {
      if (merged.checkOut <= merged.checkIn) {
        setDateError('Check-out must be after check-in.');
        return;
      }
      if (merged.checkIn < today) {
        setDateError('Check-in cannot be in the past.');
        return;
      }
    }
    if (merged.minPrice && merged.maxPrice && Number(merged.maxPrice) < Number(merged.minPrice)) {
      setDateError('Maximum price must be greater than minimum price.');
      return;
    }
    setDateError('');
    const query: Record<string, string> = {};
    for (const [key, value] of Object.entries(merged)) {
      if (value !== '' && value !== undefined) query[key] = String(value);
    }
    query.sort = overrides.sort ?? sort;
    if (query.sort === 'recommended') delete query.sort;
    if (overrides.page) query.page = overrides.page;
    setParams(new URLSearchParams(query));
  };

  const clearFilters = () => {
    setDateError('');
    setParams(new URLSearchParams());
  };

  const apiQuery = useMemo(
    () => ({
      checkIn: urlCheckIn || undefined,
      checkOut: urlCheckOut || undefined,
      adults: Number(urlAdults) || 1,
      children: Number(urlChildren) || 0,
      rooms: Number(urlRooms) || 1,
      search: search || undefined,
      category: category || undefined,
      amenity: amenity || undefined,
      minPrice: minPrice || undefined,
      maxPrice: maxPrice || undefined,
      sort,
      page,
      limit: 9,
    }),
    [urlCheckIn, urlCheckOut, urlAdults, urlChildren, urlRooms, search, category, amenity, minPrice, maxPrice, sort, page],
  );

  const rooms = useQuery({
    queryKey: ['rooms', 'list', apiQuery],
    queryFn: async () => {
      const res = await api.get<RoomTypePublic[], RoomsMeta>(`/rooms${buildQuery(apiQuery)}`);
      return { items: res.data, meta: res.meta };
    },
    enabled: !urlCheckIn || !urlCheckOut || urlCheckOut > urlCheckIn,
  });

  const nights = urlCheckIn && urlCheckOut && urlCheckOut > urlCheckIn ? nightsBetween(urlCheckIn, urlCheckOut) : 0;
  const activeFilters = [search, category, amenity, minPrice, maxPrice, urlCheckIn].filter(Boolean).length;
  const total = rooms.data?.meta?.total ?? 0;

  return (
    <div>
      <section className="bg-navy-900 py-14 text-white">
        <div className="section">
          <p className="eyebrow text-gold">{t('rooms.eyebrow')}</p>
          <h1 className="mt-3 font-serif text-4xl sm:text-5xl">{t('rooms.title')}</h1>
          <p className="mt-3 max-w-2xl text-white/70">{t('rooms.subtitle')}</p>
        </div>
      </section>

      <section className="section py-10">
        <form
          className="card p-5 sm:p-6"
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
        >
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <label className="block">
              <span className="label flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-gold-600" /> {t('common.checkIn')}</span>
              <input
                type="date"
                min={today}
                value={draft.checkIn}
                onChange={(event) => setDraft((prev) => ({ ...prev, checkIn: event.target.value, checkOut: prev.checkOut && prev.checkOut <= event.target.value ? addDays(event.target.value, 1) : prev.checkOut }))}
                className="input"
              />
            </label>
            <label className="block">
              <span className="label flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-gold-600" /> {t('common.checkOut')}</span>
              <input
                type="date"
                min={draft.checkIn ? addDays(draft.checkIn, 1) : addDays(today, 1)}
                value={draft.checkOut}
                onChange={(event) => setDraft((prev) => ({ ...prev, checkOut: event.target.value }))}
                className="input"
              />
            </label>
            <label className="block">
              <span className="label flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-gold-600" /> {t('common.guests')}</span>
              <div className="flex gap-2">
                <select value={draft.adults} onChange={(event) => setDraft((prev) => ({ ...prev, adults: event.target.value }))} className="input" aria-label="Adults">
                  {[1, 2, 3, 4, 5, 6].map((count) => <option key={count} value={count}>{count} {t('common.adults')}</option>)}
                </select>
                <select value={draft.children} onChange={(event) => setDraft((prev) => ({ ...prev, children: event.target.value }))} className="input" aria-label="Children">
                  {[0, 1, 2, 3, 4].map((count) => <option key={count} value={count}>{count} {t('common.children')}</option>)}
                </select>
              </div>
            </label>
            <label className="block">
              <span className="label">{t('common.rooms')}</span>
              <select value={draft.rooms} onChange={(event) => setDraft((prev) => ({ ...prev, rooms: event.target.value }))} className="input">
                {[1, 2, 3, 4, 5].map((count) => <option key={count} value={count}>{count} {count === 1 ? t('common.room') : t('common.rooms')}</option>)}
              </select>
            </label>
          </div>

          <div className="mt-4 grid gap-4 border-t border-navy-50 pt-4 md:grid-cols-2 xl:grid-cols-5">
            <label className="block md:col-span-2 xl:col-span-1">
              <span className="label">{t('common.search')}</span>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
                <input value={draft.search} onChange={(event) => setDraft((prev) => ({ ...prev, search: event.target.value }))} placeholder="Suite, balcony, view..." className="input pl-9" maxLength={80} />
              </div>
            </label>
            <label className="block">
              <span className="label">Category</span>
              <select value={draft.category} onChange={(event) => setDraft((prev) => ({ ...prev, category: event.target.value }))} className="input">
                <option value="">{t('rooms.allCategories')}</option>
                {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">Amenity</span>
              <select value={draft.amenity} onChange={(event) => setDraft((prev) => ({ ...prev, amenity: event.target.value }))} className="input">
                <option value="">Any amenity</option>
                {AMENITY_OPTIONS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
              </select>
            </label>
            <div>
              <span className="label">Price per night ({urlCheckIn ? 'total incl. taxes' : 'from'})</span>
              <div className="flex items-center gap-2">
                <input type="number" min={0} step={10} placeholder="Min" value={draft.minPrice} onChange={(event) => setDraft((prev) => ({ ...prev, minPrice: event.target.value }))} className="input" />
                <span className="text-navy-300">–</span>
                <input type="number" min={0} step={10} placeholder="Max" value={draft.maxPrice} onChange={(event) => setDraft((prev) => ({ ...prev, maxPrice: event.target.value }))} className="input" />
              </div>
            </div>
            <div className="flex items-end gap-2">
              <button type="submit" className="btn-primary flex-1">
                <SlidersHorizontal className="h-4 w-4" /> {t('rooms.applyFilters')}
              </button>
            </div>
          </div>
          {dateError && <p className="mt-3 text-xs text-red-600">{dateError}</p>}
        </form>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-navy-500">
              {rooms.isLoading ? t('common.loading') : `${total} ${total === 1 ? t('rooms.category') : t('rooms.categories')} ${t('common.found')}`}
              {nights > 0 && <span className="text-navy-400"> · {nightsLabel(nights, t)} {urlCheckIn} → {urlCheckOut}</span>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeFilters > 0 && (
              <button type="button" onClick={clearFilters} className="btn-ghost btn-sm">
                <RotateCcw className="h-3.5 w-3.5" /> Clear ({activeFilters})
              </button>
            )}
            <label className="flex items-center gap-2 text-xs text-navy-500">
              Sort
              <select value={sort} onChange={(event) => apply({ sort: event.target.value })} className="input h-9 py-1.5 text-sm">
                <option value="recommended">{t('rooms.sortRecommended')}</option>
                <option value="price_asc">{t('rooms.sortPriceAsc')}</option>
                <option value="price_desc">{t('rooms.sortPriceDesc')}</option>
                <option value="name_asc">Name A–Z</option>
                <option value="name_desc">Name Z–A</option>
              </select>
            </label>
          </div>
        </div>

        <div className="mt-6">
          {rooms.isLoading ? (
            <PageLoader />
          ) : rooms.isError ? (
            <ErrorState message={errorMessage(rooms.error)} onRetry={() => void rooms.refetch()} />
          ) : (rooms.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              title={t('rooms.noRoomsTitle')}
              description={urlCheckIn ? t('rooms.noRoomsHint') : 'Try adjusting your search or filters to see more room categories.'}
              action={<button type="button" className="btn-outline" onClick={clearFilters}>{t('rooms.clearFilters')}</button>}
            />
          ) : (
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {rooms.data!.items.map((room) => (
                <RoomCard key={room.id} room={room} query={{ checkIn: urlCheckIn, checkOut: urlCheckOut, adults: urlAdults, children: urlChildren, rooms: urlRooms }} />
              ))}
            </div>
          )}
        </div>

        {rooms.data?.meta && rooms.data.meta.totalPages > 1 && (
          <div className="mt-8">
            <Pagination page={rooms.data.meta.page} totalPages={rooms.data.meta.totalPages} onChange={(next) => apply({ page: String(next) })} />
          </div>
        )}
      </section>
    </div>
  );
}
