import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { Role } from '@ayt/shared';
import { useAuth } from './AuthProvider';

export function RequireRole({ role, children }: { role?: Role; children: ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <p className="muted center">Yükleniyor…</p>;
  if (!user) return <Navigate to="/giris" replace state={{ from: loc.pathname }} />;
  if (role === 'admin' && user.role !== 'admin') return <p className="notice">Bu sayfayı görme yetkiniz yok.</p>;
  return <>{children}</>;
}
