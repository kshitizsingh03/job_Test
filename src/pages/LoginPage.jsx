import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Component as ProSignInAnimation } from '@/components/ui/pro-sign-in-animation';
import { useApp } from '../context/AppContext.jsx';

export default function LoginPage() {
  const {
    loginWithPassword,
    registerWithPassword,
    completeGoogleLogin,
    googleClientId,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const urlError = new URLSearchParams(location.search).get('error') || '';

  const handleLogin = async ({ email, password, name, mode }) => {
    if (mode === 'signup') {
      await registerWithPassword({ email, password, name });
    } else {
      await loginWithPassword({ email, password });
    }
    navigate('/', { replace: true });
  };

  const handleGoogleSuccess = async (data) => {
    await completeGoogleLogin(data);
    navigate('/', { replace: true });
  };

  return (
    <ProSignInAnimation
      onLogin={handleLogin}
      onGoogleSuccess={handleGoogleSuccess}
      googleClientId={googleClientId}
      externalError={urlError}
      brandName="JobReady"
      subtitle="Sign in to launch your ATS resume, skill test & placement portal."
      footerTagline="JobReady Portal • SkillFlow Learning"
    />
  );
}
