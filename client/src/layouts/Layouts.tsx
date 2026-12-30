import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  Globe,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Phone,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { api } from '../lib/api';
import { cn, initials } from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { usePublicSettings } from '../contexts/usePublicSettings';

function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { i18n } = useTranslation();
  const change = (lng: 'en' | 'mm') => {
    void i18n.changeLanguage(lng);
    window.localStorage.setItem('luxestay.lang', lng);
    document.documentElement.lang = lng;
  };
  const current = i18n.language === 'mm' ? 'mm' : 'en';
  return (
    <div className={cn('inline-flex items-center rounded-full border border-navy-100 bg-white/70 p-0.5 text-xs font-semibold', compact && 'scale-95')}>
      <button
        type="button"
        onClick={() => change('en')}
        className={cn('rounded-full px-2.5 py-1 transition', current === 'en' ? 'bg-navy text-white' : 'text-navy-500 hover:text-navy-900')}
        aria-pressed={current === 'en'}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => change('mm')}
        className={cn('rounded-full px-2.5 py-1 transition', current === 'mm' ? 'bg-navy text-white' : 'text-navy-500 hover:text-navy-900')}
        aria-pressed={current === 'mm'}
      >
        မြန်မာ
      </button>
    </div>
  );
}

function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="flex flex-col leading-none">
      <span className={cn('font-serif text-2xl tracking-wide', light ? 'text-white' : 'text-navy-900')}>
        Luxe<span className="text-gold">Stay</span>
      </span>
      <span className={cn('mt-1 text-[9px] font-medium uppercase tracking-[0.32em]', light ? 'text-white/60' : 'text-navy-400')}>
        Grand Yangon
      </span>
    </Link>
  );
}

