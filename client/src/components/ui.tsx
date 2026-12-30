import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, Loader2, Star } from 'lucide-react';
import { cn } from '../lib/format';

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-5 w-5 animate-spin text-gold-600', className)} />;
}

export function PageLoader({ label }: { label?: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-sm text-navy-400">
      <Spinner className="h-7 w-7" />
      <span>{label ?? t('common.loading')}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-2xl border border-red-100 bg-red-50/60 px-5 py-8 text-center">
      <p className="text-sm font-medium text-red-800">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-outline btn-sm mt-4">
          {t('common.tryAgain')}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-navy-200 bg-white/60 px-6 py-14 text-center">
      <p className="font-serif text-xl text-navy-800">{title}</p>
      {description && <p className="mx-auto mt-2 max-w-md text-sm text-navy-400">{description}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

const badgeTones: Record<string, string> = {
  PENDING: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  CONFIRMED: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
  CHECKED_IN: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
  CHECKED_OUT: 'bg-navy-100 text-navy-700 ring-1 ring-navy-200',
  CANCELLED: 'bg-red-50 text-red-700 ring-1 ring-red-200',
  NO_SHOW: 'bg-orange-50 text-orange-800 ring-1 ring-orange-200',
  UNPAID: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
  PAID: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
  FAILED: 'bg-red-50 text-red-700 ring-1 ring-red-200',
  REFUNDED: 'bg-violet-50 text-violet-800 ring-1 ring-violet-200',
  PARTIALLY_REFUNDED: 'bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200',
  AVAILABLE: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
  MAINTENANCE: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
  CLEANING: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
  OUT_OF_ORDER: 'bg-red-50 text-red-700 ring-1 ring-red-200',
  ACTIVE: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
  INACTIVE: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const { t } = useTranslation();
  return (
    <span className={cn('badge', badgeTones[status] ?? 'bg-navy-50 text-navy-600 ring-1 ring-navy-200', className)}>
      {t(`statuses.${status}`, { defaultValue: status.replace(/_/g, ' ') })}
    </span>
  );
}

export function Stars({ rating, size = 14, className }: { rating: number; size?: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} aria-label={`${rating} / 5`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          style={{ width: size, height: size }}
          className={value <= Math.round(rating) ? 'fill-gold text-gold' : 'text-navy-200'}
        />
      ))}
    </span>
  );
}

export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) {
  const { t } = useTranslation();
  if (totalPages <= 1) return null;
  return (
    <div className="mt-6 flex items-center justify-between gap-3 text-sm text-navy-500">
      <span>
        {t('common.page')} {page} {t('common.of')} {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={t('common.previousPage')}
          className="btn-outline btn-sm"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label={t('common.nextPage')}
          className="btn-outline btn-sm"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  align = 'left',
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  align?: 'left' | 'center';
}) {
  return (
    <div className={cn('max-w-2xl', align === 'center' && 'mx-auto text-center')}>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 className="mt-2 font-serif text-3xl leading-tight text-navy-900 sm:text-4xl">{title}</h2>
      {subtitle && <p className="mt-3 text-[15px] leading-relaxed text-navy-500">{subtitle}</p>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-navy-900/50 p-4 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        className={cn('my-8 w-full rounded-2xl border border-navy-100 bg-white shadow-soft', wide ? 'max-w-3xl' : 'max-w-lg')}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between gap-4 border-b border-navy-50 px-5 py-4">
          <h3 className="font-serif text-xl text-navy-900">{title}</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-navy-400 transition hover:bg-navy-50 hover:text-navy-700" aria-label="Close">
            ✕
          </button>
        </div>
        <div className="px-5 py-5">{children}</div>
      </div>
    </div>
  );
}
