import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  LogIn,
  LogOut,
  MapPin,
  UserX,
  Users,
  XCircle,
} from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatDate, formatDateLong, formatDateTime, formatMoney, initials } from '../../lib/format';
import type { Booking } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { usePublicSettings } from '../../contexts/usePublicSettings';
import { useToast } from '../../contexts/ToastContext';
import { ErrorState, PageLoader, StatusBadge } from '../../components/ui';
import { PaymentActions } from './PaymentActions';

const EVENT_LABELS: Record<string, string> = {
  PAYMENT_CREATED: 'Payment created',
  SESSION_CREATED: 'Checkout session created',
  PAYMENT_RECORDED: 'Payment recorded',
  PAYMENT_SUCCEEDED: 'Payment succeeded',
  PAYMENT_FAILED: 'Payment failed',
  PAYMENT_REFUNDED: 'Payment refunded',
  PAYMENT_RECORDED_BY_STAFF: 'Recorded by staff',
  CREATED: 'Payment created',
  RECORDED: 'Payment recorded',
  PAID: 'Payment received',
  FAILED: 'Payment failed',
  REFUNDED: 'Refund issued',
  PARTIALLY_REFUNDED: 'Partial refund issued',
};

const STATUS_FLOW: Array<{ key: string; label: string }> = [
  { key: 'PENDING', label: 'Pending' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'CHECKED_IN', label: 'Checked in' },
  { key: 'CHECKED_OUT', label: 'Checked out' },
];

