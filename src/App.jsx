import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext.jsx';
import { PageTransition } from './components/ui/page-transition.tsx';
import LoginPage from './pages/LoginPage.jsx';
import { StudentShell, Home, Overview, Jobs, Resume, Profile } from './student/StudentSpace.jsx';
import { Welcome, JoinBatch, captureInvite } from './student/Welcome.jsx';
import ResumePage from './pages/ResumePage.jsx';
import MessagesPage from './pages/MessagesPage.jsx';
import PracticePage from './pages/PracticePage.jsx';
import UpgradePage from './pages/UpgradePage.jsx';
import AdminLoginPage from './pages/admin/AdminLoginPage.jsx';
import AdminShell from './components/admin/AdminShell.jsx';
import AdminHomePage from './pages/admin/AdminHomePage.jsx';
import AdminOnboardingPage from './pages/admin/AdminOnboardingPage.jsx';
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
  const [invite,setInvite] = React.useState(captureInvite);
  React.useEffect(()=>{
    const capture=()=>setInvite(captureInvite());
    window.addEventListener('hashchange',capture);
    return ()=>window.removeEventListener('hashchange',capture);
  },[]);
  if (!authLoading && authUser?.role==='student' && invite) {
    return <JoinBatch key={invite} token={invite} clear={()=>setInvite('')}/>;
  }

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
          <AdminWorkspaceGuard>
            <AdminHomePage initialPage="Products" />
          </AdminWorkspaceGuard>
        }
      />
      <Route
        path="/admin/announcements"
        element={
          <AdminWorkspaceGuard>
            <AdminHomePage initialPage="Products" />
          </AdminWorkspaceGuard>
        }
      />
      <Route
        path="/admin/posters"
        element={
          <AdminWorkspaceGuard>
            <AdminHomePage initialPage="Products" />
          </AdminWorkspaceGuard>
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
            <Welcome />
          ) : (
            <StudentShell>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/jobs" element={<Jobs />} />
                <Route path="/overview" element={<Overview />} />
                <Route path="/resume" element={<Resume />} />
                <Route path="/resume/editor" element={<ResumePage />} />
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/practice" element={<PracticePage />} />


                <Route path="/upgrade" element={<UpgradePage />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </StudentShell>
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
