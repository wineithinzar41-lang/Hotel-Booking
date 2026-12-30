import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BedDouble, Users } from 'lucide-react';
import type { RoomTypePublic } from '../lib/types';
import { formatMoney } from '../lib/format';
import { Stars } from './ui';

export function RoomCard({ room, query }: { room: RoomTypePublic; query?: Record<string, string | number | undefined> }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const name = lang === 'mm' && room.nameMm ? room.nameMm : room.name;
  const description = lang === 'mm' && room.descriptionMm ? room.descriptionMm : room.descriptionEn;
  const image = room.images[0]?.url;
  const detailQuery = new URLSearchParams();
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') detailQuery.set(key, String(value));
    }
  }
  const queryString = detailQuery.toString();

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-soft">
      <Link to={`/rooms/${room.slug}${queryString ? `?${queryString}` : ''}`} className="relative block aspect-[4/3] overflow-hidden bg-navy-100">
        {image ? (
          <img
            src={image}
            alt={name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-navy-700 via-navy-800 to-navy-900 text-gold-200">
            <BedDouble className="h-12 w-12 opacity-70" />
          </div>
        )}
        {room.category && (
          <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-navy-700 backdrop-blur">
            {room.category}
          </span>
        )}
        {room.availableRooms !== null && room.availableRooms === 0 && (
          <span className="absolute inset-x-0 bottom-0 bg-navy-900/80 px-3 py-1.5 text-center text-xs font-medium text-white">
            {t('rooms.notAvailableForDates')}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-serif text-xl leading-snug text-navy-900">
            <Link to={`/rooms/${room.slug}${queryString ? `?${queryString}` : ''}`} className="hover:text-gold-600">
              {name}
            </Link>
          </h3>
          {room.rating.count > 0 && (
            <div className="flex shrink-0 items-center gap-1 text-xs font-medium text-navy-500">
              <Stars rating={room.rating.average ?? 0} size={12} />
              <span>{room.rating.average?.toFixed(1)}</span>
            </div>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-navy-400">
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5" /> {t('rooms.maxGuests', { count: room.maxGuests })}
          </span>
          <span className="inline-flex items-center gap-1">
            <BedDouble className="h-3.5 w-3.5" /> {room.bedType}
          </span>
          {room.sizeSqm && <span>{t('rooms.size', { size: room.sizeSqm })}</span>}
        </div>

        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-navy-500">{description}</p>

        <div className="mt-4 flex items-end justify-between gap-3 border-t border-navy-50 pt-4">
          <div>
            {room.price ? (
              <>
                <p className="text-[11px] uppercase tracking-wide text-navy-400">{t('booking.totalDue')}</p>
                <p className="font-serif text-2xl text-navy-900">{formatMoney(room.price.totalAmount)}</p>
                <p className="text-[11px] text-navy-400">
                  {room.price.nights} {t('common.nights')} · {t('rooms.from')} {formatMoney(room.basePrice)} {t('common.perNight')}
                </p>
              </>
            ) : (
              <>
                <p className="text-[11px] uppercase tracking-wide text-navy-400">{t('rooms.from')}</p>
                <p className="font-serif text-2xl text-navy-900">
                  {formatMoney(room.basePrice)} <span className="font-sans text-xs font-normal text-navy-400">{t('common.perNight')}</span>
                </p>
              </>
            )}
          </div>
          <Link to={`/rooms/${room.slug}${queryString ? `?${queryString}` : ''}`} className="btn-gold btn-sm shrink-0">
            {t('rooms.viewDetails')}
          </Link>
        </div>
      </div>
    </article>
  );
}
