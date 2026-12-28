import {campus} from '../../services/campus.js';
import React, { useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { SmokeLogin } from '@/components/ui/smoke-login';
import { useApp } from '../../context/AppContext.jsx';

export default function AdminLoginPage() {
  const {
    authUser,
    googleClientId,
    loginAdminBackup,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const urlError = new URLSearchParams(location.search).get('error') || '';

  useEffect(() => {
    if (authUser && (authUser.role === 'admin' || authUser.role === 'super_admin')) {
      navigate('/enter', { replace: true });
    }
  }, [authUser, navigate]);

  const handleBackupSubmit = async ({ email, password }) => {
    await loginAdminBackup({ email, password });
    navigate('/enter', { replace: true });
  };

  const handleProviderSignIn = async (provider) => {
    if (provider !== 'google') return;
    if (!googleClientId) {
      throw new Error('Google Sign-In is not configured yet (GOOGLE_CLIENT_ID missing on server).');
    }
    window.location.assign('/api/auth/google/start?portal=admin&campus='+campus);
  };

  return (
    <SmokeLogin
      brand="Admin workspace"
      headline="Guide every batch with precision."
      tagline="Manage your learners, resources and memberships."
      title="Admin Portal"
      subtitle="Continue with your approved Google account."
      onSubmit={handleBackupSubmit}
      onProviderSignIn={handleProviderSignIn}
      showAppleProvider={false}
      googleLabel="Continue with Google (Admin)"
      googleOnly={campus!=="main"}
      externalError={urlError}
      defaultTheme="dark"
      footer={
        <span>
          Authorized admins &amp; super admin only &nbsp;·&nbsp;{' '}
          {campus==="main"&&<a href="/saas">Owner portal · </a>}
          <Link reloadDocument to="/login" className="underline underline-offset-4 hover:opacity-80">
            Back to Student Login
          </Link>
        </span>
      }
    />
  );
}
