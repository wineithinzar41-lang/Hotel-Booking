import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import { KeyRound, Save, ShieldCheck, UserRound } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatDateTime, initials } from '../../lib/format';
import type { User } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { PageLoader } from '../../components/ui';

export function ProfilePage() {
  const { t } = useTranslation();
  const { user, setUser, loading, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState({ firstName: '', lastName: '', phone: '' });
  const [profileErrors, setProfileErrors] = useState('');
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordError, setPasswordError] = useState('');

  useEffect(() => {
    if (user) {
      setProfile({ firstName: user.firstName, lastName: user.lastName, phone: user.phone ?? '' });
    }
  }, [user]);

  const profileMutation = useMutation({
    mutationFn: async () => (await api.patch<User>('/auth/me', { firstName: profile.firstName.trim(), lastName: profile.lastName.trim(), phone: profile.phone.trim() || null })).data,
    onSuccess: (updated) => {
      setUser(updated);
      toast.success(t('account.profileSaved'));
      setProfileErrors('');
    },
    onError: (err) => setProfileErrors(errorMessage(err)),
  });

  const passwordMutation = useMutation({
    mutationFn: async () => (await api.post<{ message: string }>('/auth/change-password', { currentPassword: password.currentPassword, newPassword: password.newPassword }, { allowRefresh: false })).data,
    onSuccess: async () => {
      toast.success('Password changed. Please sign in again with your new password.');
      await logout();
      navigate('/login', { replace: true, state: { from: user?.userType === 'STAFF' ? '/admin' : '/my-bookings' } });
    },
    onError: (err) => setPasswordError(errorMessage(err)),
  });

  const submitPassword = (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordError('');
    if (password.newPassword !== password.confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    if (password.newPassword.length < 8 || !/[A-Za-z]/.test(password.newPassword) || !/\d/.test(password.newPassword)) {
      setPasswordError('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    passwordMutation.mutate();
  };

  if (loading) return <PageLoader />;
  if (!user) return null;

  return (
    <div className="bg-ivory">
      <section className="bg-navy-900 py-12 text-white">
        <div className="section flex flex-wrap items-center gap-5">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gold font-serif text-2xl text-navy-900">
            {initials(user.firstName, user.lastName)}
          </span>
          <div>
            <p className="eyebrow text-gold">{t('account.myProfile')}</p>
            <h1 className="mt-1 font-serif text-3xl">{user.firstName} {user.lastName}</h1>
            <p className="mt-1 text-sm text-white/60">{user.email}{user.jobTitle ? ` · ${user.jobTitle}` : ''}</p>
          </div>
        </div>
      </section>

      <section className="section grid gap-6 py-10 lg:grid-cols-2">
        <form
          className="card p-6"
          onSubmit={(event) => {
            event.preventDefault();
            setProfileErrors('');
            profileMutation.mutate();
          }}
        >
          <div className="flex items-center gap-2.5">
            <UserRound className="h-5 w-5 text-gold-600" />
            <h2 className="font-serif text-2xl text-navy-900">Personal details</h2>
          </div>
          <div className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">{t('common.firstName')} *</span>
                <input required value={profile.firstName} onChange={(event) => setProfile((prev) => ({ ...prev, firstName: event.target.value }))} className="input" maxLength={60} />
              </label>
              <label className="block">
                <span className="label">{t('common.lastName')} *</span>
                <input required value={profile.lastName} onChange={(event) => setProfile((prev) => ({ ...prev, lastName: event.target.value }))} className="input" maxLength={60} />
              </label>
            </div>
            <label className="block">
              <span className="label">{t('common.email')}</span>
              <input value={user.email} disabled className="input bg-navy-50 text-navy-400" />
              <span className="mt-1 block text-xs text-navy-400">Contact the front desk if you need to change your email address.</span>
            </label>
            <label className="block">
              <span className="label">{t('common.phone')}</span>
              <input value={profile.phone} onChange={(event) => setProfile((prev) => ({ ...prev, phone: event.target.value }))} className="input" maxLength={30} placeholder="+95 9 123 456 789" />
            </label>
            {profileErrors && <p className="field-error">{profileErrors}</p>}
            <button type="submit" className="btn-primary" disabled={profileMutation.isPending}>
              <Save className="h-4 w-4" /> {profileMutation.isPending ? t('common.loading') : t('account.saveChanges')}
            </button>
          </div>
          <dl className="mt-6 grid gap-3 border-t border-navy-50 pt-5 text-xs text-navy-500 sm:grid-cols-2">
            <div><dt className="text-navy-400">Account type</dt><dd className="mt-0.5 font-medium text-navy-700">{user.userType === 'STAFF' ? 'Hotel staff' : 'Guest'}</dd></div>
            <div><dt className="text-navy-400">Member since</dt><dd className="mt-0.5 font-medium text-navy-700">{formatDateTime(user.createdAt)}</dd></div>
            {user.roles.length > 0 && <div className="sm:col-span-2"><dt className="text-navy-400">Roles</dt><dd className="mt-1 flex flex-wrap gap-1.5">{user.roles.map((role) => <span key={role} className="badge bg-navy-50 text-navy-700 ring-1 ring-navy-100">{role}</span>)}</dd></div>}
          </dl>
        </form>

        <form className="card h-fit p-6" onSubmit={submitPassword}>
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-gold-600" />
            <h2 className="font-serif text-2xl text-navy-900">Change password</h2>
          </div>
          <div className="mt-5 space-y-4">
            <label className="block">
              <span className="label">Current password *</span>
              <input type="password" required autoComplete="current-password" value={password.currentPassword} onChange={(event) => setPassword((prev) => ({ ...prev, currentPassword: event.target.value }))} className="input" />
            </label>
            <label className="block">
              <span className="label">New password *</span>
              <input type="password" required autoComplete="new-password" value={password.newPassword} onChange={(event) => setPassword((prev) => ({ ...prev, newPassword: event.target.value }))} className="input" />
            </label>
            <label className="block">
              <span className="label">Confirm new password *</span>
              <input type="password" required autoComplete="new-password" value={password.confirmPassword} onChange={(event) => setPassword((prev) => ({ ...prev, confirmPassword: event.target.value }))} className="input" />
            </label>
            <p className="flex items-start gap-2 rounded-xl bg-ivory p-3.5 text-xs leading-relaxed text-navy-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
              Changing your password signs out all active sessions, including this one. You will need to sign in again.
            </p>
            {passwordError && <p className="field-error">{passwordError}</p>}
            <button type="submit" className="btn-primary" disabled={passwordMutation.isPending}>
              {passwordMutation.isPending ? t('common.loading') : 'Update password'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
