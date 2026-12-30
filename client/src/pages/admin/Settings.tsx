import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Clock3, Percent, Save, ShieldCheck } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import type { AdminSettings, PublicSettings } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { ErrorState, PageLoader } from '../../components/ui';

interface SettingsForm {
  name: string;
  tagline: string;
  descriptionEn: string;
  descriptionMm: string;
  starRating: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  logoUrl: string;
  coverImageUrl: string;
  currency: string;
  checkInTime: string;
  checkOutTime: string;
  taxRatePercent: string;
  serviceChargePercent: string;
  freeCancellationHours: string;
  cancellationFeePercent: string;
  cancellationPolicyEn: string;
  cancellationPolicyMm: string;
  latitude: string;
  longitude: string;
}

function toForm(hotel: PublicSettings): SettingsForm {
  return {
    name: hotel.name,
    tagline: hotel.tagline ?? '',
    descriptionEn: hotel.descriptionEn,
    descriptionMm: hotel.descriptionMm ?? '',
    starRating: String(hotel.starRating),
    email: hotel.email,
    phone: hotel.phone,
    address: hotel.address,
    city: hotel.city,
    country: hotel.country,
    logoUrl: hotel.logoUrl ?? '',
    coverImageUrl: hotel.coverImageUrl ?? '',
    currency: hotel.currency,
    checkInTime: hotel.checkInTime,
    checkOutTime: hotel.checkOutTime,
    taxRatePercent: String(hotel.taxRatePercent),
    serviceChargePercent: String(hotel.serviceChargePercent),
    freeCancellationHours: String(hotel.freeCancellationHours),
    cancellationFeePercent: String(hotel.cancellationFeePercent),
    cancellationPolicyEn: hotel.cancellationPolicyEn,
    cancellationPolicyMm: hotel.cancellationPolicyMm ?? '',
    latitude: hotel.latitude != null ? String(hotel.latitude) : '',
    longitude: hotel.longitude != null ? String(hotel.longitude) : '',
  };
}