export function AdminBookingDetailPage() {
  const { id = '' } = useParams();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { settings } = usePublicSettings();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'booking', id],
    queryFn: async () => (await api.get<Booking>(`/admin/bookings/${id}`)).data,
    enabled: Boolean(id),
  });

  const booking = query.data;

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'booking', id] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'bookings'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] }),
    ]);
  };

  const runAction = async (label: string, fn: () => Promise<{ data: Booking }>, successMessage: string) => {
    setActionError('');
    setBusy(label);
    try {
      await fn();
      toast.success(successMessage);
      await refresh();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const action = (path: string, body?: unknown) =>
    api.post<Booking>(`/admin/bookings/${booking!.id}/${path}`, body);

  if (query.isLoading) return <PageLoader />;
  if (query.isError || !booking) {
    return (
      <div className="section py-12">
        <ErrorState message={errorMessage(query.error, 'Booking not found.')} onRetry={() => void query.refetch()} />
        <div className="mt-4 text-center"><Link to="/admin/bookings" className="link">← Back to bookings</Link></div>
      </div>
    );
  }

  const canUpdate = hasPermission('bookings.update');
  const canCancel = hasPermission('bookings.cancel');
  const canViewPayments = hasPermission('payments.view');

  type BookingAction = { key: string; label: string; icon: typeof CheckCircle2; show: boolean; onClick: () => void; tone?: 'danger' | 'primary' | 'gold' };
  const allActions: BookingAction[] = [
    {
      key: 'confirm',
      label: 'Confirm booking',
      icon: CheckCircle2,
      show: canUpdate && booking.status === 'PENDING',
      tone: 'gold',
      onClick: () => runAction('confirm', () => action('confirm'), 'Booking confirmed.'),
    },
    {
      key: 'check-in',
      label: 'Check in guest',
      icon: LogIn,
      show: canUpdate && booking.status === 'CONFIRMED',
      tone: 'primary',
      onClick: () => runAction('check-in', () => action('check-in'), 'Guest checked in.'),
    },
    {
      key: 'check-out',
      label: 'Check out guest',
      icon: LogOut,
      show: canUpdate && booking.status === 'CHECKED_IN',
      tone: 'primary',
      onClick: () => runAction('check-out', () => action('check-out'), 'Guest checked out.'),
    },
    {
      key: 'no-show',
      label: 'Mark no-show',
      icon: UserX,
      show: canUpdate && booking.status === 'CONFIRMED',
      onClick: () => runAction('no-show', () => action('no-show'), 'Booking marked as no-show.'),
    },
    {
      key: 'cancel',
      label: 'Cancel booking',
      icon: XCircle,
      show: canCancel && ['PENDING', 'CONFIRMED'].includes(booking.status),
      tone: 'danger',
      onClick: () => { setCancelOpen((prev) => !prev); setActionError(''); },
    },
  ];
  const actions = allActions.filter((item) => item.show);

  const events = booking.payments
    .flatMap((payment) => payment.events.map((event) => ({ ...event, payment })))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const currentStep = STATUS_FLOW.findIndex((step) => step.key === booking.status);

  return (
    <div>
      <Link to="/admin/bookings" className="inline-flex items-center gap-1.5 text-sm text-navy-500 transition hover:text-gold-700">
        <ArrowLeft className="h-4 w-4" /> All bookings
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Reservation</p>
          <h1 className="mt-1 font-serif text-3xl text-navy-900">{booking.reference}</h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <StatusBadge status={booking.status} />
            <StatusBadge status={booking.paymentStatus} />
            <span className="text-xs text-navy-400">Created {formatDateTime(booking.createdAt)} · source {booking.source}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {actions.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                disabled={busy !== null}
                onClick={item.onClick}
                className={
                  item.tone === 'danger'
                    ? 'btn-outline border-red-200 text-red-600 hover:bg-red-50'
                    : item.tone === 'gold'
                      ? 'btn-gold'
                      : 'btn-primary'
                }
              >
                <Icon className="h-4 w-4" /> {busy === item.key ? 'Working…' : item.label}
              </button>
            );
          })}
        </div>
      </div>

      {booking.status === 'CANCELLED' && (
        <div className="mt-5 rounded-2xl border border-red-100 bg-red-50/60 p-4 text-sm">
          <p className="font-medium text-red-800">Cancelled {formatDateTime(booking.cancelledAt)}</p>
          {booking.cancellationReason && <p className="mt-1 text-red-700">Reason: {booking.cancellationReason}</p>}
          {Number(booking.refundAmount) > 0 && <p className="mt-1 text-emerald-700">Refunded amount: {formatMoney(booking.refundAmount, booking.currency)}</p>}
        </div>
      )}
      {booking.status === 'NO_SHOW' && (
        <div className="mt-5 rounded-2xl border border-orange-100 bg-orange-50/60 p-4 text-sm text-orange-800">This reservation was marked as a no-show.</div>
      )}

      {cancelOpen && (
        <div className="mt-5 rounded-2xl border border-red-200 bg-white p-5 shadow-card">
          <h3 className="font-medium text-red-800">Cancel reservation {booking.reference}</h3>
          <p className="mt-1 text-xs text-navy-500">
            Cancelling releases the rooms immediately. Refunds are calculated per policy ({settings.freeCancellationHours}h free window, then {settings.cancellationFeePercent}% fee) and, for paid online bookings, a refund is initiated automatically.
          </p>
          <label className="mt-3 block">
            <span className="label">Reason</span>
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={2} maxLength={500} className="input resize-y" placeholder="Optional note for the audit trail..." />
          </label>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              className="btn-danger"
              disabled={busy !== null}
              onClick={async () => {
                await runAction('cancel-confirm', () => action('cancel', { reason: reason.trim() || undefined }), 'Booking cancelled.');
                setCancelOpen(false);
                setReason('');
              }}
            >
              <XCircle className="h-4 w-4" /> Confirm cancellation
            </button>
            <button type="button" className="btn-outline" onClick={() => setCancelOpen(false)}>Keep booking</button>
          </div>
        </div>
      )}

      {actionError && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</p>}

      <div className="card mt-6 p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {STATUS_FLOW.map((step, index) => {
            const reached = currentStep >= index && currentStep !== -1;
            const active = booking.status === step.key;
            return (
              <div key={step.key} className="flex items-center gap-2">
                <span className={`rounded-full px-3 py-1.5 font-medium ${active ? 'bg-navy-900 text-white' : reached ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-navy-50 text-navy-400'}`}>
                  {step.label}
                </span>
                {index < STATUS_FLOW.length - 1 && <span className="h-px w-6 bg-navy-200" />}
              </div>
            );
          })}
          {currentStep === -1 && <span className="rounded-full bg-red-50 px-3 py-1.5 font-medium text-red-700 ring-1 ring-red-200">{booking.status.replace('_', ' ')}</span>}
        </div>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-6">
          <div className="card p-6">
            <h2 className="flex items-center gap-2 font-serif text-2xl text-navy-900"><CalendarDays className="h-5 w-5 text-gold-600" /> Stay & room</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div className="text-sm">
                <p className="font-medium text-navy-900">{formatDateLong(booking.checkInDate)}</p>
                <p className="text-xs text-navy-400">Check-in from {settings.checkInTime}{booking.checkedInAt ? ` · actually ${formatDateTime(booking.checkedInAt)}` : ''}</p>
                <div className="my-2 h-4 border-l border-dashed border-navy-200" />
                <p className="font-medium text-navy-900">{formatDateLong(booking.checkOutDate)}</p>
                <p className="text-xs text-navy-400">Check-out by {settings.checkOutTime}{booking.checkedOutAt ? ` · actually ${formatDateTime(booking.checkedOutAt)}` : ''}</p>
              </div>
              <dl className="space-y-2.5 text-sm">
                <div><dt className="text-xs text-navy-400">Room category</dt><dd className="font-medium text-navy-900">{booking.roomTypeName}</dd></div>
                <div className="flex gap-2"><dt className="text-xs text-navy-400">Nights</dt><dd className="text-xs font-medium text-navy-700">{booking.nights}</dd><dt className="ml-3 text-xs text-navy-400">Rooms</dt><dd className="text-xs font-medium text-navy-700">{booking.roomsCount}</dd></div>
                <div className="flex items-center gap-1.5 text-xs text-navy-600"><Users className="h-3.5 w-3.5 text-gold-600" /> {booking.adults} adult{booking.adults === 1 ? '' : 's'}{booking.children > 0 ? `, ${booking.children} child${booking.children === 1 ? '' : 'ren'}` : ''}</div>
                {booking.rooms.length > 0 && (
                  <div>
                    <dt className="text-xs text-navy-400">Assigned rooms</dt>
                    <dd className="mt-1 flex flex-wrap gap-1.5">
                      {booking.rooms.map((line) => (
                        <Link key={line.id} to="/admin/rooms" className="badge bg-navy-50 text-navy-700 ring-1 ring-navy-100 hover:ring-gold">
                          #{line.roomNumber} · floor {line.floor} · {formatMoney(line.ratePerNight, booking.currency)}/night
                        </Link>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
            {booking.specialRequests && (
              <div className="mt-4 rounded-xl bg-ivory p-4 text-sm text-navy-600">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-navy-500"><ClipboardList className="h-3.5 w-3.5" /> Special requests</p>
                <p className="mt-1.5 whitespace-pre-line">{booking.specialRequests}</p>
              </div>
            )}
          </div>

          <div className="card p-6">
            <h2 className="flex items-center gap-2 font-serif text-2xl text-navy-900"><Users className="h-5 w-5 text-gold-600" /> Guest & customer</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy-900 font-serif text-base text-white">{initials(booking.guest.firstName, booking.guest.lastName)}</span>
                <div className="text-sm">
                  <p className="font-medium text-navy-900">{booking.guest.firstName} {booking.guest.lastName}</p>
                  <p className="text-xs text-navy-500">{booking.guest.email}</p>
                  <p className="text-xs text-navy-500">{booking.guest.phone}</p>
                  <p className="mt-1 text-xs text-navy-400">Country: {booking.guest.country ?? '—'}</p>
                  {booking.guest.notes && <p className="mt-2 rounded-lg bg-ivory px-2.5 py-2 text-xs text-navy-600"><span className="font-medium">Guest note:</span> {booking.guest.notes}</p>}
                </div>
              </div>
              <div className="rounded-2xl bg-ivory p-4 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-navy-500">Account</p>
                <p className="mt-1.5 font-medium text-navy-900">{booking.customer.firstName} {booking.customer.lastName}</p>
                <p className="text-xs text-navy-500">{booking.customer.email}{booking.customer.phone ? ` · ${booking.customer.phone}` : ''}</p>
                {hasPermission('customers.view') && (
                  <Link to={`/admin/customers/${booking.customer.id}`} className="link mt-2 inline-block text-xs">View customer profile →</Link>
                )}
                <p className="mt-2 flex items-start gap-1.5 text-xs text-navy-500"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-600" /> {settings.name}, {settings.address}, {settings.city}</p>
              </div>
            </div>
          </div>

          <div className="card p-6">
            <h2 className="flex items-center gap-2 font-serif text-2xl text-navy-900"><CreditCard className="h-5 w-5 text-gold-600" /> Payments</h2>
            {booking.payments.length === 0 ? (
              <p className="mt-3 text-sm text-navy-500">No payments have been created for this booking.</p>
            ) : (
              <div className="mt-4 space-y-4">
                {booking.payments.map((payment) => (
                  <div key={payment.id} className="rounded-2xl border border-navy-100 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-base font-medium text-navy-900">{formatMoney(payment.amount, payment.currency)}</p>
                        <p className="mt-0.5 text-xs text-navy-500">
                          {payment.method === 'ONLINE' ? `Online · ${payment.provider}` : `Pay at hotel · ${payment.provider}`}
                          {payment.providerRef ? ` · ref ${payment.providerRef}` : ''}
                        </p>
                        {payment.paidAt && <p className="mt-0.5 text-xs text-emerald-700">Paid {formatDateTime(payment.paidAt)}{payment.recordedBy ? ` · recorded by ${payment.recordedBy.name}` : ''}</p>}
                        {Number(payment.refundedAmount) > 0 && <p className="mt-0.5 text-xs text-violet-700">Refunded {formatMoney(payment.refundedAmount, payment.currency)} of {formatMoney(payment.amount, payment.currency)}</p>}
                        {payment.failureReason && <p className="mt-0.5 text-xs text-red-600">{payment.failureReason}</p>}
                      </div>
                      <StatusBadge status={payment.status} />
                    </div>
                    {canViewPayments && <PaymentActions payment={payment} className="mt-3" />}
                  </div>
                ))}

                {events.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-navy-400">Activity timeline</h3>
                    <ol className="relative mt-3 ml-2 space-y-3 border-l border-navy-100 pl-5">
                      {events.map((event) => (
                        <li key={event.id} className="relative text-sm">
                          <span className="absolute -left-[27px] top-1.5 h-2 w-2 rounded-full bg-gold" />
                          <p className="font-medium text-navy-800">
                            {EVENT_LABELS[event.type] ?? event.type.replace(/_/g, ' ').toLowerCase()}
                            {event.amount ? ` · ${formatMoney(event.amount, event.payment.currency)}` : ''}
                          </p>
                          <p className="text-xs text-navy-400">{formatDateTime(event.createdAt)}{event.note ? ` · ${event.note}` : ''}{event.actorName ? ` · by ${event.actorName}` : ''}</p>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-6 xl:sticky xl:top-24 xl:self-start">
          <div className="card p-6">
            <h2 className="flex items-center gap-2 font-serif text-2xl text-navy-900"><CircleDollarSign className="h-5 w-5 text-gold-600" /> Price summary</h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between text-navy-600"><dt>Subtotal</dt><dd>{formatMoney(booking.subtotal, booking.currency)}</dd></div>
              <div className="flex justify-between text-navy-500"><dt>Tax</dt><dd>{formatMoney(booking.taxAmount, booking.currency)}</dd></div>
              <div className="flex justify-between text-navy-500"><dt>Service charge</dt><dd>{formatMoney(booking.serviceCharge, booking.currency)}</dd></div>
              {Number(booking.discountAmount) > 0 && <div className="flex justify-between text-emerald-600"><dt>Discount</dt><dd>−{formatMoney(booking.discountAmount, booking.currency)}</dd></div>}
              <div className="flex justify-between border-t border-navy-100 pt-3 font-serif text-xl text-navy-900"><dt>Total</dt><dd>{formatMoney(booking.totalAmount, booking.currency)}</dd></div>
              <div className="flex justify-between text-navy-600"><dt>Paid (net of refunds)</dt><dd>{formatMoney(booking.paymentSummary.netPaid, booking.currency)}</dd></div>
              {Number(booking.paymentSummary.amountRefunded) > 0 && <div className="flex justify-between text-violet-700"><dt>Refunded</dt><dd>{formatMoney(booking.paymentSummary.amountRefunded, booking.currency)}</dd></div>}
              {Number(booking.paymentSummary.balanceDue) > 0 && booking.status !== 'CANCELLED' && (
                <div className="flex justify-between font-medium text-amber-700"><dt>Balance due</dt><dd>{formatMoney(booking.paymentSummary.balanceDue, booking.currency)}</dd></div>
              )}
              {booking.status === 'CANCELLED' && Number(booking.refundAmount) > 0 && (
                <div className="flex justify-between text-xs text-navy-500"><dt>Refund per policy</dt><dd>{formatMoney(booking.refundAmount, booking.currency)}</dd></div>
              )}
            </dl>
          </div>

          <div className="card p-6 text-xs leading-relaxed text-navy-500">
            <h3 className="font-serif text-lg text-navy-900">Booking record</h3>
            <dl className="mt-3 space-y-2">
              <div className="flex justify-between gap-3"><dt>Booking ID</dt><dd className="truncate font-mono text-[11px] text-navy-700">{booking.id}</dd></div>
              <div className="flex justify-between gap-3"><dt>Last updated</dt><dd>{formatDateTime(booking.updatedAt)}</dd></div>
              <div className="flex justify-between gap-3"><dt>Check-in date</dt><dd>{formatDate(booking.checkInDate, 'en-GB')}</dd></div>
              <div className="flex justify-between gap-3"><dt>Check-out date</dt><dd>{formatDate(booking.checkOutDate, 'en-GB')}</dd></div>
            </dl>
            <p className="mt-4 rounded-xl bg-ivory p-3">All booking management actions are recorded in the audit log.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
