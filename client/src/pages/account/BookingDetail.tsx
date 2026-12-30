import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, CreditCard, MapPin, Star, Users, XCircle } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatDateLong, formatDateTime, formatMoney } from '../../lib/format';
import type { Booking, Payment } from '../../lib/types';
import { usePublicSettings } from '../../contexts/usePublicSettings';
import { useToast } from '../../contexts/ToastContext';
import { ErrorState, PageLoader, StatusBadge } from '../../components/ui';

const EVENT_LABELS: Record<string, string> = {
  CREATED: 'Payment created',
  RECORDED: 'Payment recorded',
  PAID: 'Payment received',
  FAILED: 'Payment failed',
  REFUNDED: 'Refund issued',
  PARTIALLY_REFUNDED: 'Partial refund issued',
  SESSION_CREATED: 'Checkout session created',
};

export function AccountBookingDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { settings } = usePublicSettings();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');

  const query = useQuery({
    queryKey: ['bookings', 'detail', id],
    queryFn: async () => (await api.get<Booking>(`/bookings/${id}`)).data,
    enabled: Boolean(id),
  });

  const booking = query.data;

  const cancelMutation = useMutation({
    mutationFn: async () => (await api.post<Booking>(`/bookings/${booking!.id}/cancel`, { reason: reason.trim() || undefined })).data,
    onSuccess: async (updated) => {
      setCancelOpen(false);
      setReason('');
      toast.success(
        Number(updated.refundAmount) > 0
          ? `Booking cancelled. A refund of ${formatMoney(updated.refundAmount, updated.currency)} will be returned to your original payment method.`
          : 'Booking cancelled.',
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bookings'] }),
      ]);
    },
    onError: (err) => setActionError(errorMessage(err)),
  });

  const payNow = async () => {
    if (!booking) return;
    setActionError('');
    try {
      const pending = booking.latestPayment?.status === 'PENDING' && booking.latestPayment.checkoutUrl ? booking.latestPayment : null;
      if (pending) {
        navigate(`/sandbox-payment/${pending.id}`);
        return;
      }
      const res = await api.post<{ payment: Payment; checkoutUrl: string | null }>(`/payments/bookings/${booking.id}/pay`);
      navigate(`/sandbox-payment/${res.data.payment.id}`);
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  if (query.isLoading) return <PageLoader />;
  if (query.isError || !booking) {
    return (
      <div className="section py-16">
        <ErrorState message={errorMessage(query.error, 'Booking not found.')} onRetry={() => void query.refetch()} />
        <div className="mt-4 text-center"><Link to="/my-bookings" className="link">← {t('account.myBookings')}</Link></div>
      </div>
    );
  }

  const cancellable = ['PENDING', 'CONFIRMED'].includes(booking.status);
  const payable = booking.status === 'PENDING';
  const canReview = booking.status === 'CHECKED_OUT' && !booking.review;
  const events = booking.payments.flatMap((payment) =>
    payment.events.map((event) => ({ ...event, payment })),
  ).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div className="bg-ivory">
      <div className="section py-6">
        <Link to="/my-bookings" className="inline-flex items-center gap-1.5 text-sm text-navy-500 transition hover:text-gold-700">
          <ArrowLeft className="h-4 w-4" /> {t('account.myBookings')}
        </Link>
      </div>

      <section className="section pb-14">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Booking details</p>
            <h1 className="mt-1 font-serif text-3xl text-navy-900 sm:text-4xl">{booking.reference}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusBadge status={booking.status} />
              <StatusBadge status={booking.paymentStatus} />
              <span className="text-xs text-navy-400">Booked {formatDateTime(booking.createdAt)}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {payable && (
              <button type="button" className="btn-gold" onClick={payNow}>
                <CreditCard className="h-4 w-4" /> {t('booking.payNow')}
              </button>
            )}
            {canReview && (
              <Link to={`/reviews?booking=${booking.id}`} className="btn-gold">
                <Star className="h-4 w-4" /> Write a review
              </Link>
            )}
            {cancellable && !cancelOpen && (
              <button type="button" className="btn-outline border-red-200 text-red-600 hover:bg-red-50" onClick={() => { setCancelOpen(true); setActionError(''); }}>
                <XCircle className="h-4 w-4" /> Cancel booking
              </button>
            )}
          </div>
        </div>

        {actionError && !cancelOpen && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</p>}

        {cancelOpen && (
          <div className="mt-5 rounded-2xl border border-red-200 bg-red-50/60 p-5">
            <h3 className="font-medium text-red-800">Cancel this reservation?</h3>
            <p className="mt-1 text-sm text-red-700/80">
              Free cancellation applies until {settings.freeCancellationHours} hours before check-in. After that, a {settings.cancellationFeePercent}% fee is retained from any payment made.
            </p>
            <label className="mt-4 block">
              <span className="label">{t('booking.cancelReason')} (optional)</span>
              <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} maxLength={500} className="input resize-y" placeholder="Tell us why you are cancelling..." />
            </label>
            {actionError && <p className="mt-3 text-sm text-red-700">{actionError}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="btn-danger" onClick={() => cancelMutation.mutate()} disabled={cancelMutation.isPending}>
                {cancelMutation.isPending ? t('common.loading') : 'Confirm cancellation'}
              </button>
              <button type="button" className="btn-outline bg-white" onClick={() => { setCancelOpen(false); setActionError(''); }}>Keep booking</button>
            </div>
          </div>
        )}

        {booking.status === 'CANCELLED' && (
          <div className="mt-5 rounded-2xl border border-red-100 bg-white p-4 text-sm text-navy-600">
            <p className="font-medium text-red-700">Cancelled {formatDateTime(booking.cancelledAt)}</p>
            {booking.cancellationReason && <p className="mt-1 text-navy-500">Reason: {booking.cancellationReason}</p>}
            {Number(booking.refundAmount) > 0 && <p className="mt-1 text-emerald-700">Refund amount: {formatMoney(booking.refundAmount, booking.currency)}</p>}
          </div>
        )}

        {booking.status === 'PENDING' && (
          <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Your room is held but not yet confirmed. Complete the online payment before the hold expires.
          </div>
        )}

        <div className="mt-8 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-6">
            <div className="card p-6">
              <h2 className="font-serif text-2xl text-navy-900">Stay details</h2>
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <div className="flex items-start gap-3">
                  <CalendarDays className="mt-1 h-5 w-5 shrink-0 text-gold-600" />
                  <div className="text-sm">
                    <p className="font-medium text-navy-900">{formatDateLong(booking.checkInDate)}</p>
                    <p className="text-xs text-navy-400">Check-in from {settings.checkInTime}</p>
                    <div className="my-2 ml-0.5 h-4 border-l border-dashed border-navy-200" />
                    <p className="font-medium text-navy-900">{formatDateLong(booking.checkOutDate)}</p>
                    <p className="text-xs text-navy-400">Check-out by {settings.checkOutTime} · {booking.nights} night{booking.nights === 1 ? '' : 's'}</p>
                  </div>
                </div>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center gap-2.5 text-navy-700"><Users className="h-4 w-4 text-gold-600" /> {booking.adults} adult{booking.adults === 1 ? '' : 's'}{booking.children > 0 ? `, ${booking.children} child${booking.children === 1 ? '' : 'ren'}` : ''}</div>
                  <p className="font-medium text-navy-900">{booking.roomTypeName} · {booking.roomsCount} room{booking.roomsCount === 1 ? '' : 's'}</p>
                  {booking.rooms.length > 0 && (
                    <p className="text-xs text-navy-500">Assigned room{booking.rooms.length === 1 ? '' : 's'}: {booking.rooms.map((line) => `${line.roomNumber} (floor ${line.floor})`).join(', ')}</p>
                  )}
                  <p className="flex items-start gap-2.5 text-xs text-navy-500"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-600" /> {settings.name}, {settings.address}, {settings.city}</p>
                </div>
              </div>
              {booking.specialRequests && (
                <div className="mt-4 rounded-xl bg-ivory p-4 text-sm text-navy-600">
                  <span className="font-medium text-navy-800">Special requests:</span> {booking.specialRequests}
                </div>
              )}
            </div>

            <div className="card p-6">
              <h2 className="font-serif text-2xl text-navy-900">Guest details</h2>
              <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-navy-400">Lead guest</dt><dd className="mt-0.5 font-medium text-navy-900">{booking.guest.firstName} {booking.guest.lastName}</dd></div>
                <div><dt className="text-xs text-navy-400">Email</dt><dd className="mt-0.5 text-navy-800">{booking.guest.email}</dd></div>
                <div><dt className="text-xs text-navy-400">Phone</dt><dd className="mt-0.5 text-navy-800">{booking.guest.phone}</dd></div>
                <div><dt className="text-xs text-navy-400">Country</dt><dd className="mt-0.5 text-navy-800">{booking.guest.country ?? '—'}</dd></div>
                {booking.guest.notes && <div className="sm:col-span-2"><dt className="text-xs text-navy-400">Notes for hotel</dt><dd className="mt-0.5 text-navy-800">{booking.guest.notes}</dd></div>}
              </dl>
            </div>

            <div className="card p-6">
              <h2 className="font-serif text-2xl text-navy-900">Payment activity</h2>
              {booking.payments.length === 0 ? (
                <p className="mt-3 text-sm text-navy-500">No payments recorded yet.</p>
              ) : (
                <div className="mt-4 space-y-4">
                  {booking.payments.map((payment) => (
                    <div key={payment.id} className="rounded-2xl border border-navy-100 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-navy-900">{formatMoney(payment.amount, payment.currency)}</span>
                          <span className="text-xs text-navy-400">· {payment.method === 'ONLINE' ? 'Online' : 'Pay at hotel'} ({payment.provider})</span>
                        </div>
                        <StatusBadge status={payment.status} />
                      </div>
                      {Number(payment.refundedAmount) > 0 && (
                        <p className="mt-1 text-xs text-violet-700">Refunded: {formatMoney(payment.refundedAmount, payment.currency)}</p>
                      )}
                      {payment.failureReason && <p className="mt-1 text-xs text-red-600">{payment.failureReason}</p>}
                    </div>
                  ))}
                  {events.length > 0 && (
                    <ol className="relative ml-2 space-y-3 border-l border-navy-100 pl-5">
                      {events.map((event) => (
                        <li key={event.id} className="relative text-sm">
                          <span className="absolute -left-[27px] top-1.5 h-2 w-2 rounded-full bg-gold" />
                          <p className="font-medium text-navy-800">
                            {EVENT_LABELS[event.type] ?? event.type}
                            {event.amount ? ` · ${formatMoney(event.amount, event.payment.currency)}` : ''}
                          </p>
                          <p className="text-xs text-navy-400">
                            {formatDateTime(event.createdAt)}{event.note ? ` · ${event.note}` : ''}{event.actorName ? ` · by ${event.actorName}` : ''}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </div>
          </div>

          <aside className="lg:sticky lg:top-28 lg:self-start">
            <div className="card p-6">
              <h2 className="font-serif text-2xl text-navy-900">Price summary</h2>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between text-navy-600"><dt>Subtotal</dt><dd>{formatMoney(booking.subtotal, booking.currency)}</dd></div>
                <div className="flex justify-between text-navy-500"><dt>Tax ({settings.taxRatePercent}%)</dt><dd>{formatMoney(booking.taxAmount, booking.currency)}</dd></div>
                <div className="flex justify-between text-navy-500"><dt>Service charge ({settings.serviceChargePercent}%)</dt><dd>{formatMoney(booking.serviceCharge, booking.currency)}</dd></div>
                {Number(booking.discountAmount) > 0 && (
                  <div className="flex justify-between text-emerald-600"><dt>Discount</dt><dd>−{formatMoney(booking.discountAmount, booking.currency)}</dd></div>
                )}
                <div className="flex justify-between border-t border-navy-100 pt-3 font-serif text-xl text-navy-900"><dt>Total</dt><dd>{formatMoney(booking.totalAmount, booking.currency)}</dd></div>
                <div className="flex justify-between text-navy-600"><dt>Amount paid</dt><dd>{formatMoney(booking.paymentSummary.netPaid, booking.currency)}</dd></div>
                {Number(booking.paymentSummary.amountRefunded) > 0 && (
                  <div className="flex justify-between text-violet-700"><dt>Refunded</dt><dd>{formatMoney(booking.paymentSummary.amountRefunded, booking.currency)}</dd></div>
                )}
                {Number(booking.paymentSummary.balanceDue) > 0 && booking.status !== 'CANCELLED' && (
                  <div className="flex justify-between font-medium text-amber-700"><dt>Balance due</dt><dd>{formatMoney(booking.paymentSummary.balanceDue, booking.currency)}</dd></div>
                )}
              </dl>
              {payable && (
                <button type="button" className="btn-gold mt-5 w-full" onClick={payNow}>
                  <CreditCard className="h-4 w-4" /> {t('booking.payNow')}
                </button>
              )}
              <div className="mt-5 space-y-1.5 rounded-xl bg-ivory p-4 text-xs leading-relaxed text-navy-500">
                <p className="font-medium text-navy-700">Cancellation policy</p>
                <p>Free cancellation up to {settings.freeCancellationHours} hours before check-in. Later cancellations retain {settings.cancellationFeePercent}% of the booking total.</p>
                <p>{settings.cancellationPolicyEn}</p>
              </div>
              {booking.review && (
                <div className="mt-4 rounded-xl border border-gold-100 bg-gold-50/60 p-4">
                  <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-gold-700"><Star className="h-3.5 w-3.5 fill-current" /> Your review</p>
                  <p className="mt-1.5 text-sm font-medium text-navy-900">{booking.review.title ?? 'Rated ' + booking.review.rating + '/5'}</p>
                  <p className="mt-1 text-xs leading-relaxed text-navy-600">{booking.review.comment}</p>
                </div>
              )}
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
