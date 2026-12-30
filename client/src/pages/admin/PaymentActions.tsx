import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Banknote, RotateCcw } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatMoney } from '../../lib/format';
import type { Payment } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

const COLLECTION_METHODS = [
  { value: 'CASH', label: 'Cash' },
  { value: 'CARD_AT_HOTEL', label: 'Card at hotel' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
];

export function PaymentActions({ payment, className = '' }: { payment: Payment; className?: string }) {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'record' | 'refund' | null>(null);
  const [method, setMethod] = useState('CASH');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!hasPermission('payments.manage')) return null;

  const canRecord = payment.method === 'PAY_AT_HOTEL' && payment.status === 'UNPAID';
  const canRefund = ['PAID', 'PARTIALLY_REFUNDED'].includes(payment.status) && Number(payment.refundableAmount) > 0;
  if (!canRecord && !canRefund) return null;

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'booking'] }),
      queryClient.invalidateQueries({ queryKey: ['bookings'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
    ]);
  };

  const submitRecord = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post(`/admin/payments/${payment.id}/record`, {
        method,
        reference: reference.trim() || undefined,
        note: note.trim() || undefined,
      });
      toast.success(`Payment of ${formatMoney(payment.amount, payment.currency)} recorded.`);
      setMode(null);
      setReference('');
      setNote('');
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submitRefund = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.post<Payment>(`/admin/payments/${payment.id}/refund`, {
        amount: amount ? Number(amount) : undefined,
        reason: reason.trim() || undefined,
      });
      toast.success(
        Number(res.data.refundedAmount) >= Number(res.data.amount)
          ? 'Full refund recorded.'
          : `Refund recorded. Total refunded: ${formatMoney(res.data.refundedAmount, payment.currency)}.`,
      );
      setMode(null);
      setAmount('');
      setReason('');
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={className}>
      <div className="flex flex-wrap gap-2">
        {canRecord && mode !== 'record' && (
          <button type="button" className="btn-primary btn-sm" onClick={() => { setMode('record'); setError(''); }}>
            <Banknote className="h-3.5 w-3.5" /> Record payment
          </button>
        )}
        {canRefund && mode !== 'refund' && (
          <button type="button" className="btn-outline btn-sm" onClick={() => { setMode('refund'); setAmount(payment.refundableAmount); setError(''); }}>
            <RotateCcw className="h-3.5 w-3.5" /> Refund
          </button>
        )}
      </div>

      {mode === 'record' && (
        <form onSubmit={submitRecord} className="mt-3 space-y-3 rounded-2xl border border-navy-100 bg-ivory/70 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-navy-500">Record {formatMoney(payment.amount, payment.currency)} at front desk</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="label">Method</span>
              <select value={method} onChange={(event) => setMethod(event.target.value)} className="input">
                {COLLECTION_METHODS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">Reference</span>
              <input value={reference} onChange={(event) => setReference(event.target.value)} className="input" maxLength={80} placeholder="Receipt / txn no." />
            </label>
            <label className="block">
              <span className="label">Note</span>
              <input value={note} onChange={(event) => setNote(event.target.value)} className="input" maxLength={300} />
            </label>
          </div>
          {error && <p className="field-error">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary btn-sm" disabled={busy}>{busy ? 'Recording…' : 'Confirm payment received'}</button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => { setMode(null); setError(''); }}>Cancel</button>
          </div>
        </form>
      )}

      {mode === 'refund' && (
        <form onSubmit={submitRefund} className="mt-3 space-y-3 rounded-2xl border border-violet-100 bg-violet-50/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-violet-700">
            Refund · {formatMoney(payment.refundableAmount, payment.currency)} refundable
          </p>
          <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
            <label className="block">
              <span className="label">Amount ({payment.currency})</span>
              <input type="number" min={0.01} step={0.01} max={Number(payment.refundableAmount)} value={amount} onChange={(event) => setAmount(event.target.value)} className="input" required />
            </label>
            <label className="block">
              <span className="label">Reason</span>
              <input value={reason} onChange={(event) => setReason(event.target.value)} className="input" maxLength={300} placeholder="Cancellation, service recovery..." />
            </label>
          </div>
          {error && <p className="field-error">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" className="btn-danger btn-sm" disabled={busy}>{busy ? 'Refunding…' : 'Confirm refund'}</button>
            <button type="button" className="btn-ghost btn-sm" onClick={() => { setMode(null); setError(''); }}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
