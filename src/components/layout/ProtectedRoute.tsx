import { Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import type { AccountRole } from '../../types/database';

interface ProtectedRouteProps {
  allowedRoles: AccountRole[];
  children: ReactNode;
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { currentUser, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-medium text-slate-700 shadow-xs">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          Đang xác thực phiên đăng nhập...
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(currentUser.account_role)) {
    const fallback = currentUser.account_role === 'ADMIN' ? '/admin' : '/employee';
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
}
