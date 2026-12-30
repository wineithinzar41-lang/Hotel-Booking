import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Mail } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { AuthShell } from './AuthShell';

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [devUrl, setDevUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.post<{ message: string; devResetUrl?: string }>('/auth/forgot-password', { email: email.trim() });
      setSent(true);
      setDevUrl(res.data.devResetUrl ?? null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      eyebrow={t('auth.accountRecovery')}
      title={t('auth.forgotTitle')}
      subtitle={t('auth.forgotSubtitle')}
      footer={<Link to="/login" className="link font-medium">← {t('auth.backToLogin')}</Link>}
    >
      {sent ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-800">
          <CheckCircle2 className="h-6 w-6 text-emerald-600" />
          <p className="mt-3 font-medium">{t('auth.resetSent')}</p>
          <p className="mt-1 text-emerald-700">If an account exists for <strong>{email}</strong>, you will receive a password reset link shortly. It expires in 30 minutes.</p>
          {devUrl && (
            <div className="mt-4 rounded-xl border border-dashed border-emerald-300 bg-white/70 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600">Development mode — email delivery is mocked</p>
              <a href={devUrl} className="link mt-1 block break-all text-xs">{devUrl}</a>
            </div>
          )}
          <button type="button" className="btn-outline btn-sm mt-4" onClick={() => { setSent(false); setDevUrl(null); }}>
            Use a different email
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="label">{t('common.email')}</span>
            <input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="input" placeholder="you@example.com" />
          </label>
          {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            <Mail className="h-4 w-4" /> {busy ? t('common.loading') : t('auth.sendResetLink')}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
