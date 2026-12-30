import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, BedDouble, CalendarDays, CreditCard, Landmark, ShieldCheck, Users } from 'lucide-react';
import { api, buildQuery, errorMessage } from '../../lib/api';
import { formatDateLong, formatMoney, hotelToday, nightsBetween, nightsLabel } from '../../lib/format';
import type { Booking, RoomTypeDetail } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { usePublicSettings } from '../../contexts/usePublicSettings';
import { ErrorState, PageLoader } from '../../components/ui';

const COUNTRY_SUGGESTIONS = ['Myanmar', 'Thailand', 'Singapore', 'Malaysia', 'China', 'Japan', 'South Korea', 'United Kingdom', 'United States', 'Australia', 'France', 'Germany', 'India'];

export function BookingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { settings } = usePublicSettings();
  const [params] = useSearchParams();

  const roomTypeId = params.get('roomTypeId') ?? '';
  const checkIn = params.get('checkIn') ?? '';
  const checkOut = params.get('checkOut') ?? '';
  const adults = Number(params.get('adults') ?? 2);
  const children = Number(params.get('children') ?? 0);
  const rooms = Number(params.get('rooms') ?? 1);
  const today = hotelToday();
  const validDates = Boolean(checkIn && checkOut) && checkOut > checkIn && checkIn >= today;

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    country: 'Myanmar',
    notes: '',
    specialRequests: '',
    paymentMethod: 'PAY_AT_HOTEL' as Booking['payments'][number]['method'],
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      firstName: prev.firstName || user.firstName,
      lastName: prev.lastName || user.lastName,
      email: prev.email || user.email,
      phone: prev.phone || user.phone || '',
    }));
  }, [user]);

  const detail = useQuery({
    queryKey: ['booking-room', roomTypeId, checkIn, checkOut, adults, children, rooms],
    enabled: Boolean(roomTypeId && validDates),
    queryFn: async () => {
      const res = await api.get<RoomTypeDetail>(
        `/rooms/${encodeURIComponent(roomTypeId)}${buildQuery({ checkIn, checkOut, adults, children, rooms })}`,
      );
      return res.data;
    },
  });

  const room = detail.data;
  const nights = validDates ? nightsBetween(checkIn, checkOut) : 0;
  const canBook = Boolean(room && room.price && room.capacitySufficient !== false && (room.availableRooms ?? 0) >= rooms);

  const createBooking = useMutation({
    mutationFn: async () => {
      const res = await api.post<Booking>('/bookings', {
        roomTypeId,
        checkIn,
        checkOut,
        adults,
        children,
        rooms,
        specialRequests: form.specialRequests.trim() || undefined,
        paymentMethod: form.paymentMethod,
        guest: {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          country: form.country.trim() || undefined,
          notes: form.notes.trim() || undefined,
        },
      });
      return res.data;
    },
    onSuccess: async (booking) => {
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
      const payment = booking.latestPayment ?? booking.payments?.find((item) => item.status === 'PENDING') ?? null;
      if (form.paymentMethod === 'ONLINE' && payment) {
        navigate(`/sandbox-payment/${payment.id}`, { replace: true });
      } else {
        navigate(`/booking/confirmation/${booking.id}`, { replace: true });
      }
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const incomplete = !roomTypeId || !validDates;

  const summary = useMemo(() => {
    if (!room?.price) return null;
    return room.price;
  }, [room]);

  if (incomplete) {
    return (
      <div className="section py-16">
        <div className="card mx-auto max-w-xl p-8 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gold-50 text-gold-600">
            <CalendarDays className="h-6 w-6" />
          </span>
          <h1 className="mt-4 font-serif text-2xl text-navy-900">Choose a room and stay dates first</h1>
          <p className="mt-2 text-sm text-navy-500">Pick your check-in and check-out dates on a room page, then continue to booking.</p>
          <Link to="/rooms" className="btn-primary mt-6">Browse rooms <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </div>
    );
  }

  if (detail.isLoading) return <PageLoader />;
  if (detail.isError || !room) {
    return (
      <div className="section py-16">
        <ErrorState message={errorMessage(detail.error, 'Unable to load this room for the selected dates.')} onRetry={() => void detail.refetch()} />
      </div>
    );
  }

  const roomName = room.name;

  return (
    <div className="bg-ivory">
      <div className="section py-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm text-navy-500 transition hover:text-gold-700"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
      </div>

      <section className="section grid gap-10 pb-16 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="eyebrow">{t('booking.eyebrow')}</p>
          <h1 className="mt-2 font-serif text-3xl text-navy-900 sm:text-4xl">{t('booking.title')}</h1>
          <p className="mt-2 text-sm text-navy-500">{t('booking.subtitle')}</p>

          {!canBook && (
            <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {room.capacitySufficient === false
                ? `This room fits up to ${room.maxGuests} guests per room. Please go back and add more rooms or reduce guests.`
                : `Only ${room.availableRooms ?? 0} room(s) remain for ${checkIn} → ${checkOut}. Please adjust your dates or room count.`}
              <Link to={`/rooms/${room.slug}?${buildQuery({ checkIn, checkOut, adults, children, rooms })}`} className="link ml-2 font-medium">
                Change selection
              </Link>
            </div>
          )}

          <form
            className="mt-6 space-y-6"
            onSubmit={(event) => {
              event.preventDefault();
              setError('');
              if (!canBook) return;
              createBooking.mutate();
            }}
          >
            <div className="card p-5 sm:p-6">
              <h2 className="font-serif text-xl text-navy-900">{t('booking.guestDetails')}</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label">{t('common.firstName')} *</span>
                  <input required value={form.firstName} onChange={update('firstName')} className="input" maxLength={60} autoComplete="given-name" />
                </label>
                <label className="block">
                  <span className="label">{t('common.lastName')} *</span>
                  <input required value={form.lastName} onChange={update('lastName')} className="input" maxLength={60} autoComplete="family-name" />
                </label>
                <label className="block">
                  <span className="label">{t('common.email')} *</span>
                  <input type="email" required value={form.email} onChange={update('email')} className="input" maxLength={255} autoComplete="email" />
                </label>
                <label className="block">
                  <span className="label">{t('common.phone')} *</span>
                  <input required minLength={5} value={form.phone} onChange={update('phone')} className="input" maxLength={30} autoComplete="tel" placeholder="+95 9 123 456 789" />
                </label>
                <label className="block sm:col-span-2">
                  <span className="label">{t('common.country')}</span>
                  <input list="country-suggestions" value={form.country} onChange={update('country')} className="input" maxLength={60} autoComplete="country-name" />
                  <datalist id="country-suggestions">
                    {COUNTRY_SUGGESTIONS.map((country) => <option key={country} value={country} />)}
                  </datalist>
                </label>
              </div>
            </div>

            <div className="card p-5 sm:p-6">
              <h2 className="font-serif text-xl text-navy-900">{t('booking.specialRequests')}</h2>
              <div className="mt-4 space-y-4">
                <label className="block">
                  <span className="label">Requests for the hotel</span>
                  <textarea value={form.specialRequests} onChange={update('specialRequests')} rows={3} maxLength={1000} className="input resize-y" placeholder="High floor, quiet room, early check-in..." />
                </label>
                <label className="block">
                  <span className="label">Internal notes (visible to staff only)</span>
                  <textarea value={form.notes} onChange={update('notes')} rows={2} maxLength={500} className="input resize-y" />
                </label>
              </div>
            </div>

            <div className="card p-5 sm:p-6">
              <h2 className="font-serif text-xl text-navy-900">{t('booking.paymentMethod')}</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className={`flex cursor-pointer gap-3 rounded-2xl border p-4 transition ${form.paymentMethod === 'PAY_AT_HOTEL' ? 'border-gold bg-gold-50/50 ring-1 ring-gold' : 'border-navy-100 hover:border-navy-200'}`}>
                  <input type="radio" name="paymentMethod" value="PAY_AT_HOTEL" checked={form.paymentMethod === 'PAY_AT_HOTEL'} onChange={update('paymentMethod')} className="mt-1 accent-gold-600" />
                  <span>
                    <span className="flex items-center gap-2 font-medium text-navy-900"><Landmark className="h-4 w-4 text-gold-600" /> {t('booking.payAtHotel')}</span>
                    <span className="mt-1 block text-xs leading-relaxed text-navy-500">{t('booking.payAtHotelDesc')}</span>
                  </span>
                </label>
                <label className={`flex cursor-pointer gap-3 rounded-2xl border p-4 transition ${form.paymentMethod === 'ONLINE' ? 'border-gold bg-gold-50/50 ring-1 ring-gold' : 'border-navy-100 hover:border-navy-200'}`}>
                  <input type="radio" name="paymentMethod" value="ONLINE" checked={form.paymentMethod === 'ONLINE'} onChange={update('paymentMethod')} className="mt-1 accent-gold-600" />
                  <span>
                    <span className="flex items-center gap-2 font-medium text-navy-900"><CreditCard className="h-4 w-4 text-gold-600" /> {t('booking.payOnline')}</span>
                    <span className="mt-1 block text-xs leading-relaxed text-navy-500">{t('booking.payOnlineDesc')}</span>
                  </span>
                </label>
              </div>
              <p className="mt-4 rounded-xl bg-ivory px-3.5 py-3 text-xs leading-relaxed text-navy-500">
                {form.paymentMethod === 'ONLINE'
                  ? 'Your room is held while you complete payment in the sandbox checkout. The booking is confirmed automatically once payment succeeds.'
                  : `No payment is taken now. Please settle the full amount at the front desk on arrival. Your reservation is confirmed immediately.`}
              </p>
            </div>

            {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

            <button type="submit" className="btn-primary w-full sm:w-auto" disabled={!canBook || createBooking.isPending}>
              {createBooking.isPending ? t('common.loading') : form.paymentMethod === 'ONLINE' ? `${t('booking.confirmBooking')} · ${formatMoney(summary?.totalAmount ?? room.basePrice, settings.currency)}` : `${t('booking.confirmBooking')} · ${t('booking.payAtHotel')}`}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="overflow-hidden rounded-3xl border border-navy-100 bg-white shadow-soft">
            <div className="relative h-40 bg-navy-900">
              {room.images[0]?.url ? (
                <img src={room.images[0].url} alt={roomName} className="h-full w-full object-cover opacity-90" />
              ) : (
                <div className="flex h-full items-center justify-center text-gold-200"><BedDouble className="h-10 w-10" /></div>
              )}
              <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-navy-800">{room.category ?? 'Room'}</span>
            </div>
            <div className="p-6">
              <h2 className="font-serif text-2xl text-navy-900">{roomName}</h2>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex items-start gap-3">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
                  <div>
                    <p className="font-medium text-navy-800">{formatDateLong(checkIn)} → {formatDateLong(checkOut)}</p>
                    <p className="text-xs text-navy-400">{nightsLabel(nights, t)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Users className="h-4 w-4 shrink-0 text-gold-600" />
                  <p className="text-navy-700">{adults} {t('common.adults')}{children > 0 ? `, ${children} ${t('common.children')}` : ''} · {rooms} {rooms === 1 ? t('common.room') : t('common.rooms')}</p>
                </div>
              </div>

              {summary ? (
                <dl className="mt-5 space-y-2 border-t border-navy-50 pt-5 text-sm">
                  <div className="flex justify-between text-navy-600">
                    <dt>{formatMoney(summary.nightlyRate, settings.currency)} × {nightsLabel(summary.nights, t)} × {summary.rooms}</dt>
                    <dd className="font-medium text-navy-900">{formatMoney(summary.subtotal, settings.currency)}</dd>
                  </div>
                  <div className="flex justify-between text-navy-500">
                    <dt>Tax ({settings.taxRatePercent}%)</dt>
                    <dd>{formatMoney(summary.taxAmount, settings.currency)}</dd>
                  </div>
                  <div className="flex justify-between text-navy-500">
                    <dt>Service charge ({settings.serviceChargePercent}%)</dt>
                    <dd>{formatMoney(summary.serviceCharge, settings.currency)}</dd>
                  </div>
                  {Number(summary.discountAmount) > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <dt>Discount</dt>
                      <dd>−{formatMoney(summary.discountAmount, settings.currency)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-navy-100 pt-3 font-serif text-xl text-navy-900">
                    <dt>Total</dt>
                    <dd>{formatMoney(summary.totalAmount, settings.currency)}</dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-5 border-t border-navy-50 pt-5 text-sm text-navy-500">Total is calculated after confirming availability.</p>
              )}

              <div className="mt-5 space-y-2 rounded-2xl bg-ivory p-4 text-xs text-navy-500">
                <p className="flex gap-2"><ShieldCheck className="h-4 w-4 shrink-0 text-gold-600" /> Free cancellation up to {settings.freeCancellationHours} hours before check-in. Later cancellations incur a {settings.cancellationFeePercent}% fee.</p>
                <p>Check-in {settings.checkInTime} · Check-out {settings.checkOutTime}</p>
              </div>
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}
