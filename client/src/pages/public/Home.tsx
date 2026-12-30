import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarDays,
  ConciergeBell,
  Dumbbell,
  MapPin,
  Sparkles,
  Star,
  Users,
  Waves,
  Wifi,
  UtensilsCrossed,
} from 'lucide-react';
import { api } from '../../lib/api';
import { addDays, hotelToday } from '../../lib/format';
import type { PaginationMeta, Review, ReviewSummary, RoomTypePublic } from '../../lib/types';
import { usePublicSettings } from '../../contexts/usePublicSettings';
import { RoomCard } from '../../components/RoomCard';
import { SectionHeading, Spinner, Stars } from '../../components/ui';

const FALLBACK_HERO =
  'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=2000&q=80';
const FALLBACK_ABOUT =
  'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1400&q=80';

const amenities = [
  { icon: Waves, title: 'Infinity pool', text: 'A 30-metre rooftop pool overlooking the Yangon River and Shwedagon Pagoda.' },
  { icon: Sparkles, title: 'Serene spa', text: 'Traditional Myanmar therapies, herbal steam rooms and private treatment suites.' },
  { icon: UtensilsCrossed, title: 'All-day dining', text: 'Farm-to-table Myanmar cuisine, afternoon tea and a riverside cocktail bar.' },
  { icon: Wifi, title: 'High-speed Wi-Fi', text: 'Complimentary fibre internet throughout the hotel and in every room.' },
  { icon: Dumbbell, title: '24-hour fitness', text: 'Technogym equipment, yoga studio and personal trainers on request.' },
  { icon: ConciergeBell, title: 'Butler service', text: 'Dedicated butlers for suites, airport transfers and bespoke city itineraries.' },
];

