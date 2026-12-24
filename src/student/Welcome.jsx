import {campus} from '../services/campus.js';
import {StudentLogo} from '../commerce/Panels.jsx';
import {useSteps} from '../useSteps.js';
import React,{useEffect,useRef,useState} from 'react';
import { ArrowRight, UploadCloud, Check, LogOut, MailCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext.jsx';
import { apiFetch } from '../services/apiClient.js';
import { importResumePdf } from '../services/resumeApi.js';
import { AIOrbAvatar } from '../components/ui/ai-orb-avatar.tsx';
import OnboardingGate from '../components/OnboardingGate.jsx';
import './student.css';

const inviteKey='jr.batch-invitation.'+campus;
export function captureInvite(){
  if(typeof window==='undefined')return '';
  const match=window.location.hash.match(/^#join=([0-9a-f]{64})$/);
  if(match){
    sessionStorage.setItem(inviteKey,match[1]);
    history.replaceState(history.state,'',location.pathname+location.search);
  }
  return sessionStorage.getItem(inviteKey)||'';
}
const post=(path,body)=>apiFetch('/api/student/'+path,{method:'POST',body:JSON.stringify(body)});

export function JoinBatch({token,clear}){
  const {authUser,logout,refreshStudentData}=useApp();
  const [result,set]=useState(null);
  const request=useRef(null);
  useEffect(()=>{
    let active=true;
    // One claim even with React Strict Mode's effect replay.
    request.current ??= post('invites/claim',{token});
    request.current.then(async row=>{
      await refreshStudentData();
      if(active){sessionStorage.removeItem(inviteKey);set(row);}
    }).catch(err=>{if(active)set({error:err.message})});
    return ()=>{active=false};
  },[token,refreshStudentData]);
  return <div className="student welcome"><section className="welcome-card">
    <MailCheck size={36}/><h1>{result?.batch?'Joined '+result.batch:result?.error?'Check your invitation':'Joining your batch…'}</h1>
    <p>{authUser.email}</p>{result?.error && <><p role="alert">{result.error}</p><button className="cta" onClick={logout}>Use a different account</button></>}
    {result && <button className="soft" onClick={()=>{sessionStorage.removeItem(inviteKey);clear()}}>{result.error?'Continue without joining':'Continue'} <ArrowRight/></button>}
  </section></div>
}

export function Orb({busy=false,front=false}){
  return <div className={'orbit'+(busy&&!front?' scanning':' facing')}><AIOrbAvatar size="lg" shape="circle" preset="ember"/></div>
}
export function Score({score}){
  return <div className="score-ring" aria-label={'ATS score '+(score??'unavailable')} style={{'--percent':(score??0)+'%'}}>
    <strong>{score??'—'}</strong><span>/ 100</span>
  </div>
}
const suggestions=['Software Engineer','Frontend Developer','Data Analyst','Product Designer','Backend Developer','Business Analyst'];
export function Welcome(){
  const {studentDashboard,authUser,logout,completeOnboarding}=useApp();
  const profile=studentDashboard?.profile;
  const {params,change,back}=useSteps();
  const [defaultStep]=useState(profile?.atsReport?'score':'upload');
  const [progress,setProgress]=useState('');
  const savedStep=params.get('welcome')||defaultStep;
  const setStep=value=>{
    if(['reading','saving','launch'].includes(value)){setProgress(value);return}
    setProgress('');
    if(value!==savedStep)change({welcome:value});
  };
  const [score,setScore]=useState(profile?.atsScore);
  const [roles,choose]=useState([]);
  const [custom,type]=useState('');
  const [error,fail]=useState('');
  const [manual,setManual]=useState(null);
  const [intake,read]=useState(profile?.intake);
  const navigate=useNavigate();
  const step=progress || (['score','aim'].includes(savedStep)&&!manual&&score==null?'upload':savedStep);
  const busy=Boolean(progress);
  async function upload(file){
    if(!file||busy)return;
    fail(''); setStep('reading');
    try{
      const result=await importResumePdf(file);
      setManual(null);read(result.intake);setScore(result.atsReport.score);setStep('score');
    }catch(err){fail(err.message);setStep('upload')}
  }
  function toggle(title){
    const role=title.trim();
    if(!role)return;
    const match=roles.find(r=>r.toLowerCase()===role.toLowerCase());
    if(match)choose(roles.filter(r=>r!==match));
    else if(roles.length<3)choose([...roles,role]);
    type('');
  }
  async function start(){
    if(roles.length<2||busy)return;
    fail('');setStep('saving');
    try {
      await post('onboarding/complete',{aimRole:roles[0],preferredRoles:roles,sourceMode:manual?'form':'resume',...(manual?{intake:manual}:{})});
      setStep('launch');
      if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)await new Promise(resolve=>setTimeout(resolve,930));
      navigate('/',{replace:true});
      await completeOnboarding();
    }catch(err){fail(err.message);setStep('aim')}
  }
  if(!studentDashboard)return <main className="student welcome"><section className="welcome-card">
    <h1>Connection interrupted</h1><p>We couldn’t check your saved progress.</p>
    <button className="cta" onClick={()=>window.location.reload()}>Try again</button>
    <button className="bare" onClick={logout}>Sign out</button>
  </section></main>;
  if(step==='manual')return <OnboardingGate onBack={()=>back('/')} onManual={data=>{setManual(data);read(data);setStep('aim')}}/>;
  const first=(intake?.personal?.name||authUser?.name||'there').split(' ')[0];
  const options=[...new Set([...roles,...(intake?.target?.role?[intake.target.role]:[]),...suggestions])];
  return <main className="student welcome">
    <header>{!busy&&step!==defaultStep?<button className="bare" onClick={()=>back('/')}>← Back</button>:<b className="wordmark"><StudentLogo branding={studentDashboard?.branding}/></b>}<button className="bare" disabled={busy} onClick={logout}><LogOut/>Sign out</button></header>
    <section className={'welcome-card'+(step==='score'?' score-popup':'')} aria-live="polite">
      <Orb busy={busy} front={step==='reading'||step==='upload'}/>
      {step==='upload' && <>
        <span className="eyebrow">01 / 02 · Resume check</span>
        <h1>Welcome, <em>{first}.</em></h1>
        <p>Upload your resume to see your ATS score and find out what to improve first.</p>
        <label className="drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();upload(e.dataTransfer.files[0])}}>
          <UploadCloud size={30}/><b>Drop a resume or choose a file</b><small>PDF · Up to 2 MB and 3 pages</small>
          <input aria-label="Resume PDF" type="file" accept=".pdf,application/pdf" onChange={e=>upload(e.target.files[0])}/>
        </label>
        <small>We use AI to extract your details and save them to your profile.</small>
        <button className="bare" onClick={()=>{fail('');setStep('manual')}}>I’ll enter my details manually</button>
      </>}
      {busy && <><h1>{step==='reading'?'Reading your resume…':step==='saving'?'Preparing your overview…':'You’re ready.'}</h1>
        <p>{step==='reading'?'Checking your skills, experience and formatting.':'Matching your experience to your target roles.'}</p><div className="scan-line" aria-hidden="true"><i/></div></>}
      {step==='score' && <div className="result-pop" role="dialog" aria-labelledby="score-title">
        <span className="eyebrow">Your estimated ATS score</span><Score score={score}/>
        <h1 id="score-title">{score<70?'Room to grow.':'A solid start.'}</h1>
        <p>{score<70?'Your resume needs a little work. We’ll help you strengthen it and find jobs that fit your goals.':'Let’s tailor your resume to the jobs you want and find your next opportunity.'}</p>
        <button className="cta" autoFocus onClick={()=>setStep('aim')}>Start <ArrowRight/></button>
        <button className="bare" onClick={()=>setStep('upload')}>Try another PDF</button>
      </div>}
      {step==='aim' && <>
        <span className="eyebrow">02 / 02 · Career goals</span>
        <h1>Which roles <em>interest you?</em></h1>
        <p>Choose 2 or 3 jobs. We’ll review your skills against the first one.</p>
        <div className="role-list">{options.map(r=><button key={r} className="soft" aria-pressed={roles.includes(r)} disabled={!roles.includes(r)&&roles.length===3} onClick={()=>toggle(r)}>
          {roles.includes(r)&&<Check/>}{r}
        </button>)}</div>
        <form className="flexline" onSubmit={e=>{e.preventDefault();toggle(custom)}}>
          <input className="field" placeholder="Another job title" aria-label="Another job title" maxLength={80} value={custom} onChange={e=>type(e.target.value)}/>
          <button className="soft" disabled={!custom.trim()||roles.length===3}>Add</button>
        </form>
        <button className="cta" onClick={start} disabled={roles.length<2}>Go to home <ArrowRight/></button>
      </>}
      {error && <p role="alert">{error}</p>}
    </section>
    {step==='launch' && <div className="takeoff"><Orb busy/></div>}
  </main>
}
