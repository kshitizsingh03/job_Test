import React from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { SmokeLogin } from '@/components/ui/smoke-login';
import { useApp } from '../context/AppContext.jsx';

export default function LoginPage() {
  const {
    loginWithPassword,
    registerWithPassword,
    googleClientId,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const urlError = new URLSearchParams(location.search).get('error') || '';

  const handleSubmit = async ({ email, password, name, mode }) => {
    if (mode === 'signup') {
      await registerWithPassword({ email, password, name });
    } else {
      await loginWithPassword({ email, password });
    }
    navigate('/', { replace: true });
  };

  const handleProviderSignIn = async (provider) => {
    if (provider !== 'google') return;
    if (!googleClientId) {
      throw new Error('Google Sign-In is not configured yet (GOOGLE_CLIENT_ID missing on server).');
    }
    window.location.assign('/api/auth/google/start?portal=student');
  };

  return (
    <SmokeLogin
      brand="JobReady"
      headline="Build proof. Get shortlisted."
      tagline="Personal AI Mentor, Gap Report & 4-week placement roadmap."
      title="Welcome back"
      subtitle="Sign in to pick up where you left off."
      onSubmit={handleSubmit}
      onProviderSignIn={handleProviderSignIn}
      allowSignUpToggle
      showAppleProvider={false}
      googleLabel="Continue with Google"
      externalError={urlError}
      defaultTheme="dark"
      footer={
        <span>
          JobReady Portal • SkillFlow Learning &nbsp;·&nbsp;{' '}
          <Link to="/admin/login" className="underline underline-offset-4 hover:opacity-80">
            Admin Login
          </Link>
        </span>
      }
    />
  );
}
