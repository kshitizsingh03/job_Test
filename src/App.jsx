import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext.jsx';
import BrandShell from './components/BrandShell.jsx';
import OnboardingGate from './components/OnboardingGate.jsx';
import LoginPage from './pages/LoginPage.jsx';
import HomePage from './pages/HomePage.jsx';
import JobsPage from './pages/JobsPage.jsx';
import ResumePage from './pages/ResumePage.jsx';
import MessagesPage from './pages/MessagesPage.jsx';
import PracticePage from './pages/PracticePage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';

function AppRoutes() {
  const { authUser, onboardingDone } = useApp();

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="*"
        element={
          !authUser ? (
            <LoginPage />
          ) : !onboardingDone ? (
            <OnboardingGate />
          ) : (
            <BrandShell>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/jobs" element={<JobsPage />} />
                <Route path="/resume" element={<ResumePage />} />
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/practice" element={<PracticePage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrandShell>
          )
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  );
}
