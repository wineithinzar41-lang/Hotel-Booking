import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { errorMessage } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { AuthShell } from './AuthShell';

const DEMO_ACCOUNTS = [
  { label: 'Guest', email: 'guest@luxestay.com', password: 'Guest@12345' },
  { label: 'Owner', email: 'owner@luxestay.com', password: 'Owner@12345' },
  { label: 'Manager', email: 'manager@luxestay.com', password: 'Staff@12345' },
];

export function LoginPage() {
  const { t } = useTranslation();
  const { user, login, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && user) {
    return <Navigate to={from ?? (user.userType === 'STAFF' ? '/admin' : '/my-bookings')} replace />;
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const loggedIn = await login({ email: email.trim(), password });
      navigate(from ?? (loggedIn.userType === 'STAFF' ? '/admin' : '/my-bookings'), { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Unable to sign in. Please check your details.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      eyebrow={t('auth.welcomeBack')}
      title={t('auth.loginTitle')}
      subtitle={t('auth.loginSubtitle')}
      footer={
        <>
          {t('auth.noAccount')} <Link to="/register" state={{ from }} className="link font-medium">{t('auth.createAccount')}</Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="label">{t('common.email')}</span>
          <input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="input" placeholder="you@example.com" />
        </label>
        <label className="block">
          <span className="label">{t('common.password')}</span>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="input pr-10"
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-navy-400 hover:text-navy-700"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs text-navy-500 hover:text-gold-700">{t('auth.forgotPassword')}</Link>
        </div>
        {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          <LogIn className="h-4 w-4" /> {busy ? t('common.loading') : t('auth.signIn')}
        </button>
      </form>

      <div className="mt-6 rounded-2xl border border-dashed border-navy-200 bg-white/70 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Demo accounts — click to fill</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => {
                setEmail(account.email);
                setPassword(account.password);
                setError('');
              }}
              className="rounded-full border border-navy-200 bg-white px-3 py-1 text-xs text-navy-600 transition hover:border-gold hover:text-gold-700"
            >
              {account.label}
            </button>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}
