import React,{useState} from 'react';
import {BookOpen,BriefcaseBusiness,ArrowRight,ChevronRight} from 'lucide-react';
import {AIOrbAvatar} from '../components/ui/ai-orb-avatar';
import '../components/ui/features.css';
import './student.css';
import './entry.css';

export function Orbit({thinking=false}){
  return <div className="stu-orbit" aria-hidden="true">
    <i/><i/><AIOrbAvatar size="lg" thinking={thinking}/>
  </div>;
}

export default function Login({api,error,retry,enter,children}){
  const issue=new URLSearchParams(window.location.search).get('error');
  const waiting=!error&&!enter;
  return <main className="stu stu-login">
    <Orbit thinking={waiting}/>
    <section>
      <small>STUDENT PORTAL</small>
      <h1>{waiting?'Opening your courses…':'Welcome back'}</h1>
      {!waiting&&<>
        <p>{enter?'Preview a student with both memberships.':'Use the Google account registered with your institute.'}</p>
        {(issue||error!=='login'&&error)&&<p role="alert">{issue||error}</p>}
        {enter?<button className="go" onClick={enter}>Open student demo <ArrowRight/></button>:
          <>{api.login&&<a href={api.login} className="go">Continue with Google <ArrowRight/></a>}
          {error!=='login'&&<button onClick={retry}>Try again</button>}</>}
        {children&&<div className="login-links">{children}</div>}
      </>}
    </section>
  </main>;
}

export function DashboardChoice({jobTier,email,openJob,openLMS,leave,notice}){
  const [busy,lock]=useState(false),[message,warn]=useState('');
  async function switchToJob(){
    lock(true);warn('');
    try{await openJob()}catch(e){warn(e.message)}finally{lock(false)}
  }
  return <main className="stu stu-login">
    <Orbit thinking={busy}/>
    <section className="choose-product">
      <small>STUDENT PORTAL</small><h1>Choose your dashboard</h1><p>{email}</p>
      <div className="product-grid">
        <button disabled={busy} aria-label="Open LMS" onClick={openLMS}><BookOpen/>
          <span><b>LMS</b>Courses, notes and interviews</span><ChevronRight/></button>
        <button disabled={busy} aria-label="Open Job Ready" onClick={switchToJob}><BriefcaseBusiness/>
          <span><b>Job Ready · {jobTier==='free'?'Free':'Paid'}</b>{jobTier==='free'?'Free Starter · Résumés, ATS and jobs':'Jobs, résumés and preparation'}</span><ChevronRight/></button>
      </div>
      {(message||notice)&&<p role="alert">{message||notice}</p>}
      <button className="choose-out" disabled={busy} onClick={leave}>Sign out</button>
    </section>
  </main>;
}
