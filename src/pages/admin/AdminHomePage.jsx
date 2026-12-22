import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import AppDashboardShell from '@/components/ui/app-dashboard-shell';
import { apiSource } from '@/components/ui/dashboard-data';
import { useApp } from '../../context/AppContext.jsx';

export default function AdminHomePage({ initialPage = 'Home' }) {
  const { authUser, logout } = useApp();
  const navigate = useNavigate();
  const source = useMemo(() => apiSource('/api/admin'), []);

  const handleSignOut = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  return (
    <AppDashboardShell
      key={authUser?.id || 'admin'}
      source={source}
      initialPage={initialPage}
      onOpenRoute={(route) => navigate(route)}
      onSignOut={handleSignOut}
    />
  );
}
