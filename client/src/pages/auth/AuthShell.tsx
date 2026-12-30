import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

const SIDE_IMAGE =
  'https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1400&q=80';

export function AuthShell({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="grid min-h-[calc(100vh-110px)] bg-ivory lg:grid-cols-[1fr_0.9fr]">
      <div className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="mt-2 font-serif text-3xl text-navy-900 sm:text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 text-sm leading-relaxed text-navy-500">{subtitle}</p>}
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-6 text-center text-sm text-navy-500">{footer}</div>}
          <p className="mt-8 text-center text-xs text-navy-400">
            <Link to="/" className="hover:text-gold-700">← Back to LuxeStay</Link>
          </p>
        </div>
      </div>
      <div className="relative hidden overflow-hidden lg:block">
        <img src={SIDE_IMAGE} alt="LuxeStay pool" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-900/80 via-navy-900/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-10 text-white">
          <p className="eyebrow text-gold">LuxeStay Grand Yangon</p>
          <p className="mt-3 max-w-sm font-serif text-3xl leading-snug">“Every detail considered, every moment unhurried.”</p>
          <p className="mt-3 text-sm text-white/60">Riverside elegance in the heart of Yangon.</p>
        </div>
      </div>
    </div>
  );
}
