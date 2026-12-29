import {base,campus} from './services/campus.js';
import {Entrance,Owner} from './commerce/Owner.jsx';
import React from 'react';
import {ConfirmActions} from './components/ui/ConfirmAction.jsx';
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
import AdminHomePage from './pages/admin/AdminHomePage.jsx';

import LmsLoader from './lms/LmsLoader';

const LearningPortal=React.lazy(()=>import('./lms/LearningPortal.jsx'));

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
  if(authUser.products?.includes('LMS')&&!authUser.products.includes('Job Ready')){
    const path=window.location.pathname;
    if(!/\/admin\/(lms|profile|payments)\/?$/.test(path)&&!path.endsWith('/enter'))return <Navigate to="/admin/lms" replace/>;
  }
  return children;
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
        Loading workspace…
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/enter" element={<AdminWorkspaceGuard><Entrance/></AdminWorkspaceGuard>}/>
      <Route path="/saas" element={authUser?.owner?<Owner/>:<main className="min-h-screen grid place-content-center text-center gap-5"><h1 className="text-3xl font-semibold">Owner portal</h1>
        <p>{new URLSearchParams(location.search).get('error')}</p>
        <a className="bg-black text-white p-4 rounded-xl" href="/api/auth/google/start?portal=owner&campus=main">Continue with Google</a></main>}/>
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

      <Route path="/admin/*" element={
        <AdminWorkspaceGuard>{authUser?.ownerOnly?<Navigate to="/saas" replace/>:<AdminHomePage />}</AdminWorkspaceGuard>
      } />

      <Route
        path="*"
        element={
          !authUser ? (
            <LoginPage />
          ) : authUser.role === 'admin' || authUser.role === 'super_admin' ? (
            <Navigate to={authUser.owner?"/enter":"/admin"} replace />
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
  // Standalone entry. LMS-only sessions skip Job Ready onboarding and dashboard requests.
  if(campus==='main'&&/^\/c\/main\/learn\/?$/.test(window.location.pathname)){
    window.location.replace('/learn'+window.location.search);
    return null;
  }
  const learn=(base==='/'?'':base)+'/learn';
  React.useEffect(()=>{
    if([learn,learn+'/'].includes(window.location.pathname))document.title='Student portal';
    else if(!/\/(admin|enter|saas)(?:\/|$)/.test(window.location.pathname))document.title='JobReady by SkillFlow Learning';
  },[learn]);
  if([learn,learn+'/'].includes(window.location.pathname)){
    return <React.Suspense fallback={<LmsLoader/>}><LearningPortal/></React.Suspense>;
  }
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <BrowserRouter basename={base}>
          <ConfirmActions><AppRoutes /></ConfirmActions>
        </BrowserRouter>
      </AppProvider>
    </MotionConfig>
  );
}
