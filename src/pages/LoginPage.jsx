import {campus,base} from '../services/campus.js';
import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useSteps } from '../useSteps.js';
import { SmokeLogin } from '@/components/ui/smoke-login';
import { useApp } from '../context/AppContext.jsx';

const StudentLogin=React.lazy(()=>import('../lms/Entry.jsx'));
const studentSignIn='/api/auth/google/start?portal=hub&campus='+encodeURIComponent(campus);

export default function LoginPage() {
  const {
    loginWithPassword,
    registerWithPassword,
    googleClientId,
  } = useApp();
  const navigate = useNavigate();
  const {params,change,close}=useSteps();
  const urlError = params.get('error') || '';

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
    window.location.assign(studentSignIn);
  };

  if(!params.has('password')&&!params.has('signup')){
    return <React.Suspense fallback={<p role="status">Opening student sign-in…</p>}>
      <StudentLogin api={{login:studentSignIn}} error="login">
        <a href={(base==='/'?'':base)+'/learn'}>LMS password login</a>
        {campus==='main'&&<Link to="/login?password=1">Sign in with password</Link>}
        <Link reloadDocument to="/admin/login">Admin login</Link>
      </StudentLogin>
    </React.Suspense>;
  }
  return (
    <SmokeLogin
      jobReadyFace
      formMode={params.has('signup')?'signup':'signin'}
      onModeChange={next=>next==='signup'?change({signup:1},false,'signup'):close('signup')}
      brand="JobReady"
      headline="Build proof. Get shortlisted."
      tagline="Check your resume, practise for interviews and explore openings for your batch."
      title="Welcome back"
      subtitle="Sign in to pick up where you left off."
      onSubmit={handleSubmit}
      onProviderSignIn={handleProviderSignIn}
      allowSignUpToggle={campus==='main'} googleOnly={campus!=='main'}
      showAppleProvider={false}
      googleLabel="Continue with Google"
      externalError={urlError}
      defaultTheme="dark"
      footer={
        <span>
          JobReady Portal • SkillFlow Learning &nbsp;·&nbsp;{' '}
          <Link reloadDocument to="/learn" className="underline underline-offset-4 hover:opacity-80">
            LMS Student Portal
          </Link>
          {' '}&nbsp;·&nbsp;{' '}
          <Link reloadDocument to="/admin/login" className="underline underline-offset-4 hover:opacity-80">
            Admin Login
          </Link>
        </span>
      }
    />
  );
}
