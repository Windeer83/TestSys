import { useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { hasAdminAccess } from '../utils/adminGuard';

export default function AdminGate() {
  const navigate = useNavigate();
  const allowed = hasAdminAccess();

  useEffect(() => {
    if (!allowed) navigate('/admin-login', { replace: true });
  }, [allowed, navigate]);

  if (!allowed) return <Navigate to="/admin-login" replace />;
  return <Navigate to="/admin" replace />;
}