export function AdminSettingsPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canEdit = hasPermission('settings.manage');

  const query = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: async () => (await api.get<AdminSettings>('/admin/settings')).data,
  });

  const [form, setForm] = useState<SettingsForm | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (query.data) setForm(toForm(query.data.hotel));
  }, [query.data]);

  if (query.isLoading || (query.isSuccess && !form)) return <PageLoader />;
  if (query.isError || !query.data || !form) {
    return <ErrorState message={errorMessage(query.error, 'Unable to load settings.')} onRetry={() => void query.refetch()} />;
  }

  const set = (key: keyof SettingsForm) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((prev) => (prev ? { ...prev, [key]: event.target.value } : prev));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canEdit) return;
    setError('');
    setBusy(true);
    try {
      const payload = {
        name: form.name.trim(),
        tagline: form.tagline.trim() || null,
        descriptionEn: form.descriptionEn.trim(),
        descriptionMm: form.descriptionMm.trim() || null,
        starRating: Number(form.starRating),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        country: form.country.trim(),
        logoUrl: form.logoUrl.trim() || null,
        coverImageUrl: form.coverImageUrl.trim() || null,
        currency: form.currency.trim().toUpperCase(),
        checkInTime: form.checkInTime,
        checkOutTime: form.checkOutTime,
        taxRatePercent: Number(form.taxRatePercent),
        serviceChargePercent: Number(form.serviceChargePercent),
        freeCancellationHours: Number(form.freeCancellationHours),
        cancellationFeePercent: Number(form.cancellationFeePercent),
        cancellationPolicyEn: form.cancellationPolicyEn.trim(),
        cancellationPolicyMm: form.cancellationPolicyMm.trim() || null,
        latitude: form.latitude.trim() === '' ? null : Number(form.latitude),
        longitude: form.longitude.trim() === '' ? null : Number(form.longitude),
      };
      const res = await api.patch<PublicSettings>('/admin/settings', payload);
      toast.success('Hotel settings saved. Pricing and policies apply to new bookings immediately.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] }),
        queryClient.invalidateQueries({ queryKey: ['settings', 'public'] }),
      ]);
      setForm(toForm(res.data));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Configuration</p>
          <h1 className="mt-1 font-serif text-3xl text-navy-900">Hotel settings</h1>
          <p className="mt-1 text-sm text-navy-500">Brand, contact details, tax and policy. Last updated {formatDateTime(query.data.hotel.updatedAt)}.</p>
        </div>
        {!canEdit && <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">Read-only — needs settings.manage</span>}
      </div>

      <form className={`mt-6 space-y-6 ${!canEdit ? 'pointer-events-none opacity-80' : ''}`} onSubmit={submit}>
        <div className="card p-6">
          <h2 className="flex items-center gap-2 font-serif text-xl text-navy-900"><Building2 className="h-5 w-5 text-gold-600" /> Identity & contact</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Hotel name *</span>
              <input required minLength={2} maxLength={120} value={form.name} onChange={set('name')} className="input" />
            </label>
            <label className="block">
              <span className="label">Star rating *</span>
              <select value={form.starRating} onChange={set('starRating')} className="input">
                {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} star{value > 1 ? 's' : ''}</option>)}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Tagline</span>
              <input maxLength={200} value={form.tagline} onChange={set('tagline')} className="input" placeholder="Shown in the footer and about page" />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Description (English) *</span>
              <textarea required minLength={10} maxLength={4000} rows={3} value={form.descriptionEn} onChange={set('descriptionEn')} className="input resize-y" />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Description (Myanmar)</span>
              <textarea maxLength={4000} rows={2} value={form.descriptionMm} onChange={set('descriptionMm')} className="input resize-y" />
            </label>
            <label className="block">
              <span className="label">Reservations email *</span>
              <input type="email" required value={form.email} onChange={set('email')} className="input" />
            </label>
            <label className="block">
              <span className="label">Phone *</span>
              <input required minLength={5} maxLength={30} value={form.phone} onChange={set('phone')} className="input" />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Street address *</span>
              <input required minLength={3} maxLength={300} value={form.address} onChange={set('address')} className="input" />
            </label>
            <label className="block">
              <span className="label">City *</span>
              <input required maxLength={80} value={form.city} onChange={set('city')} className="input" />
            </label>
            <label className="block">
              <span className="label">Country *</span>
              <input required maxLength={80} value={form.country} onChange={set('country')} className="input" />
            </label>
            <label className="block">
              <span className="label">Latitude</span>
              <input type="number" step="any" min={-90} max={90} value={form.latitude} onChange={set('latitude')} className="input" placeholder="16.7808" />
            </label>
            <label className="block">
              <span className="label">Longitude</span>
              <input type="number" step="any" min={-180} max={180} value={form.longitude} onChange={set('longitude')} className="input" placeholder="96.1591" />
            </label>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="font-serif text-xl text-navy-900">Branding images</h2>
          <p className="mt-1 text-xs text-navy-400">Use direct HTTPS image URLs. The cover image is shown on the home hero.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Logo URL</span>
              <input type="url" value={form.logoUrl} onChange={set('logoUrl')} className="input" placeholder="https://..." />
            </label>
            <label className="block">
              <span className="label">Cover image URL</span>
              <input type="url" value={form.coverImageUrl} onChange={set('coverImageUrl')} className="input" placeholder="https://..." />
            </label>
          </div>
          {form.coverImageUrl && (
            <img src={form.coverImageUrl} alt="Cover preview" className="mt-4 h-36 w-full rounded-2xl object-cover" onError={(event) => { (event.target as HTMLImageElement).style.display = 'none'; }} />
          )}
        </div>

        <div className="card p-6">
          <h2 className="flex items-center gap-2 font-serif text-xl text-navy-900"><Clock3 className="h-5 w-5 text-gold-600" /> Stay times & currency</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="label">Check-in time (HH:MM) *</span>
              <input required pattern="^([01]\d|2[0-3]):[0-5]\d$" value={form.checkInTime} onChange={set('checkInTime')} className="input" placeholder="14:00" />
            </label>
            <label className="block">
              <span className="label">Check-out time (HH:MM) *</span>
              <input required pattern="^([01]\d|2[0-3]):[0-5]\d$" value={form.checkOutTime} onChange={set('checkOutTime')} className="input" placeholder="12:00" />
            </label>
            <label className="block">
              <span className="label">Currency (ISO code) *</span>
              <input required pattern="^[A-Za-z]{3}$" value={form.currency} onChange={set('currency')} className="input uppercase" placeholder="USD" />
            </label>
          </div>
        </div>

        <div className="card p-6">
          <h2 className="flex items-center gap-2 font-serif text-xl text-navy-900"><Percent className="h-5 w-5 text-gold-600" /> Pricing & cancellation policy</h2>
          <p className="mt-1 text-xs text-navy-400">These values are applied to new bookings at checkout time.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <label className="block">
              <span className="label">Tax rate (%) *</span>
              <input type="number" required min={0} max={50} step="0.01" value={form.taxRatePercent} onChange={set('taxRatePercent')} className="input" />
            </label>
            <label className="block">
              <span className="label">Service charge (%) *</span>
              <input type="number" required min={0} max={30} step="0.01" value={form.serviceChargePercent} onChange={set('serviceChargePercent')} className="input" />
            </label>
            <label className="block">
              <span className="label">Free cancellation window (hours) *</span>
              <input type="number" required min={0} max={720} value={form.freeCancellationHours} onChange={set('freeCancellationHours')} className="input" />
            </label>
            <label className="block">
              <span className="label">Late cancellation fee (%) *</span>
              <input type="number" required min={0} max={100} step="0.01" value={form.cancellationFeePercent} onChange={set('cancellationFeePercent')} className="input" />
            </label>
          </div>
          <div className="mt-4 grid gap-4">
            <label className="block">
              <span className="label">Cancellation policy text (English) *</span>
              <textarea required minLength={10} maxLength={5000} rows={3} value={form.cancellationPolicyEn} onChange={set('cancellationPolicyEn')} className="input resize-y" />
            </label>
            <label className="block">
              <span className="label">Cancellation policy text (Myanmar)</span>
              <textarea maxLength={5000} rows={2} value={form.cancellationPolicyMm} onChange={set('cancellationPolicyMm')} className="input resize-y" />
            </label>
          </div>
        </div>

        {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

        {canEdit && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="btn-primary" disabled={busy}>
              <Save className="h-4 w-4" /> {busy ? 'Saving…' : 'Save settings'}
            </button>
            <p className="flex items-center gap-1.5 text-xs text-navy-400"><ShieldCheck className="h-3.5 w-3.5" /> Changes are recorded in the audit log.</p>
          </div>
        )}
      </form>
    </div>
  );
}
