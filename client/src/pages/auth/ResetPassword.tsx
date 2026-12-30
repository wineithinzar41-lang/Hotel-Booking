import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { AuthShell } from './AuthShell';

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) return setError('Passwords do not match.');
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return setError('Password must be at least 8 characters and include a letter and a number.');
    }
    setBusy(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err, 'This reset link is invalid or has expired.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      eyebrow={t('auth.accountRecovery')}
      title={t('auth.resetTitle')}
      subtitle={done ? undefined : 'Choose a strong new password for your account.'}
      footer={!done ? <Link to="/login" className="link font-medium">← {t('auth.backToLogin')}</Link> : undefined}
    >
      {done ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800">
          <CheckCircle2 className="h-6 w-6 text-emerald-600" />
          <p className="mt-3 font-medium">Password reset successfully</p>
          <p className="mt-1 text-emerald-700">All active sessions have been signed out. You can now sign in with your new password.</p>
          <button type="button" className="btn-primary mt-4" onClick={() => navigate('/login', { replace: true })}>
            {t('auth.signIn')}
          </button>
        </div>
      ) : !token ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          This reset link is missing its token. Please request a new password reset email.
          <div className="mt-4"><Link to="/forgot-password" className="btn-outline btn-sm">Request new link</Link></div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="label">New password *</span>
            <input type="password" required autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className="input" />
          </label>
          <label className="block">
            <span className="label">Confirm new password *</span>
            <input type="password" required autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="input" />
          </label>
          <p className="text-xs text-navy-400">At least 8 characters, including a letter and a number.</p>
          {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            <KeyRound className="h-4 w-4" /> {busy ? t('common.loading') : t('auth.resetPassword')}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
