import PasswordEntry from './PasswordEntry';
import React,{useState} from 'react';
import {BookOpen,BriefcaseBusiness,ArrowUpRight,GraduationCap,ArrowRight,LogOut} from 'lucide-react';
import LmsLoader from './LmsLoader';
import './student.css';
import './entry.css';

function Trail(){
  return <svg viewBox="0 0 440 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className="trail">
    <circle cx="284" cy="132" r="83" fill="#fff5cf"/>
    <circle cx="284" cy="132" r="105" stroke="#fff8dc" opacity=".55" fill="none"/>
    <path d="M0 217Q80 128 168 166T342 134T490 170V410H0" fill="#fff" opacity=".58"/>
    <path d="M0 175C114 185 129 255 252 197S380 163 455 180V410H0" fill="var(--accent)"/>
    <path d="M0 292Q96 191 218 247T450 198V400H0" fill="var(--lms-btn)"/>
    <path d="M0 247C100 259 114 338 295 289S383 240 450 260V400H0" fill="var(--lms-deep)"/>
    <path d="M0 351Q150 298 248 347T450 309V404H0" fill="#172035"/>
    <path d="M54 400C100 317 306 344 310 302S128 310 134 266S265 255 273 211Q274 201 289 190C263 207 275 227 203 236S95 252 98 278C101 325 298 284 274 306S39 340 0 384V400Z" fill="#fff6d9"/>
    <path d="M287 192V143l28 10-28 10" fill="var(--lms-deep)" stroke="var(--lms-deep)" strokeWidth="3"/>
    <g fill="none" stroke="#283042" strokeWidth="3" strokeLinecap="round" className="birds">
      <path d="M96 110q12-2 16 8q3-13 17-14M142 84q8 0 11 6q4-9 12-9M70 82q9 0 13 6q3-9 11-8"/>
    </g>
  </svg>;
}

function EntryFrame({children,style}){
  return <main className="stu stu-login" style={style}>
    <div className="login-frame">
      <aside className="login-art" aria-hidden="true">
        <span><GraduationCap/> Student portal</span>
        <strong>One lesson<br/>at a time.</strong><Trail/>
      </aside>
      <section className="login-inner">{children}</section>
    </div>
  </main>;
}

export default function Login({api,error,retry,enter,children}){
  const issue=new URLSearchParams(window.location.search).get('error');
  const message=issue||(error!=='login'&&error);
  if(!error&&!enter)return <LmsLoader/>;
  return <EntryFrame>
    <small>Student sign-in</small>
    <h1>Welcome back</h1>
    <p>{api.password?'Use the email registered with your institute.':'Use the Google account you shared with your institute.'}</p>
    {message&&<p role="alert">{message}</p>}
    {api.password&&<PasswordEntry signIn={api.password}/>}
    {enter?<button className="go" onClick={enter}>Open student demo <ArrowRight/></button>:
      <>{api.login&&<a href={api.login} className="google-entry">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22 12.2q0-1.1-.2-2H12v4h5.7c-.2 1.3-1 2.5-2.1 3.2l3.4 2.7c2-1.9 3-4.5 3-7.9Z"/><path fill="#34A853" d="M12 22.7q4.3 0 7-2.6l-3.4-2.7q-1.5 1.1-3.6 1.1a6.4 6.4 0 0 1-6-4.4L2.5 17a10.6 10.6 0 0 0 9.5 5.7Z"/><path fill="#FBBC05" d="M6 14a6 6 0 0 1 0-4L2.5 7.1a10.6 10.6 0 0 0 0 9.9Z"/><path fill="#EA4335" d="M12 5.6q2.5 0 4.2 1.6l3.1-3A10.6 10.6 0 0 0 2.5 7.1L6 10a6.4 6.4 0 0 1 6-4.4Z"/></svg>
        Continue with Google
      </a>}
      {error!=='login'&&<button className="retry-sign-in" onClick={retry}>Try again</button>}</>}
    {children&&<div className="login-links">{children}</div>}
  </EntryFrame>;
}

export function DashboardChoice({jobTier,email,openJob,openLMS,leave,notice,style}){
  const [busy,lock]=useState(false),[message,warn]=useState('');
  async function switchToJob(){
    lock(true);warn('');
    try{await openJob()}catch(e){warn(e.message)}finally{lock(false)}
  }
  return <EntryFrame style={style}>
    <small>Student portal</small>
    <h1>Choose your dashboard</h1><p>{email}</p>
    <div className="product-grid">
      <button disabled={busy} aria-label="Open LMS" onClick={openLMS}>
        <BookOpen/><span><b>LMS</b>Courses, notes and interviews</span><ArrowUpRight/>
      </button>
      <button disabled={busy} aria-label="Open Job Ready" onClick={switchToJob}>
        <BriefcaseBusiness/><span><b>Job Ready · {jobTier==='free'?'Free':'Paid'}</b>
          {busy?'Opening Job Ready…':'Résumés, ATS and job applications'}</span><ArrowUpRight/>
      </button>
    </div>
    {(message||notice)&&<p role="alert">{message||notice}</p>}
    <button className="choose-out" disabled={busy} onClick={leave}><LogOut/>Sign out</button>
  </EntryFrame>;
}