function Navbar() {
  const { t } = useTranslation();
  const { user, logout, isStaff } = useAuth();
  const { settings } = usePublicSettings();
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  const { data: unread } = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: async () => (await api.get<{ items: unknown[]; unreadCount: number }>('/notifications/my', { unread: 'true', limit: 1 })).data,
    enabled: Boolean(user && user.userType === 'CUSTOMER'),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    setOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  const links = [
    { to: '/', label: t('nav.home'), end: true },
    { to: '/rooms', label: t('nav.rooms') },
    { to: '/about', label: t('nav.about') },
    { to: '/reviews', label: t('nav.reviews') },
    { to: '/contact', label: t('nav.contact') },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-navy-100/70 bg-ivory/90 backdrop-blur-md">
      <div className="hidden border-b border-navy-100/60 bg-navy-900 text-white lg:block">
        <div className="section flex h-9 items-center justify-between text-xs">
          <div className="flex items-center gap-5 text-white/75">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3 w-3 text-gold" /> {settings.phone}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3 w-3 text-gold" /> {settings.email}
            </span>
          </div>
          <div className="flex items-center gap-2 text-white/75">
            <Globe className="h-3 w-3 text-gold" />
            <div className="[&_button]:border-white/15 [&_button]:bg-transparent [&_button]:text-white/70 [&_button[aria-pressed=true]]:bg-gold [&_button[aria-pressed=true]]:text-navy-900">
              <LanguageToggle compact />
            </div>
          </div>
        </div>
      </div>

      <div className="section flex h-[74px] items-center justify-between gap-4">
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cn(
                  'rounded-full px-4 py-2 text-sm font-medium transition-colors',
                  isActive ? 'bg-white text-navy-900 shadow-sm' : 'text-navy-500 hover:text-navy-900',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {user ? (
            <>
              {isStaff ? (
                <Link to="/admin" className="btn-outline btn-sm">
                  <ShieldCheck className="h-4 w-4" /> {t('nav.admin')}
                </Link>
              ) : (
                <>
                  <Link to="/account/notifications" className="relative rounded-full p-2 text-navy-500 transition hover:bg-white hover:text-navy-900" aria-label={t('nav.notifications')}>
                    <Bell className="h-[18px] w-[18px]" />
                    {unread && unread.unreadCount > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-navy-900">
                        {unread.unreadCount > 9 ? '9+' : unread.unreadCount}
                      </span>
                    )}
                  </Link>
                  <Link to="/my-bookings" className="btn-outline btn-sm">
                    <CalendarDays className="h-4 w-4" /> {t('nav.myBookings')}
                  </Link>
                </>
              )}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-full border border-navy-100 bg-white py-1 pl-1 pr-2.5 text-sm text-navy-700 transition hover:border-gold"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy text-[11px] font-semibold text-gold">
                    {initials(user.firstName, user.lastName)}
                  </span>
                  <span className="max-w-[100px] truncate">{user.firstName}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-navy-400" />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-52 overflow-hidden rounded-xl border border-navy-100 bg-white py-1 shadow-soft">
                    <div className="border-b border-navy-50 px-4 py-2.5">
                      <p className="truncate text-sm font-medium text-navy-900">
                        {user.firstName} {user.lastName}
                      </p>
                      <p className="truncate text-xs text-navy-400">{user.email}</p>
                    </div>
                    <Link to="/my-bookings" className="flex items-center gap-2 px-4 py-2 text-sm text-navy-600 hover:bg-navy-50">
                      <CalendarDays className="h-4 w-4" /> {t('nav.myBookings')}
                    </Link>
                    <Link to="/account/profile" className="flex items-center gap-2 px-4 py-2 text-sm text-navy-600 hover:bg-navy-50">
                      <UserIcon className="h-4 w-4" /> {t('nav.profile')}
                    </Link>
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" /> {t('nav.logout')}
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost btn-sm">
                {t('nav.login')}
              </Link>
              <Link to="/register" className="btn-primary btn-sm">
                {t('nav.register')}
              </Link>
            </>
          )}
        </div>

        <button type="button" className="rounded-full p-2 text-navy-700 lg:hidden" onClick={() => setOpen((v) => !v)} aria-label={t('nav.menu')}>
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-navy-100 bg-ivory px-4 pb-6 pt-3 lg:hidden">
          <div className="flex flex-col">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  cn('rounded-xl px-4 py-3 text-sm font-medium', isActive ? 'bg-white text-navy-900 shadow-sm' : 'text-navy-600')
                }
              >
                {link.label}
              </NavLink>
            ))}
          </div>
          <div className="mt-4 space-y-2 border-t border-navy-100 pt-4">
            <LanguageToggle />
            {user ? (
              <>
                {isStaff ? (
                  <Link to="/admin" className="btn-primary w-full">
                    <ShieldCheck className="h-4 w-4" /> {t('nav.admin')}
                  </Link>
                ) : (
                  <>
                    <Link to="/my-bookings" className="btn-outline w-full">
                      {t('nav.myBookings')}
                    </Link>
                    <Link to="/account/notifications" className="btn-outline w-full">
                      {t('nav.notifications')}
                    </Link>
                    <Link to="/account/profile" className="btn-outline w-full">
                      {t('nav.profile')}
                    </Link>
                  </>
                )}
                <button type="button" onClick={() => void logout()} className="btn-ghost w-full text-red-600">
                  <LogOut className="h-4 w-4" /> {t('nav.logout')}
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-outline w-full">
                  {t('nav.login')}
                </Link>
                <Link to="/register" className="btn-primary w-full">
                  {t('nav.register')}
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

function Footer() {
  const { t } = useTranslation();
  const { settings } = usePublicSettings();
  const year = new Date().getFullYear();
  return (
    <footer className="mt-20 bg-navy-900 text-white">
      <div className="section grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-1">
          <Logo light />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/60">{t('footer.tagline')}</p>
        </div>
        <div>
          <h4 className="eyebrow text-gold">{t('footer.explore')}</h4>
          <ul className="mt-4 space-y-2.5 text-sm text-white/70">
            <li><Link to="/rooms" className="transition hover:text-gold">{t('nav.rooms')}</Link></li>
            <li><Link to="/about" className="transition hover:text-gold">{t('nav.about')}</Link></li>
            <li><Link to="/reviews" className="transition hover:text-gold">{t('nav.reviews')}</Link></li>
            <li><Link to="/contact" className="transition hover:text-gold">{t('nav.contact')}</Link></li>
            <li><Link to="/my-bookings" className="transition hover:text-gold">{t('nav.myBookings')}</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="eyebrow text-gold">{t('footer.contact')}</h4>
          <ul className="mt-4 space-y-3 text-sm text-white/70">
            <li className="flex gap-2.5"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> {settings.phone}</li>
            <li className="flex gap-2.5"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> {settings.email}</li>
            <li className="leading-relaxed">{settings.address}, {settings.city}, {settings.country}</li>
          </ul>
        </div>
        <div>
          <h4 className="eyebrow text-gold">{t('footer.newsletter')}</h4>
          <p className="mt-4 text-sm leading-relaxed text-white/70">{t('footer.newsletterText')}</p>
          <div className="mt-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm">
            <p className="text-white/50">{t('rooms.checkInOut')}</p>
            <p className="mt-1 text-white/85">
              {settings.checkInTime} — {settings.checkOutTime}
            </p>
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="section flex flex-col items-center justify-between gap-2 py-5 text-xs text-white/45 sm:flex-row">
          <span>© {year} {settings.name}. {t('footer.rights')}</span>
          <span>{settings.city}, {settings.country}</span>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout({ children }: { children?: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">{children ?? <Outlet />}</main>
      <Footer />
    </div>
  );
}

const adminNav = [
  { to: '/admin', label: 'Dashboard', permission: 'dashboard.view', icon: LayoutDashboard, end: true },
  { to: '/admin/bookings', label: 'Bookings', permission: 'bookings.view', icon: CalendarDays },
  { to: '/admin/room-types', label: 'Room types', permission: 'rooms.view', icon: BedIcon },
  { to: '/admin/rooms', label: 'Rooms', permission: 'rooms.view', icon: DoorIcon },
  { to: '/admin/customers', label: 'Customers', permission: 'customers.view', icon: UserIcon },
  { to: '/admin/payments', label: 'Payments', permission: 'payments.view', icon: CreditIcon },
  { to: '/admin/reports', label: 'Reports', permission: 'reports.view', icon: ChartIcon },
  { to: '/admin/staff', label: 'Staff', permission: 'staff.view', icon: UsersIcon },
  { to: '/admin/roles', label: 'Roles & permissions', permission: 'roles.manage', icon: ShieldCheck },
  { to: '/admin/settings', label: 'Hotel settings', permission: 'settings.manage', icon: SettingsIcon },
  { to: '/admin/audit-logs', label: 'Audit logs', permission: 'audit_logs.view', icon: ScrollIcon },
];

function IconBase({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
      {children}
    </svg>
  );
}
function BedIcon() {
  return <IconBase><path d="M2 11h20v7M2 18v-7m0 3h20M6 11V7h5v4" /></IconBase>;
}
function DoorIcon() {
  return <IconBase><path d="M4 21h16M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M14 12h.01" /></IconBase>;
}
function CreditIcon() {
  return <IconBase><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></IconBase>;
}
function ChartIcon() {
  return <IconBase><path d="M4 20V10m6 10V4m6 16v-7m4 7H2" /></IconBase>;
}
function UsersIcon() {
  return <IconBase><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></IconBase>;
}
function SettingsIcon() {
  return <IconBase><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></IconBase>;
}
function ScrollIcon() {
  return <IconBase><path d="M8 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h2zm0 5h8M6 12h10M6 16h7" /></IconBase>;
}

export function AdminLayout() {
  const { user, logout, hasPermission } = useAuth();
  const { settings } = usePublicSettings();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setSidebarOpen(false), [location.pathname]);

  const visible = adminNav.filter((item) => hasPermission(item.permission));

  return (
    <div className="min-h-screen bg-slate-50">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-navy-900 text-white transition-transform lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <Link to="/admin" className="flex flex-col leading-none">
            <span className="font-serif text-xl">Luxe<span className="text-gold">Stay</span></span>
            <span className="mt-1 text-[9px] uppercase tracking-[0.3em] text-white/50">Administration</span>
          </Link>
          <button type="button" className="rounded-lg p-1.5 text-white/60 lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          {visible.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                    isActive ? 'bg-gold text-navy-900' : 'text-white/65 hover:bg-white/5 hover:text-white',
                  )
                }
              >
                <Icon />
                {item.label}
              </NavLink>
            );
          })}
          {visible.length === 0 && <p className="px-3 text-sm text-white/50">No admin modules are available for your account.</p>}
        </nav>
        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-gold">
              {user ? initials(user.firstName, user.lastName) : ''}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user?.firstName} {user?.lastName}</p>
              <p className="truncate text-xs text-white/50">{user?.roles?.join(', ')}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Link to="/" className="flex-1 rounded-lg border border-white/15 px-3 py-1.5 text-center text-xs text-white/70 transition hover:border-gold hover:text-gold">
              View website
            </Link>
            <button type="button" onClick={() => void logout()} className="rounded-lg border border-white/15 p-1.5 text-white/70 transition hover:border-red-400 hover:text-red-300" aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {sidebarOpen && <div className="fixed inset-0 z-40 bg-navy-900/40 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button type="button" className="rounded-lg p-2 text-navy-700 hover:bg-slate-100 lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:block">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-600">{settings.name}</p>
              <p className="text-sm font-medium text-navy-900">Hotel management console</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm text-navy-500">
            <span className="hidden max-w-[180px] truncate md:inline">{user?.email}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {user?.roles?.[0] ?? 'Staff'}
            </span>
          </div>
        </header>
        <main className="px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

