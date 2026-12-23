import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext.jsx';
import BrandShell from './components/BrandShell.jsx';
import OnboardingGate from './components/OnboardingGate.jsx';
import { PageTransition } from './components/ui/page-transition.tsx';
import LoginPage from './pages/LoginPage.jsx';
import HomePage from './pages/HomePage.jsx';
import JobsPage from './pages/JobsPage.jsx';
import ResumePage from './pages/ResumePage.jsx';
import MessagesPage from './pages/MessagesPage.jsx';
import PracticePage from './pages/PracticePage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import MentorPage from './pages/MentorPage.jsx';
import UpgradePage from './pages/UpgradePage.jsx';
import AdminLoginPage from './pages/admin/AdminLoginPage.jsx';
import AdminShell from './components/admin/AdminShell.jsx';
import AdminHomePage from './pages/admin/AdminHomePage.jsx';
import AdminOnboardingPage from './pages/admin/AdminOnboardingPage.jsx';
import AdminJobsPage from './pages/admin/AdminJobsPage.jsx';
import AdminPostersPage from './pages/admin/AdminPostersPage.jsx';
import AdminSettingsPage from './pages/admin/AdminSettingsPage.jsx';

function AdminWorkspaceGuard({ children }) {
  const { authUser, authLoading } = useApp();
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-xs text-[#65676B]">
        <Loader2 className="w-4 h-4 animate-spin mr-2" />
        Checking admin session...
      </div>
    );
  }
  if (!authUser || (authUser.role !== 'admin' && authUser.role !== 'super_admin')) {
    return <Navigate to="/admin/login" replace />;
  }
  return children;
}

function AdminGuard({ children }) {
  const { authUser, authLoading } = useApp();
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-xs text-[#65676B]">
        <Loader2 className="w-4 h-4 animate-spin mr-2" />
        Checking admin session...
      </div>
    );
  }
  if (!authUser || (authUser.role !== 'admin' && authUser.role !== 'super_admin')) {
    return <Navigate to="/admin/login" replace />;
  }
  return <AdminShell>{children}</AdminShell>;
}

function AppRoutes() {
  const { authUser, authLoading, onboardingDone } = useApp();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-xs text-[#65676B]">
        <Loader2 className="w-4 h-4 animate-spin mr-2" />
        Loading JobReady...
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PageTransition transitionKey={location.pathname} yOffset={6}>
            <LoginPage />
          </PageTransition>
        }
      />
      <Route
        path="/admin/login"
        element={
          <PageTransition transitionKey={location.pathname} yOffset={6}>
            <AdminLoginPage />
          </PageTransition>
        }
      />

      <Route
        path="/admin"
        element={
          <AdminWorkspaceGuard>
            <AdminHomePage initialPage="Home" />
          </AdminWorkspaceGuard>
        }
      />
      <Route
        path="/admin/students"
        element={
          <AdminWorkspaceGuard>
            <AdminHomePage initialPage="Users" />
          </AdminWorkspaceGuard>
        }
      />
      <Route
        path="/admin/onboarding"
        element={
          <AdminGuard>
            <AdminOnboardingPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin/jobs"
        element={
          <AdminGuard>
            <AdminJobsPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin/announcements"
        element={
          <AdminGuard>
            <AdminPostersPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin/posters"
        element={
          <AdminGuard>
            <AdminPostersPage />
          </AdminGuard>
        }
      />
      <Route
        path="/admin/settings"
        element={
          <AdminWorkspaceGuard>
            <AdminHomePage initialPage="Settings" />
          </AdminWorkspaceGuard>
        }
      />
      <Route
        path="/admin/admins"
        element={
          <AdminGuard>
            <AdminSettingsPage />
          </AdminGuard>
        }
      />

      <Route
        path="*"
        element={
          !authUser ? (
            <LoginPage />
          ) : authUser.role === 'admin' || authUser.role === 'super_admin' ? (
            <Navigate to="/admin" replace />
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
                <Route path="/assistant" element={<MentorPage />} />
                <Route path="/mentor" element={<MentorPage />} />
                <Route path="/upgrade" element={<UpgradePage />} />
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
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AppProvider>
    </MotionConfig>
  );
}
