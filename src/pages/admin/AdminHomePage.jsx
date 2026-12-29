import React, { useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import LmsLoader from '../../lms/LmsLoader';
import { ProductSwitch } from '../../lms/ProductSwitch';
const LiveLms=React.lazy(()=>import('../../lms/Live'));
import AppDashboardShell from '@/components/ui/app-dashboard-shell';
import { apiSource } from '@/components/ui/dashboard-data';
import { useApp } from '../../context/AppContext.jsx';

export default function AdminHomePage({ initialPage = 'Home' }) {
  const { authUser, logout } = useApp();
  const navigate = useNavigate();
  const {pathname}=useLocation();
  const onlyLearning=authUser?.products?.includes('LMS')&&!authUser.products.includes('Job Ready');
  const lms=onlyLearning||/^\/admin\/lms\/?$/.test(pathname);
  const source = useMemo(() => apiSource('/api/admin'), []);

  const handleSignOut = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  return (<>
    <ProductSwitch/>
    {lms ? <React.Suspense fallback={<LmsLoader label="Opening LMS"/>}>
      <LiveLms account={onlyLearning&&pathname.split('/')[2]} key={authUser?.id} signOut={handleSignOut}/>
    </React.Suspense> :
    <AppDashboardShell
      key={authUser?.id || 'admin'}
      source={source}
      initialPage={initialPage}
      onOpenRoute={(route) => navigate(route)}
      onSignOut={handleSignOut}
    />}
  </>);
}
