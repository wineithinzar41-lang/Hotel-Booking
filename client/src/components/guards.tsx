import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PageLoader } from './ui';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory">
        <PageLoader />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  return <>{children}</>;
}

export function RequireStaff({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory">
        <PageLoader />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  if (user.userType !== 'STAFF') return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function AccessDenied({ permission }: { permission?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-navy-100 bg-white px-6 py-16 text-center shadow-card">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
        <ShieldAlert className="h-6 w-6" />
      </span>
      <h2 className="mt-4 font-serif text-2xl text-navy-900">You don't have access to this page</h2>
      <p className="mt-2 max-w-md text-sm text-navy-500">
        {permission ? (
          <>
            Your role needs the <code className="rounded bg-navy-50 px-1.5 py-0.5 text-xs text-navy-700">{permission}</code> permission to view this content.
          </>
        ) : (
          'Your account does not have permission to view this content.'
        )}{' '}
        Ask the hotel owner or a manager if you need access.
      </p>
      <Link to="/admin" className="btn-outline mt-5">
        Back to dashboard
      </Link>
    </div>
  );
}

export function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const { hasPermission } = useAuth();
  if (!hasPermission(permission)) return <AccessDenied permission={permission} />;
  return <>{children}</>;
}
