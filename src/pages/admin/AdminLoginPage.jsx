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
      navigate('/admin', { replace: true });
    }
  }, [authUser, navigate]);

  const handleBackupSubmit = async ({ email, password }) => {
    await loginAdminBackup({ email, password });
    navigate('/admin', { replace: true });
  };

  const handleProviderSignIn = async (provider) => {
    if (provider !== 'google') return;
    if (!googleClientId) {
      throw new Error('Google Sign-In is not configured yet (GOOGLE_CLIENT_ID missing on server).');
    }
    window.location.assign('/api/auth/google/start?portal=admin');
  };

  return (
    <SmokeLogin
      brand="JobReady Admin"
      headline="Guide every batch with precision."
      tagline="Live readiness metrics, weekly progress & instant student alerts."
      title="Admin Portal"
      subtitle="Sign in with your approved Admin Google account or Super Admin backup password."
      onSubmit={handleBackupSubmit}
      onProviderSignIn={handleProviderSignIn}
      showAppleProvider={false}
      googleLabel="Continue with Google (Admin)"
      signUpHref="/login"
      externalError={urlError}
      defaultTheme="dark"
      footer={
        <span>
          Authorized admins &amp; super admin only &nbsp;·&nbsp;{' '}
          <Link to="/login" className="underline underline-offset-4 hover:opacity-80">
            Back to Student Login
          </Link>
        </span>
      }
    />
  );
}
