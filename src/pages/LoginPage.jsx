import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Component as ProSignInAnimation } from '@/components/ui/pro-sign-in-animation';
import { useApp } from '../context/AppContext.jsx';

export default function LoginPage() {
  const { loginDummy } = useApp();
  const navigate = useNavigate();

  const handleLogin = ({ email, name, provider, mode }) => {
    loginDummy({ email, name, provider, mode });
    navigate('/', { replace: true });
  };

  return (
    <ProSignInAnimation
      onLogin={handleLogin}
      brandName="JobReady"
      subtitle="Sign in to launch your ATS resume & placement portal."
      footerTagline="JobReady Portal • Dummy sign-in for local demo"
    />
  );
}
