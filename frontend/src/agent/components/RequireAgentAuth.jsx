import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAgentStore } from '../store/useAgentStore';
import { Skeleton } from '../ui/misc';

export default function RequireAgentAuth() {
  const { user, authChecked, checkAuth } = useAgentStore();
  const location = useLocation();

  useEffect(() => {
    if (!authChecked) {
      checkAuth();
    }
  }, [authChecked, checkAuth]);

  if (!authChecked) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/suduq-project/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
