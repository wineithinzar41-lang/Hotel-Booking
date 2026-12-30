import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Award, HeartHandshake, Leaf, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import { usePublicSettings } from '../../contexts/usePublicSettings';
import { PageLoader, SectionHeading } from '../../components/ui';

const STORY_IMAGE =
  'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1400&q=80';
const POOL_IMAGE =
  'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1400&q=80';

const values = [
  { icon: HeartHandshake, title: 'Myanmar hospitality', text: 'Warm, unhurried service rooted in local courtesy and attention to every detail.' },
  { icon: Leaf, title: 'Thoughtful luxury', text: 'Local craftsmanship, seasonal produce and low-impact operations wherever possible.' },
  { icon: Award, title: 'Consistent excellence', text: 'Rigorous standards across housekeeping, dining, spa and guest relations.' },
  { icon: ShieldCheck, title: 'Safe & secure', text: '24-hour security, secure payments and verified staff across every department.' },
];

export function AboutPage() {
  const { t } = useTranslation();
  const { settings, isLoading } = usePublicSettings();
  if (isLoading) return <PageLoader />;

  return (
    <div>
      <section className="bg-navy-900 py-20 text-white">
        <div className="section max-w-3xl">
          <p className="eyebrow text-gold">{t('nav.about')}</p>
          <h1 className="mt-3 font-serif text-4xl leading-tight sm:text-5xl">A sanctuary of calm in the heart of {settings.city}</h1>
          <p className="mt-5 text-base leading-relaxed text-white/75">{settings.tagline ?? settings.descriptionEn}</p>
        </div>
      </section>

      <section className="section grid items-center gap-12 py-20 lg:grid-cols-2">
        <img src={STORY_IMAGE} alt="Hotel story" className="aspect-[4/3] w-full rounded-[2rem] object-cover shadow-soft" loading="lazy" />
        <div>
          <SectionHeading eyebrow="Our story" title="Timeless elegance, reimagined" subtitle={settings.descriptionEn} />
          <p className="mt-4 text-sm leading-relaxed text-navy-500">
            From the lobby’s hand-loomed textiles to the rooftop infinity pool, every corner is designed to connect guests with the
            culture and landscapes of Myanmar while delivering international five-star comfort.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <span className="badge-gold">{settings.starRating}-Star Hotel</span>
            <span className="badge-navy">{settings.city}, {settings.country}</span>
          </div>
        </div>
      </section>

      <section className="bg-white py-20">
        <div className="section grid items-center gap-12 lg:grid-cols-2">
          <div className="order-2 lg:order-1">
            <SectionHeading eyebrow="What guides us" title="Values that shape every stay" />
            <div className="mt-8 grid gap-5 sm:grid-cols-2">
              {values.map((value) => {
                const Icon = value.icon;
                return (
                  <div key={value.title} className="rounded-2xl border border-navy-100 p-5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-50 text-gold-600">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="mt-3 font-serif text-lg text-navy-900">{value.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-navy-500">{value.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
          <img src={POOL_IMAGE} alt="Infinity pool" className="order-1 aspect-[4/5] w-full rounded-[2rem] object-cover shadow-soft lg:order-2" loading="lazy" />
        </div>
      </section>

      <section className="section py-20">
        <div className="grid gap-6 rounded-[2rem] bg-navy-900 p-8 text-white shadow-soft sm:p-12 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <Sparkles className="h-6 w-6 text-gold" />
            <h2 className="mt-4 font-serif text-3xl">Visit us</h2>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/70">
              We would be delighted to welcome you. Reach out for reservations, events or special requests and our team will
              respond within one business day.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/rooms" className="btn-gold">Explore rooms</Link>
              <Link to="/contact" className="btn-outline border-white/25 text-white hover:bg-white/10">Contact us</Link>
            </div>
          </div>
          <dl className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-6 text-sm">
            <div className="flex gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
              <div>
                <dt className="text-white/50">Address</dt>
                <dd className="mt-0.5">{settings.address}, {settings.city}, {settings.country}</dd>
              </div>
            </div>
            <div>
              <dt className="text-white/50">Reservations</dt>
              <dd className="mt-0.5"><a className="hover:text-gold" href={`mailto:${settings.email}`}>{settings.email}</a></dd>
            </div>
            <div>
              <dt className="text-white/50">Phone</dt>
              <dd className="mt-0.5"><a className="hover:text-gold" href={`tel:${settings.phone}`}>{settings.phone}</a></dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}
