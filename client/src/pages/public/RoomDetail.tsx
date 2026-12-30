import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  CalendarDays,
  Check,
  MapPin,
  Maximize2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api, buildQuery, errorMessage } from '../../lib/api';
import { addDays, formatDate, formatMoney, hotelToday, nightsBetween, nightsLabel } from '../../lib/format';
import type { RoomCalendar, RoomTypeDetail } from '../../lib/types';
import { usePublicSettings } from '../../contexts/usePublicSettings';
import { ErrorState, PageLoader, Stars, StatusBadge } from '../../components/ui';

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1600&q=80';

export function RoomDetailPage() {
  const { slug = '' } = useParams();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { settings } = usePublicSettings();
  const [params, setParams] = useSearchParams();
  const today = hotelToday();

  const checkIn = params.get('checkIn') ?? '';
  const checkOut = params.get('checkOut') ?? '';
  const adults = Number(params.get('adults') ?? 2);
  const children = Number(params.get('children') ?? 0);
  const rooms = Number(params.get('rooms') ?? 1);

  const [draft, setDraft] = useState({ checkIn, checkOut, adults: String(adults), children: String(children), rooms: String(rooms) });
  const [dateError, setDateError] = useState('');
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => {
    setDraft({ checkIn, checkOut, adults: String(adults), children: String(children), rooms: String(rooms) });
  }, [checkIn, checkOut, adults, children, rooms]);

  const hasDates = Boolean(checkIn && checkOut);

  const query = useQuery({
    queryKey: ['room', slug, checkIn, checkOut, adults, children, rooms],
    queryFn: async () => {
      const res = await api.get<RoomTypeDetail>(
        `/rooms/${encodeURIComponent(slug)}${buildQuery({
          checkIn: checkIn || undefined,
          checkOut: checkOut || undefined,
          adults,
          children,
          rooms,
        })}`,
      );
      return res.data;
    },
  });

  const calendar = useQuery({
    queryKey: ['room', slug, 'calendar'],
    queryFn: async () => (await api.get<RoomCalendar>(`/rooms/${encodeURIComponent(slug)}/calendar`, { from: today, days: 28 })).data,
    enabled: query.isSuccess,
  });

  const room = query.data;
  const lang = i18n.language;
  const name = room ? (lang === 'mm' && room.nameMm ? room.nameMm : room.name) : '';
  const description = room ? (lang === 'mm' && room.descriptionMm ? room.descriptionMm : room.descriptionEn) : '';
  const images = useMemo(() => {
    const list = (room?.images ?? []).map((image) => image.url);
    return list.length > 0 ? list : [settings.coverImageUrl || FALLBACK_IMAGE];
  }, [room, settings.coverImageUrl]);

  const nights = hasDates && checkOut > checkIn ? nightsBetween(checkIn, checkOut) : 0;

  const applyStay = (event: React.FormEvent) => {
    event.preventDefault();
    if (Boolean(draft.checkIn) !== Boolean(draft.checkOut)) return setDateError('Select both a check-in and check-out date.');
    if (draft.checkIn && draft.checkOut) {
      if (draft.checkOut <= draft.checkIn) return setDateError('Check-out must be after check-in.');
      if (draft.checkIn < today) return setDateError('Check-in cannot be in the past.');
    }
    setDateError('');
    const next = new URLSearchParams();
    if (draft.checkIn) next.set('checkIn', draft.checkIn);
    if (draft.checkOut) next.set('checkOut', draft.checkOut);
    next.set('adults', draft.adults);
    next.set('children', draft.children);
    next.set('rooms', draft.rooms);
    setParams(next);
  };

  const canBook = Boolean(room && hasDates && nights > 0 && room.capacitySufficient !== false && (room.availableRooms ?? 0) >= rooms);

  const bookNow = () => {
    if (!room || !canBook) return;
    const next = new URLSearchParams({
      roomTypeId: room.id,
      checkIn,
      checkOut,
      adults: String(adults),
      children: String(children),
      rooms: String(rooms),
    });
    navigate(`/booking?${next.toString()}`);
  };

  if (query.isLoading) return <PageLoader />;
  if (query.isError || !room) {
    return (
      <div className="section py-16">
        <ErrorState message={errorMessage(query.error, 'This room category could not be found.')} onRetry={() => void query.refetch()} />
        <div className="mt-4 text-center">
          <Link to="/rooms" className="link">← Back to all rooms</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-ivory">
      <div className="section py-6">
        <Link to="/rooms" className="inline-flex items-center gap-1.5 text-sm text-navy-500 transition hover:text-gold-700">
          <ArrowLeft className="h-4 w-4" /> Back to rooms
        </Link>
      </div>

      <section className="section grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="relative overflow-hidden rounded-3xl bg-navy-900">
          <img src={images[Math.min(activeImage, images.length - 1)]} alt={name} className="aspect-[16/10] w-full object-cover" />
          <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-navy-800 backdrop-blur">
            {room.category ?? 'Room'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
          {images.slice(0, 2).map((url, index) => (
            <button
              key={`${url}-${index}`}
              type="button"
              onClick={() => setActiveImage(index)}
              className={`overflow-hidden rounded-2xl border-2 transition ${activeImage === index ? 'border-gold' : 'border-transparent opacity-90 hover:opacity-100'}`}
            >
              <img src={url} alt={`${name} view ${index + 1}`} className="aspect-[16/10] h-full w-full object-cover lg:aspect-[16/9]" loading="lazy" />
            </button>
          ))}
        </div>
      </section>

      <section className="section grid gap-10 py-10 lg:grid-cols-[1.55fr_0.95fr]">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-serif text-4xl leading-tight text-navy-900">{name}</h1>
              <p className="mt-2 flex items-center gap-2 text-sm text-navy-500">
                <MapPin className="h-4 w-4 text-gold-600" /> {settings.address}, {settings.city}
              </p>
            </div>
            <div className="text-right">
              <div className="flex items-center justify-end gap-2">
                <Stars rating={room.rating.average ?? 0} size={16} />
                <span className="text-sm font-medium text-navy-800">
                  {room.rating.average != null ? room.rating.average.toFixed(1) : 'New'}
                </span>
              </div>
              <p className="mt-1 text-xs text-navy-400">
                {room.rating.count} verified {room.rating.count === 1 ? 'review' : 'reviews'}
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { icon: Users, label: 'Max guests', value: `${room.maxGuests} per room` },
              { icon: BedDouble, label: 'Bed', value: room.bedType },
              { icon: Maximize2, label: 'Size', value: room.sizeSqm ? `${room.sizeSqm} m²` : '—' },
              { icon: ShieldCheck, label: 'Rooms available', value: room.availableRooms != null ? `${room.availableRooms} for your stay` : `${room.bookableRooms} in hotel` },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="rounded-2xl border border-navy-100 bg-white p-3.5">
                  <Icon className="h-4 w-4 text-gold-600" />
                  <p className="mt-2 text-[11px] uppercase tracking-wide text-navy-400">{item.label}</p>
                  <p className="mt-0.5 text-sm font-medium text-navy-900">{item.value}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-8">
            <h2 className="font-serif text-2xl text-navy-900">About this room</h2>
            <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-navy-600">{description}</p>
          </div>

          <div className="mt-8">
            <h2 className="font-serif text-2xl text-navy-900">Amenities</h2>
            <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {room.amenities.map((amenity) => (
                <li key={amenity.id} className="flex items-center gap-2.5 rounded-xl bg-white px-3.5 py-2.5 text-sm text-navy-700">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-50 text-gold-700">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  {lang === 'mm' && amenity.nameMm ? amenity.nameMm : amenity.name}
                </li>
              ))}
            </ul>
          </div>

          {calendar.data && (
            <div className="mt-8">
              <h2 className="font-serif text-2xl text-navy-900">Availability · next 4 weeks</h2>
              <p className="mt-1 text-sm text-navy-500">Number of rooms of this category still available for each night.</p>
              <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
                {calendar.data.calendar.map((day) => (
                  <div
                    key={day.date}
                    className={`rounded-lg border px-1 py-2 text-xs ${
                      day.availableRooms <= 0
                        ? 'border-red-100 bg-red-50 text-red-500'
                        : day.date === checkIn
                          ? 'border-gold bg-gold-50 text-navy-900'
                          : 'border-navy-100 bg-white text-navy-700'
                    }`}
                    title={`${day.date}: ${day.availableRooms} available`}
                  >
                    <p className="text-[10px] uppercase opacity-60">{formatDate(day.date, 'en-GB').slice(0, 6)}</p>
                    <p className="font-semibold">{day.availableRooms}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {room.reviews.length > 0 && (
            <div className="mt-10">
              <h2 className="font-serif text-2xl text-navy-900">Guest reviews</h2>
              <div className="mt-4 space-y-4">
                {room.reviews.map((review) => (
                  <article key={review.id} className="rounded-2xl border border-navy-100 bg-white p-5">
                    <div className="flex items-center justify-between gap-3">
                      <Stars rating={review.rating} size={15} />
                      <span className="text-xs text-navy-400">{formatDate(review.createdAt)}</span>
                    </div>
                    {review.title && <h3 className="mt-2 font-serif text-lg text-navy-900">{review.title}</h3>}
                    <p className="mt-1.5 text-sm leading-relaxed text-navy-600">{review.comment}</p>
                    <p className="mt-3 text-xs text-navy-400">— {review.guestName}</p>
                  </article>
                ))}
              </div>
              <Link to="/reviews" className="link mt-4 inline-block text-sm">Read all guest reviews →</Link>
            </div>
          )}
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-soft">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-navy-400">From</p>
                <p className="font-serif text-3xl text-navy-900">
                  {formatMoney(room.basePrice, settings.currency)}
                  <span className="ml-1 font-sans text-sm text-navy-400">/ {t('common.night')}</span>
                </p>
              </div>
              {room.availableRooms != null && (
                <span className={room.availableRooms > 0 ? 'badge bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'badge bg-red-50 text-red-700 ring-1 ring-red-200'}>
                  {room.availableRooms > 0 ? `${room.availableRooms} available` : 'Sold out'}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-navy-400">
              Excludes {settings.taxRatePercent}% tax & {settings.serviceChargePercent}% service charge
            </p>

            <form onSubmit={applyStay} className="mt-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="label flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5 text-gold-600" /> {t('common.checkIn')}</span>
                  <input
                    type="date"
                    min={today}
                    value={draft.checkIn}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        checkIn: event.target.value,
                        checkOut: prev.checkOut && prev.checkOut <= event.target.value ? addDays(event.target.value, 1) : prev.checkOut,
                      }))
                    }
                    className="input"
                  />
                </label>
                <label className="block">
                  <span className="label">{t('common.checkOut')}</span>
                  <input
                    type="date"
                    min={draft.checkIn ? addDays(draft.checkIn, 1) : addDays(today, 1)}
                    value={draft.checkOut}
                    onChange={(event) => setDraft((prev) => ({ ...prev, checkOut: event.target.value }))}
                    className="input"
                  />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="label">{t('common.adults')}</span>
                  <select value={draft.adults} onChange={(event) => setDraft((prev) => ({ ...prev, adults: event.target.value }))} className="input">
                    {[1, 2, 3, 4, 5, 6].map((count) => <option key={count} value={count}>{count}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="label">{t('common.children')}</span>
                  <select value={draft.children} onChange={(event) => setDraft((prev) => ({ ...prev, children: event.target.value }))} className="input">
                    {[0, 1, 2, 3, 4].map((count) => <option key={count} value={count}>{count}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="label">{t('common.rooms')}</span>
                  <select value={draft.rooms} onChange={(event) => setDraft((prev) => ({ ...prev, rooms: event.target.value }))} className="input">
                    {[1, 2, 3, 4, 5].map((count) => <option key={count} value={count}>{count}</option>)}
                  </select>
                </label>
              </div>
              <button type="submit" className="btn-outline w-full">{hasDates ? 'Update stay' : 'Check availability & price'}</button>
              {dateError && <p className="field-error">{dateError}</p>}
            </form>

            {hasDates && nights > 0 && (
              <div className="mt-5 border-t border-navy-50 pt-5">
                {room.price ? (
                  <dl className="space-y-2 text-sm">
                    <div className="flex justify-between text-navy-600">
                      <dt>{formatMoney(room.price.nightlyRate, settings.currency)} × {nightsLabel(room.price.nights, t)} × {room.price.rooms} {room.price.rooms === 1 ? t('common.room') : t('common.rooms')}</dt>
                      <dd className="font-medium text-navy-900">{formatMoney(room.price.subtotal, settings.currency)}</dd>
                    </div>
                    <div className="flex justify-between text-navy-500">
                      <dt>Tax ({settings.taxRatePercent}%)</dt>
                      <dd>{formatMoney(room.price.taxAmount, settings.currency)}</dd>
                    </div>
                    <div className="flex justify-between text-navy-500">
                      <dt>Service charge ({settings.serviceChargePercent}%)</dt>
                      <dd>{formatMoney(room.price.serviceCharge, settings.currency)}</dd>
                    </div>
                    {Number(room.price.discountAmount) > 0 && (
                      <div className="flex justify-between text-emerald-600">
                        <dt>Discount</dt>
                        <dd>−{formatMoney(room.price.discountAmount, settings.currency)}</dd>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-navy-100 pt-3 font-serif text-lg text-navy-900">
                      <dt>Total</dt>
                      <dd>{formatMoney(room.price.totalAmount, settings.currency)}</dd>
                    </div>
                  </dl>
                ) : (
                  <p className="text-sm text-navy-500">
                    {nightsLabel(nights, t)} · please select valid guests and dates to see the full price.
                  </p>
                )}

                {room.capacitySufficient === false && (
                  <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    This room accommodates up to {room.maxGuests} guests per room. Increase the number of rooms or reduce guests.
                  </p>
                )}
                {room.capacitySufficient !== false && (room.availableRooms ?? 0) < rooms && (
                  <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                    Only {room.availableRooms ?? 0} room(s) available for these dates. Try different dates or fewer rooms.
                  </p>
                )}
              </div>
            )}

            <button type="button" className="btn-primary mt-5 w-full" disabled={!canBook} onClick={bookNow}>
              {hasDates ? t('rooms.bookNow') : 'Choose dates to book'} <ArrowRight className="h-4 w-4" />
            </button>
            {!hasDates && <p className="mt-2 text-center text-xs text-navy-400">Select your stay dates to reserve.</p>}

            <div className="mt-5 space-y-2 rounded-2xl bg-ivory p-4 text-xs text-navy-500">
              <p className="flex items-start gap-2"><StatusBadge status="CONFIRMED" className="shrink-0" /> Pay at the hotel or securely online.</p>
              <p>Free cancellation up to {settings.freeCancellationHours} hours before check-in. Later cancellations incur a {settings.cancellationFeePercent}% fee.</p>
              <p>Check-in from {settings.checkInTime} · Check-out by {settings.checkOutTime}</p>
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}
