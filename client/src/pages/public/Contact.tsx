import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, Clock, Mail, MapPin, Phone, Send } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { usePublicSettings } from '../../contexts/usePublicSettings';
import { SectionHeading } from '../../components/ui';

export function ContactPage() {
  const { t } = useTranslation();
  const { settings } = usePublicSettings();
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: '', message: '' });
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: async () => (await api.post('/contact', { ...form, phone: form.phone || undefined })).data,
    onSuccess: () => {
      setSent(true);
      setError('');
      setForm({ name: '', email: '', phone: '', subject: '', message: '' });
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  return (
    <div>
      <section className="bg-navy-900 py-16 text-white">
        <div className="section max-w-3xl">
          <p className="eyebrow text-gold">{t('nav.contact')}</p>
          <h1 className="mt-3 font-serif text-4xl sm:text-5xl">{t('contact.title')}</h1>
          <p className="mt-4 text-white/75">{t('contact.subtitle')}</p>
        </div>
      </section>

      <section className="section grid gap-10 py-16 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="card p-6 sm:p-8">
          <SectionHeading title={t('contact.formTitle')} />
          {sent ? (
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-medium">{t('contact.successTitle')}</p>
                <p className="mt-1 text-sm text-emerald-700">{t('contact.successBody')}</p>
                <button type="button" className="btn-outline btn-sm mt-4" onClick={() => setSent(false)}>
                  Send another message
                </button>
              </div>
            </div>
          ) : (
            <form
              className="mt-6 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                setError('');
                mutation.mutate();
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label">{t('common.name')} *</span>
                  <input required minLength={2} maxLength={80} value={form.name} onChange={update('name')} className="input" />
                </label>
                <label className="block">
                  <span className="label">{t('common.email')} *</span>
                  <input type="email" required value={form.email} onChange={update('email')} className="input" />
                </label>
                <label className="block">
                  <span className="label">{t('common.phone')}</span>
                  <input value={form.phone} onChange={update('phone')} className="input" maxLength={30} />
                </label>
                <label className="block">
                  <span className="label">{t('contact.subject')} *</span>
                  <input required minLength={2} maxLength={120} value={form.subject} onChange={update('subject')} className="input" />
                </label>
              </div>
              <label className="block">
                <span className="label">{t('contact.message')} *</span>
                <textarea required minLength={10} maxLength={2000} rows={6} value={form.message} onChange={update('message')} className="input resize-y" />
              </label>
              {error && <p className="field-error">{error}</p>}
              <button type="submit" className="btn-primary" disabled={mutation.isPending}>
                <Send className="h-4 w-4" /> {mutation.isPending ? t('common.loading') : t('contact.send')}
              </button>
            </form>
          )}
        </div>

        <aside className="space-y-4">
          {[
            { icon: MapPin, label: 'Address', value: `${settings.address}, ${settings.city}, ${settings.country}` },
            { icon: Phone, label: 'Phone', value: settings.phone, href: `tel:${settings.phone}` },
            { icon: Mail, label: 'Email', value: settings.email, href: `mailto:${settings.email}` },
            { icon: Clock, label: 'Front desk', value: 'Open 24 hours · Check-in from ' + settings.checkInTime + ', check-out by ' + settings.checkOutTime },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="flex gap-4 rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-50 text-gold-600">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-navy-400">{item.label}</p>
                  {item.href ? (
                    <a href={item.href} className="mt-0.5 block text-sm text-navy-800 hover:text-gold-700">{item.value}</a>
                  ) : (
                    <p className="mt-0.5 text-sm text-navy-800">{item.value}</p>
                  )}
                </div>
              </div>
            );
          })}
        </aside>
      </section>
    </div>
  );
}
