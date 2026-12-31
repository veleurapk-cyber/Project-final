import { useEffect } from 'react';
import { useLocation, Navigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { Loader2 } from 'lucide-react';

export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, loading, init } = useAuth();
  const location = useLocation();

  useEffect(() => {
    init();
  }, [init]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Loader2 className="h-6 w-6 animate-spin text-black/60" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }
  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-white px-6 text-center">
        <p className="text-lg font-semibold">Access denied</p>
        <p className="max-w-sm text-sm text-black/60">
          This account does not have owner permissions. Sign in with the owner account.
        </p>
        <button className="v-btn-primary mt-2" onClick={() => useAuth.getState().signOut()}>
          Sign out
        </button>
      </div>
    );
  }
  return <>{children}</>;
}
