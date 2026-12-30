import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, Lock, ShieldCheck, XCircle } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import type { Booking, Payment } from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { ErrorState, PageLoader, StatusBadge } from '../../components/ui';

export function SandboxPaymentPage() {
  const { paymentId = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<'success' | 'failure' | 'retry' | null>(null);
  const [error, setError] = useState('');

  const paymentQuery = useQuery({
    queryKey: ['payment', paymentId],
    queryFn: async () => (await api.get<Payment>(`/payments/${paymentId}`)).data,
    enabled: Boolean(paymentId),
  });

  const payment = paymentQuery.data;

  const bookingQuery = useQuery({
    queryKey: ['bookings', 'detail', payment?.bookingId],
    enabled: Boolean(payment?.bookingId),
    queryFn: async () => (await api.get<Booking>(`/bookings/${payment!.bookingId}`)).data,
  });

  const booking = bookingQuery.data;

  const complete = async (outcome: 'success' | 'failure') => {
    if (!payment) return;
    setError('');
    setBusy(outcome);
    try {
      const res = await api.post<Payment>(`/payments/sandbox/${payment.id}/complete`, { outcome });
      await queryClient.invalidateQueries({ queryKey: ['payment', payment.id] });
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
      if (outcome === 'success' && res.data.status === 'PAID') {
        toast.success('Payment successful. Your booking is confirmed!');
        navigate(`/booking/confirmation/${payment.bookingId}?paid=1`, { replace: true });
      } else {
        toast.error('The sandbox payment was declined. You can try again.');
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const retryPayment = async () => {
    if (!payment) return;
    setError('');
    setBusy('retry');
    try {
      const res = await api.post<{ payment: Payment; checkoutUrl: string | null }>(`/payments/bookings/${payment.bookingId}/pay`);
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
      if (res.data.payment.id === payment.id) {
        await paymentQuery.refetch();
      } else {
        toast.success('A new payment session was created.');
        navigate(`/sandbox-payment/${res.data.payment.id}`, { replace: true });
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (paymentQuery.isLoading) return <PageLoader />;
  if (paymentQuery.isError || !payment) {
    return (
      <div className="section py-16">
        <ErrorState message={errorMessage(paymentQuery.error, 'Payment session not found.')} onRetry={() => void paymentQuery.refetch()} />
        <div className="mt-4 text-center"><Link to="/my-bookings" className="link">Back to my bookings</Link></div>
      </div>
    );
  }

  const isPending = payment.status === 'PENDING';
  const isFailed = payment.status === 'FAILED';

  return (
    <div className="bg-ivory">
      <section className="section max-w-2xl py-12">
        <div className="rounded-3xl border border-navy-100 bg-white p-6 shadow-soft sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">Sandbox checkout</p>
              <h1 className="mt-1 font-serif text-3xl text-navy-900">Complete your payment</h1>
            </div>
            <StatusBadge status={payment.status} />
          </div>

          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
            <strong>Test environment.</strong> No real money moves here. Use the buttons below to simulate a successful or declined card payment.
            Both outcomes run through the same signed webhook pipeline as live payments.
          </div>

          <dl className="mt-6 grid gap-4 rounded-2xl bg-navy-900 p-5 text-white sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-white/50">Amount due</dt>
              <dd className="mt-1 font-serif text-3xl text-gold-200">{formatMoney(payment.amount, payment.currency)}</dd>
            </div>
            <div className="sm:text-right">
              <dt className="text-xs uppercase tracking-wide text-white/50">Booking</dt>
              <dd className="mt-1 font-medium">{booking?.reference ?? '…'}</dd>
              <dd className="text-xs text-white/60">{booking ? `${booking.roomTypeName} · ${booking.nights} night${booking.nights === 1 ? '' : 's'}` : ''}</dd>
            </div>
          </dl>

          {booking && (
            <div className="mt-4 grid gap-2 text-sm text-navy-600 sm:grid-cols-2">
              <p><span className="text-navy-400">Guest:</span> {booking.guest.firstName} {booking.guest.lastName}</p>
              <p><span className="text-navy-400">Stay:</span> {booking.checkInDate} → {booking.checkOutDate}</p>
            </div>
          )}

          {!isPending && (
            <div className="mt-6 rounded-2xl border border-navy-100 p-5 text-center">
              {payment.status === 'PAID' ? (
                <>
                  <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                  <p className="mt-2 font-serif text-2xl text-navy-900">Payment received</p>
                  <p className="mt-1 text-sm text-navy-500">This payment has already been completed.</p>
                  <Link to={`/booking/confirmation/${payment.bookingId}`} className="btn-primary mt-5">View booking confirmation</Link>
                </>
              ) : isFailed ? (
                <>
                  <XCircle className="mx-auto h-10 w-10 text-red-500" />
                  <p className="mt-2 font-serif text-2xl text-navy-900">Payment declined</p>
                  <p className="mt-1 text-sm text-navy-500">{payment.failureReason ?? 'The payment attempt was not successful.'} Your reservation is still pending — you can try again.</p>
                  <div className="mt-5 flex flex-wrap justify-center gap-3">
                    <button type="button" className="btn-primary" onClick={retryPayment} disabled={busy !== null}>
                      <CreditCard className="h-4 w-4" /> {busy === 'retry' ? 'Preparing…' : 'Try payment again'}
                    </button>
                    <Link to={`/my-bookings/${payment.bookingId}`} className="btn-outline">View booking</Link>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-serif text-2xl text-navy-900">This payment is {payment.status.toLowerCase().replace('_', ' ')}</p>
                  <p className="mt-1 text-sm text-navy-500">No further action is needed here.</p>
                  <Link to={`/booking/confirmation/${payment.bookingId}`} className="btn-primary mt-5">View booking</Link>
                </>
              )}
            </div>
          )}

          {error && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

          {isPending && (
            <>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <button type="button" className="btn-primary" onClick={() => complete('success')} disabled={busy !== null}>
                  <ShieldCheck className="h-4 w-4" /> {busy === 'success' ? 'Processing…' : `Pay ${formatMoney(payment.amount, payment.currency)}`}
                </button>
                <button type="button" className="btn-outline" onClick={() => complete('failure')} disabled={busy !== null}>
                  <XCircle className="h-4 w-4" /> {busy === 'failure' ? 'Processing…' : 'Simulate decline'}
                </button>
              </div>
              <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-navy-400">
                <Lock className="h-3.5 w-3.5" /> Secured by sandbox provider · Ref {payment.providerRef ?? '—'}
              </p>
            </>
          )}
        </div>
        <p className="mt-4 text-center text-sm text-navy-500">
          <Link to="/my-bookings" className="link">← Back to my bookings</Link>
        </p>
      </section>
    </div>
  );
}
