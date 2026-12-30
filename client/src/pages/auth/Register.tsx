import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UserPlus } from 'lucide-react';
import { errorMessage } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { AuthShell } from './AuthShell';

export function RegisterPage() {
  const { t } = useTranslation();
  const { user, register, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && user) return <Navigate to={from ?? (user.userType === 'STAFF' ? '/admin' : '/my-bookings')} replace />;

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
      setError('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    setBusy(true);
    try {
      await register({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
      });
      navigate(from ?? '/my-bookings', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Unable to create your account.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      eyebrow={t('auth.joinUs')}
      title={t('auth.registerTitle')}
      subtitle={t('auth.registerSubtitle')}
      footer={
        <>
          {t('auth.haveAccount')} <Link to="/login" state={{ from }} className="link font-medium">{t('auth.signIn')}</Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="label">{t('common.firstName')} *</span>
            <input required value={form.firstName} onChange={update('firstName')} className="input" autoComplete="given-name" maxLength={60} />
          </label>
          <label className="block">
            <span className="label">{t('common.lastName')} *</span>
            <input required value={form.lastName} onChange={update('lastName')} className="input" autoComplete="family-name" maxLength={60} />
          </label>
        </div>
        <label className="block">
          <span className="label">{t('common.email')} *</span>
          <input type="email" required value={form.email} onChange={update('email')} className="input" autoComplete="email" maxLength={255} />
        </label>
        <label className="block">
          <span className="label">{t('common.phone')}</span>
          <input value={form.phone} onChange={update('phone')} className="input" autoComplete="tel" maxLength={30} placeholder="+95 9 123 456 789" />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">{t('common.password')} *</span>
            <input type="password" required value={form.password} onChange={update('password')} className="input" autoComplete="new-password" />
          </label>
          <label className="block">
            <span className="label">{t('auth.confirmPassword')} *</span>
            <input type="password" required value={form.confirmPassword} onChange={update('confirmPassword')} className="input" autoComplete="new-password" />
          </label>
        </div>
        <p className="text-xs text-navy-400">At least 8 characters, including a letter and a number.</p>
        {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          <UserPlus className="h-4 w-4" /> {busy ? t('common.loading') : t('auth.createAccount')}
        </button>
      </form>
    </AuthShell>
  );
}