export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { settings } = usePublicSettings();
  const today = hotelToday();
  const [checkIn, setCheckIn] = useState(addDays(today, 7));
  const [checkOut, setCheckOut] = useState(addDays(today, 9));
  const [adults, setAdults] = useState(2);
  const [error, setError] = useState('');

  const featured = useQuery({
    queryKey: ['rooms', 'featured'],
    queryFn: async () => (await api.get<RoomTypePublic[], { total: number }>('/rooms', { limit: 3, sort: 'recommended' })).data,
  });

  const reviews = useQuery({
    queryKey: ['reviews', 'featured'],
    queryFn: async () =>
      (await api.get<Review[], PaginationMeta & { summary: ReviewSummary }>('/reviews', { limit: 3 })).data,
  });

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    if (checkIn < today) return setError(t('rooms.noRoomsHint'));
    if (checkOut <= checkIn) return setError(t('booking.subtitle'));
    setError('');
    const params = new URLSearchParams({ checkIn, checkOut, adults: String(adults), children: '0', rooms: '1' });
    navigate(`/rooms?${params.toString()}`);
  };

  return (
    <div>
      <section className="relative isolate flex min-h-[calc(100vh-110px)] items-center overflow-hidden">
        <img
          src={settings.coverImageUrl || FALLBACK_HERO}
          alt={settings.name}
          className="absolute inset-0 -z-10 h-full w-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-900/90 via-navy-900/65 to-navy-900/20" />
        <div className="section py-16 lg:py-24">
          <div className="max-w-2xl text-white">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.25em] text-gold-200 backdrop-blur">
              <MapPin className="h-3.5 w-3.5" /> {t('home.heroEyebrow')}
            </p>
            <h1 className="mt-5 font-serif text-4xl leading-[1.1] sm:text-5xl lg:text-6xl">{t('home.heroTitle')}</h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">{t('home.heroSubtitle')}</p>

            <form onSubmit={submitSearch} className="mt-8 rounded-2xl bg-white/95 p-4 shadow-soft backdrop-blur sm:p-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block">
                  <span className="label flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5 text-gold-600" /> {t('common.checkIn')}
                  </span>
                  <input
                    type="date"
                    value={checkIn}
                    min={today}
                    onChange={(event) => {
                      setCheckIn(event.target.value);
                      if (event.target.value >= checkOut) setCheckOut(addDays(event.target.value, 1));
                    }}
                    className="input"
                    required
                  />
                </label>
                <label className="block">
                  <span className="label flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5 text-gold-600" /> {t('common.checkOut')}
                  </span>
                  <input type="date" value={checkOut} min={addDays(checkIn, 1)} onChange={(event) => setCheckOut(event.target.value)} className="input" required />
                </label>
                <label className="block">
                  <span className="label flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-gold-600" /> {t('common.guests')}
                  </span>
                  <select value={adults} onChange={(event) => setAdults(Number(event.target.value))} className="input">
                    {[1, 2, 3, 4, 5, 6].map((count) => (
                      <option key={count} value={count}>
                        {count} {count === 1 ? t('common.guest') : t('common.guests')}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-end">
                  <button type="submit" className="btn-gold w-full">
                    {t('home.checkAvailability')} <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
            </form>
          </div>
        </div>
      </section>

      <section className="section grid items-center gap-12 py-20 lg:grid-cols-2">
        <div className="relative">
          <img
            src={settings.logoUrl ? FALLBACK_ABOUT : FALLBACK_ABOUT}
            alt="LuxeStay interior"
            className="aspect-[4/5] w-full rounded-[2rem] object-cover shadow-soft"
            loading="lazy"
          />
          <div className="absolute -bottom-6 -right-4 hidden w-56 rounded-2xl border border-gold-100 bg-white p-5 shadow-soft sm:block lg:-right-8">
            <div className="flex items-center gap-1 text-gold">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star key={star} className="h-4 w-4 fill-current" />
              ))}
            </div>
            <p className="mt-2 font-serif text-3xl text-navy-900">{settings.starRating}-Star Hotel</p>
            <p className="mt-1 text-xs text-navy-400">{settings.city}, {settings.country}</p>
          </div>
        </div>
        <div>
          <SectionHeading eyebrow={t('home.welcomeEyebrow')} title={t('home.welcomeTitle')} subtitle={t('home.welcomeBody')} />
          <dl className="mt-8 grid grid-cols-3 gap-4">
            {[
              ['19', 'Rooms & suites'],
              ['24/7', 'Butler & front desk'],
              ['4.9', 'Guest rating'],
            ].map(([value, label]) => (
              <div key={label} className="rounded-2xl border border-navy-100 bg-white px-4 py-4 text-center shadow-sm">
                <dt className="font-serif text-2xl text-navy-900">{value}</dt>
                <dd className="mt-1 text-[11px] uppercase tracking-wide text-navy-400">{label}</dd>
              </div>
            ))}
          </dl>
          <Link to="/about" className="btn-primary mt-8">
            {t('nav.about')} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section className="bg-white py-20">
        <div className="section">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading eyebrow={t('home.featuredEyebrow')} title={t('home.featuredTitle')} subtitle={t('home.featuredSubtitle')} />
            <Link to="/rooms" className="btn-outline">
              {t('home.viewAllRooms')} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-10">
            {featured.isLoading ? (
              <div className="flex justify-center py-12"><Spinner /></div>
            ) : featured.isError ? (
              <p className="text-sm text-red-600">{t('common.error')}</p>
            ) : (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {(featured.data ?? []).map((room) => (
                  <RoomCard key={room.id} room={room} />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="section py-20">
        <SectionHeading
          eyebrow={t('home.amenitiesEyebrow')}
          title={t('home.amenitiesTitle')}
          subtitle={t('home.amenitiesSubtitle')}
          align="center"
        />
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {amenities.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="card p-6 transition hover:-translate-y-0.5 hover:shadow-soft">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-50 text-gold-600">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-serif text-xl text-navy-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-navy-500">{item.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="bg-navy-900 py-20 text-white">
        <div className="section">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="eyebrow text-gold">{t('home.reviewsEyebrow')}</p>
              <h2 className="mt-2 font-serif text-3xl leading-tight sm:text-4xl">{t('home.reviewsTitle')}</h2>
            </div>
            <Link to="/reviews" className="rounded-full border border-white/20 px-5 py-2.5 text-sm text-white/80 transition hover:border-gold hover:text-gold">
              {t('common.viewAll')}
            </Link>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {(reviews.data ?? []).map((review) => (
              <figure key={review.id} className="rounded-2xl border border-white/10 bg-white/5 p-6">
                <Stars rating={review.rating} />
                <blockquote className="mt-4 text-sm leading-relaxed text-white/80">
                  {review.title && <p className="mb-1 font-medium text-white">“{review.title}”</p>}
                  {review.comment}
                </blockquote>
                <figcaption className="mt-4 flex items-center justify-between text-xs text-white/50">
                  <span>{review.guestName} · {review.roomType.name}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="section py-20">
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-r from-navy-800 to-navy-900 px-6 py-14 text-center text-white shadow-soft sm:px-14">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-gold/20 blur-3xl" />
          <h2 className="font-serif text-3xl sm:text-4xl">{t('home.ctaTitle')}</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/75">{t('home.ctaBody')}</p>
          <Link to="/rooms" className="btn-gold mt-7">
            {t('home.ctaButton')} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
