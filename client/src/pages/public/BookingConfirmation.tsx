import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarDays, CheckCircle2, Clock, CreditCard, MapPin, Users } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatDateLong, formatMoney } from '../../lib/format';
import type { Booking, Payment } from '../../lib/types';
import { usePublicSettings } from '../../contexts/usePublicSettings';
import { useToast } from '../../contexts/ToastContext';
import { ErrorState, PageLoader, StatusBadge } from '../../components/ui';

export function BookingConfirmationPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { settings } = usePublicSettings();

  const query = useQuery({
    queryKey: ['bookings', 'detail', id],
    queryFn: async () => (await api.get<Booking>(`/bookings/${id}`)).data,
    enabled: Boolean(id),
  });

  const booking = query.data;

  const payNow = async () => {
    if (!booking) return;
    try {
      const pending = booking.latestPayment?.status === 'PENDING' && booking.latestPayment.checkoutUrl ? booking.latestPayment : null;
      if (pending) {
        navigate(`/sandbox-payment/${pending.id}`);
        return;
      }
      const res = await api.post<{ payment: Payment; checkoutUrl: string | null }>(`/payments/bookings/${booking.id}/pay`);
      navigate(`/sandbox-payment/${res.data.payment.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (query.isLoading) return <PageLoader />;
  if (query.isError || !booking) {
    return (
      <div className="section py-16">
        <ErrorState message={errorMessage(query.error, 'Booking not found.')} onRetry={() => void query.refetch()} />
      </div>
    );
  }

  const needsPayment = booking.status === 'PENDING';
  const payment = booking.latestPayment;

  return (
    <div className="bg-ivory">
      <section className="section max-w-3xl py-12">
        <div className="overflow-hidden rounded-3xl border border-navy-100 bg-white shadow-soft">
          <div className={`px-6 py-8 text-center sm:px-10 ${needsPayment ? 'bg-amber-50' : 'bg-emerald-50'}`}>
            <span className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${needsPayment ? 'bg-amber-100 text-amber-600' : 'bg-emerald-100 text-emerald-600'}`}>
              {needsPayment ? <Clock className="h-7 w-7" /> : <CheckCircle2 className="h-7 w-7" />}
            </span>
            <h1 className="mt-4 font-serif text-3xl text-navy-900 sm:text-4xl">
              {needsPayment ? 'Almost there — complete your payment' : 'Your stay is confirmed'}
            </h1>
            <p className="mx-auto mt-2 max-w-lg text-sm text-navy-600">
              {needsPayment
                ? 'Your room is held. Complete the secure online payment to confirm your reservation.'
                : `Thank you, ${booking.guest.firstName}. A confirmation email has been sent to ${booking.guest.email}.`}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <span className="rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold tracking-wide text-navy-900 ring-1 ring-navy-100">
                {booking.reference}
              </span>
              <StatusBadge status={booking.status} />
              <StatusBadge status={booking.paymentStatus} />
            </div>
          </div>

          <div className="grid gap-8 p-6 sm:p-8 md:grid-cols-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-navy-400">Your stay</h2>
              <div className="mt-3 space-y-3 text-sm">
                <p className="font-serif text-xl text-navy-900">{booking.roomTypeName}</p>
                <p className="flex items-start gap-2.5 text-navy-700">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
                  <span>
                    {formatDateLong(booking.checkInDate)} → {formatDateLong(booking.checkOutDate)}
                    <span className="block text-xs text-navy-400">{booking.nights} night{booking.nights === 1 ? '' : 's'} · Check-in {settings.checkInTime} · Check-out {settings.checkOutTime}</span>
                  </span>
                </p>
                <p className="flex items-center gap-2.5 text-navy-700">
                  <Users className="h-4 w-4 shrink-0 text-gold-600" />
                  {booking.adults} adult{booking.adults === 1 ? '' : 's'}{booking.children > 0 ? `, ${booking.children} child${booking.children === 1 ? '' : 'ren'}` : ''} · {booking.roomsCount} room{booking.roomsCount === 1 ? '' : 's'}
                </p>
                <p className="flex items-start gap-2.5 text-navy-700">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
                  {settings.name}, {settings.address}, {settings.city}
                </p>
              </div>
              {booking.specialRequests && (
                <p className="mt-4 rounded-xl bg-ivory px-3.5 py-3 text-xs leading-relaxed text-navy-500">
                  <span className="font-medium text-navy-700">Special requests:</span> {booking.specialRequests}
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-ivory p-5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-navy-400">Payment summary</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between text-navy-500">
                  <dt>Subtotal</dt><dd>{formatMoney(booking.subtotal, booking.currency)}</dd>
                </div>
                <div className="flex justify-between text-navy-500">
                  <dt>Tax & service</dt><dd>{formatMoney(Number(booking.taxAmount) + Number(booking.serviceCharge), booking.currency)}</dd>
                </div>
                {Number(booking.discountAmount) > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <dt>Discount</dt><dd>−{formatMoney(booking.discountAmount, booking.currency)}</dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-navy-200/60 pt-2 font-serif text-lg text-navy-900">
                  <dt>Total</dt><dd>{formatMoney(booking.totalAmount, booking.currency)}</dd>
                </div>
                <div className="flex justify-between text-navy-500">
                  <dt>Paid</dt><dd>{formatMoney(booking.paymentSummary.netPaid, booking.currency)}</dd>
                </div>
                {Number(booking.paymentSummary.balanceDue) > 0 && (
                  <div className="flex justify-between font-medium text-amber-700">
                    <dt>Balance due</dt><dd>{formatMoney(booking.paymentSummary.balanceDue, booking.currency)}</dd>
                  </div>
                )}
              </dl>
              {payment && (
                <p className="mt-3 text-xs text-navy-400">
                  {payment.method === 'ONLINE' ? 'Online payment (sandbox)' : 'Pay at hotel'} · {payment.status.toLowerCase().replace('_', ' ')}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 border-t border-navy-50 px-6 py-6 sm:px-8">
            {needsPayment && (
              <button type="button" className="btn-gold" onClick={payNow}>
                <CreditCard className="h-4 w-4" /> {t('booking.payNow')}
              </button>
            )}
            <Link to={`/my-bookings/${booking.id}`} className="btn-primary">
              {t('account.myBookings')} <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/rooms" className="btn-outline">{t('nav.rooms')}</Link>
          </div>
        </div>

        <p className="mt-5 text-center text-xs leading-relaxed text-navy-400">
          Need to change something? Free cancellation up to {settings.freeCancellationHours} hours before check-in. Contact us at {settings.email} or {settings.phone}.
        </p>
      </section>
    </div>
  );
}
