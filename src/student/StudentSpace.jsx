import {useSteps} from '../useSteps.js';
import React,{useState,useEffect} from 'react';
import {NavLink,Link,useLocation,useNavigate} from 'react-router-dom';
import {ArrowRight,ArrowUpRight,Bell,BookOpen,BriefcaseBusiness,Check,ChevronRight,CircleUserRound,
  FileText,GraduationCap,House,Layers3,LogOut,MapPin,Mic2,Printer,RefreshCw,Search,Settings2,Target,UploadCloud,X} from 'lucide-react';
import {useApp} from '../context/AppContext.jsx';
import {apiFetch} from '../services/apiClient.js';
import {importResumePdf,generateResumeWithAI} from '../services/resumeApi.js';
import ResumePreview from '../components/resume/ResumePreview.jsx';
import PaywallModal from '../components/resume/PaywallModal.jsx';
import {Orb,Score} from './Welcome.jsx';

const menu=[
  ['/',House,'Home'],['/overview',Layers3,'Overview'],['/jobs',BriefcaseBusiness,'Jobs'],
  ['/resume',FileText,'ATS score'],['/practice',Mic2,'Mock practice'],['/profile',CircleUserRound,'Profile']
];
function useInfo(){
  const app=useApp();
  const dash=app.studentDashboard||{};
  const profile=dash.profile||{};
  const user=dash.user||app.authUser||{};
  const roles=profile.preferredRoles?.length?profile.preferredRoles:[profile.careerAim].filter(Boolean);
  return {...app,user,profile,roles,gap:dash.gapReport||{},intake:profile.intake||{},score:profile.atsScore};
}
function Head({tag,title,children}){
  return <div className="page-head"><div><span className="eyebrow">{tag}</span><h1>{title}</h1></div>{children}</div>
}
function Empty({title,children}){
  return <div className="paper empty-state"><BookOpen/><h3>{title}</h3>{children}</div>
}
export function StudentShell({children}){
  const {user,score,logout,notifications,markNotificationRead,markAllNotificationsRead,subscription,
    paywallState,closeUpgradeModal,refreshStudentData,studentDashboard,toasts,dismissToast}=useInfo();
  const {params,change,close,back,location:{pathname}}=useSteps();
  const open=params.has('inbox');
  const show=value=>value?change({inbox:1},false,'inbox'):open&&close('inbox');
  const navigate=useNavigate();
  const initials=user.name?.split(/\s+/).slice(0,2).map(n=>n[0]).join('')||'JR';
  useEffect(()=>{
    window.scrollTo(0,0);
    const onKey=e=>{if(e.key==='Escape'&&open)show(false)};
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[pathname,open]);
  return <div className="student campus">
    <aside className="campus-nav">
      <Link to="/" className="wordmark"><i>J</i> Job Ready</Link>
      <span className="eyebrow">Student workspace</span>
      <nav>{menu.map(([to,Icon,text])=><NavLink key={to} to={to}><Icon/>{text}</NavLink>)}</nav>
      <div className="plan"><small>{user.batch||'Your campus'}</small>
        <Link to="/upgrade">{subscription.planName||'My plan'} <ArrowUpRight/></Link>
      </div>
      <button className="bare" onClick={logout}><LogOut/>Sign out</button>
    </aside>
    <div className="campus-body">
      <header className="topline">
        <Link to="/" className="wordmark compact"><i>J</i></Link>
        <Link to="/profile" className="identity"><i>{initials}</i><b>{user.name}</b></Link>
        <Link to="/resume" className="tiny-score">ATS <b>{score??'—'}</b> / 100</Link>
        <button className="bell" aria-expanded={open} aria-label="Notifications" onClick={()=>show(!open)}><Bell/>{notifications.some(n=>n.unread)&&<i/>}</button>
        {open && <div className="paper inbox">
          <div className="split"><h3>Notifications</h3><button className="bare" onClick={markAllNotificationsRead}>Mark all read</button></div>
          {notifications.length===0&&<p>No notifications yet.</p>}
          {notifications.map(n=><button key={n.id} className="notice" data-unread={n.unread} onClick={()=>{
            markNotificationRead(n.id);navigate(/^\/(?!\/)/.test(n.route)?n.route:'/');
          }}><b>{n.title}</b><small>{n.detail}</small><small>{n.time}</small></button>)}
        </div>}
      </header>
      <main className="campus-main" key={pathname}>
        {(pathname!=='/'||params.size>0)&&<button className="bare jr-student-back" onClick={()=>back(pathname==='/resume/editor'?'/resume':'/')}><ArrowRight style={{transform:'rotate(180deg)'}}/>Back</button>}
        {studentDashboard?children:<Empty title="We couldn’t load your workspace."><button className="soft" onClick={refreshStudentData}>Retry</button></Empty>}
      </main>
      <div className="student-toasts" aria-live="polite">{toasts.map(t=><button key={t.id} onClick={()=>dismissToast(t.id)}>{t.message||t.text}<X size={14}/></button>)}</div>
    </div>
    <PaywallModal open={paywallState?.open} reason={paywallState?.reason} defaultPlanId={paywallState?.defaultPlanId} onClose={closeUpgradeModal}/>
  </div>
}

function Summit(){
  return <svg className="summit" viewBox="0 0 470 240" fill="none" aria-hidden="true">
    <circle cx="321" cy="113" r="76" fill="#ffbc82"/>
    {[90,109,128].map(r=><circle key={r} cx="321" cy="113" r={r} stroke="#f9eddb" opacity=".16"/>)}
    <path d="M0 240Q80 210 128 158T242 155T377 122T470 88V240" fill="#38685d"/>
    <path d="M83 240Q167 199 223 180Q329 142 346 105L470 212V240" fill="#719484"/>
    <path d="M346 105L352 157L420 240H470V179L404 156Z" fill="#23483e"/>
    <path d="M0 240Q85 165 192 200T361 200T470 166V240" fill="#183932"/>
    <path d="M132 240C160 205 329 217 286 186C258 165 316 159 346 105" stroke="#f2e5c6" strokeWidth="2" strokeDasharray="5 7"/>
    <path d="M346 106V61" stroke="#213d33" strokeWidth="3"/><path d="M347 61L381 71L347 81Z" fill="#dd5426"/>
    <path d="M154 90q9 -3 15 5q1 -10 12 -13M183 69q8 -2 11 4q3 -7 10 -8" stroke="#f1debd" strokeWidth="2.2" strokeLinecap="round"/>
  </svg>
}
function Next({to,icon:Icon,title,detail}){
  return <Link to={to} className="next"><Icon/><span><b>{title}</b><small>{detail}</small></span><ChevronRight/></Link>
}
export function Home(){
  const {user,roles,posts,batchJobsData,refreshStudentData,score,appliedJobs}=useInfo();
  const updates=posts.filter(p=>String(p.id).startsWith('poster-'));
  const [status,set]=useState('');
  async function refresh(){set('Refreshing…');set(await refreshStudentData()?'Updated':'Unable to refresh. Try again.')}
  return <>
    <section className="welcome-banner"><Summit/><div><span className="eyebrow">{user.batch||'Placement hub'}</span>
      <h1>Hello, <em>{user.name?.split(' ')[0]}.</em></h1>
      <p>{roles.length?'Working towards '+roles.join(' · '):'Start by reviewing your resume.'}</p>
      <Link className="cta" to="/overview">View overview <ArrowRight/></Link>
    </div></section>
    <div className="columns">
      <section className="stack">
        <div className="split"><h2>Campus updates</h2><button className="bare" aria-label="Refresh updates" onClick={refresh}><RefreshCw/>{status||'Refresh'}</button></div>
        {!updates.length&&<Empty title="You’re all caught up"><p>Updates from your placement team will appear here.</p></Empty>}
        {updates.map(p=><article key={p.id} className="paper post">
          <div className="byline"><i>JR</i><span><b>Placement team</b><small>{p.timeAgo}</small></span></div>
          <div className="poster" style={{background:'linear-gradient(110deg,#0008,#0005),linear-gradient(125deg,'+p.visual.bgFrom+','+p.visual.bgTo+')'}}>
            <span className="eyebrow">{p.visual.tag}</span>
            <h2>{p.visual.headline}</h2>
            {p.caption!==p.visual.headline&&<p>{p.caption}</p>}
            {p.imageUrl&&/^https:\/\//.test(p.imageUrl)&&<img src={p.imageUrl} alt="" loading="lazy"/>}
            {p.ctaLabel&&/^\/(?!\/)/.test(p.ctaRoute)&&<Link className="soft" to={p.ctaRoute}>{p.ctaLabel}<ArrowRight/></Link>}
          </div>
        </article>)}
      </section>
      <section className="stack">
        <h2>Your progress</h2>
        <div className="paper">
          <div className="score-row"><Score score={score}/><div><h3>Current ATS score</h3><Link className="textlink" to="/resume">View breakdown <ArrowRight/></Link></div></div>
          <Next to="/jobs" title={batchJobsData.adminPicks.length+' batch openings'} detail={Object.keys(appliedJobs).length+' applications tracked'} icon={BriefcaseBusiness}/>
          <Next to="/practice" title="Mock practice" detail="Practise for your next interview" icon={Mic2}/>
          <Next to="/profile" title="Your profile" detail="Manage GitHub and LinkedIn" icon={CircleUserRound}/>
        </div>
      </section>
    </div>
  </>
}
function Tags({items=[]}){
  return <div className="chips">{items.filter(Boolean).map((item,i)=><span key={i}>{String(item)}</span>)}</div>
}
function Courses(){
  const {gap,profile,roles,studentDashboard}=useInfo();
  const course=gap.skillFlowSuggestion?.courseTitle?gap.skillFlowSuggestion:studentDashboard?.bestProgramSuggestion;
  const missing=gap.missingSkills?.length?gap.missingSkills:
    (profile.atsReport?.missingKeywords||[]).map(skill=>({skill}));
  const low=profile.atsScore!=null&&profile.atsScore<70;
  if(!missing.length&&!low)return null;
  const items=missing.length?missing.slice(0,3):[{skill:'Resume writing',howToLearn:'Practise writing concise project bullets with measurable results.'}];
  return <section className="paper stack"><div className="flexline"><GraduationCap/><h2>Courses to explore</h2></div>
    <p>Build a project with what you learn, then add the result to your resume for {roles[0]||'your next role'}.</p>
    {course?.recommended && course?.courseTitle && /^https:\/\//.test(course.url) && <a className="next" href={course.url} target="_blank" rel="noreferrer">
      <GraduationCap/><span><b>SkillFlow · {course.courseTitle}</b><small>{course.reason}</small></span><ArrowUpRight/>
    </a>}
    {items.map(({skill,howToLearn,whyMatters},i)=><a key={i} className="next" rel="noreferrer" target="_blank"
      href={'https://www.coursera.org/search?query='+encodeURIComponent(skill)}>
      <BookOpen/><span><b>{skill}</b><small>{howToLearn||whyMatters||'Find a course on Coursera'}</small></span><ArrowUpRight/>
    </a>)}
  </section>
}
function Evidence({title,items}){
  return items?.length>0&&<div className="evidence"><h3>{title}</h3>{items.map((item,i)=><p key={i}>{item}</p>)}</div>
}
export function Overview(){
  const {intake,roles,profile,gap,refreshStudentData}=useInfo();
  const [working,setWorking]=useState(false);
  const [reviewMessage,review]=useState('');
  async function analyze(){
    setWorking(true);review('');
    try {
      await apiFetch('/api/student/gap-report/refresh',{method:'POST',body:JSON.stringify({
        aimRole:roles[0],sourceMode:profile.resume?'resume':'form'
      })});
      review(await refreshStudentData()?'Review updated.':'Reload the page to see the review.');
    }catch(err){review(err.message)}finally{setWorking(false)}
  }
  const personal=intake.personal||{};
  const skills=[...(intake.skills?.technical||[]),...(intake.skills?.soft||[])];
  const facts=(array,keys)=>(array||[]).map(o=>keys.map(k=>o[k]).filter(Boolean).join(' · ')).filter(Boolean);
  const strengths=gap.strengths?.length?gap.strengths:profile.atsReport?.matchedKeywords||skills;
  const improve=[...(gap.missingSkills||[]).map(m=>[m.skill,m.whyMatters].filter(Boolean).join(' — ')),...(profile.atsReport?.tips||[]).slice(0,2)];
  return <>
    <Head tag="Career overview" title="Your next move"><Link className="soft" to="/resume"><FileText/>View resume</Link></Head>
    <div className="columns">
      <div className="stack">
        <section className="paper stack"><div className="flexline"><Target/><h2>Target roles</h2></div><Tags items={roles}/>
          {roles[0]&&<div><button className="textlink" disabled={working} onClick={analyze}><RefreshCw/>{working?"Checking your skills…":"Refresh skills review"}</button><small role="status">{reviewMessage}</small></div>}
          {gap.readinessExplanation&&<p>{gap.readinessExplanation}</p>}
          <Evidence title="Strengths" items={strengths}/>
          <Evidence title="What to improve" items={improve}/>
          <Evidence title="Project ideas" items={facts(gap.missingExperienceOrProjects?.projectIdeas,['title','description'])}/>
        </section>
        <section className="paper stack"><div className="split"><h2>From your resume</h2><Link className="textlink" to="/profile">Profile <ArrowRight/></Link></div>
          <h3>{personal.name}</h3><p>{[personal.email,personal.phone,personal.city,personal.linkedin,personal.github,personal.portfolio].filter(Boolean).join(' · ')}</p>
          {intake.summary&&<p>{intake.summary}</p>}<Tags items={skills}/>
          <Evidence title="Education" items={facts(intake.education,['degree','college','year','cgpa'])}/>
          <Evidence title="Experience" items={facts(intake.experience,['role','company','duration','description'])}/>
          <Evidence title="Projects" items={facts(intake.projects,['title','techStack','description','link'])}/>
          <Evidence title="Certifications" items={intake.extras?.certifications}/>
          <Evidence title="Achievements" items={intake.extras?.achievements}/>
          <Evidence title="Activities" items={intake.extras?.extracurricular}/>
        </section>
      </div>
      <div className="stack"><Courses/><section className="paper"><h3>Get ready to apply</h3>
        <Next to="/practice" title="Mock interview" detail="Check your preparation" icon={Mic2}/>
        <Next to="/jobs" title="Explore jobs" detail="See open applications" icon={BriefcaseBusiness}/></section></div>
    </div>
  </>
}

export function Jobs(){
  const {user,roles,batchJobsData,appliedJobs,applyToJob,intake,profile,refreshStudentData}=useInfo();
  const {params,change}=useSteps();
  const tab=params.get('feed')||'batch';
  const selected=params.get('job');
  const select=id=>change({job:id});
  const [q,search]=useState('');
  const [live,load]=useState([]);
  const [role,setRole]=useState(roles[0]||'');
  const [city,location]=useState(profile.preferredLocations?.[0]||intake.personal?.city||'');
  const [busy,setBusy]=useState(false);
  const [error,fail]=useState('');
  const [opened,setOpened]=useState('');
  const items=(tab==='batch'?batchJobsData.adminPicks:live)
    .filter(j=>[j.title,j.location,j.company,...(j.requiredSkills||[])].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
  const job=items.find(j=>j.id===selected)||items[0];
  async function lookup(e){
    e.preventDefault();setBusy(true);fail('');load([]);select('');search('');
    try{
      const data=await apiFetch('/api/jobs/search',{method:'POST',body:JSON.stringify({role,location:city||'India',skills:intake.skills?.technical||[]})});
      const jobs=(data.jobs||[]).filter(j=>j.source==='real' && /^https?:\/\//i.test(j.applyUrl));
      load(jobs);
      if(!jobs.length)fail(data.configured===false?'External job search is unavailable. Check your batch openings.':data.statusMessage||'No openings found.');
    }catch(e){fail(e.message)}finally{setBusy(false)}
  }
  async function record(){
    setBusy(true);fail('');
    try{await applyToJob(job)}catch(e){fail(e.message)}finally{setBusy(false)}
  }
  return <>
    <Head tag={user.batch||'Career centre'} title="Job openings"><button className="soft" onClick={async()=>{fail(await refreshStudentData()?'':'Could not refresh.')}}><RefreshCw/>Refresh</button></Head>
    <div className="job-filter">
      {[['batch','My batch'],['external','External jobs']].map(([id,title])=><button className="soft" key={id} disabled={busy} aria-pressed={tab===id} onClick={()=>{change({feed:id,job:null});search('');fail('')}}>{title}</button>)}
      {tab==='batch'&&<label className="job-search"><Search/><input aria-label="Filter jobs" placeholder="Title, company or city" value={q} onChange={e=>search(e.target.value)}/></label>}
    </div>
    {tab==='external'&&<form className="job-filter" onSubmit={lookup}>
      <input className="field" aria-label="Role" required placeholder="Job title" value={role} onChange={e=>setRole(e.target.value)} list="roles"/>
      <datalist id="roles">{roles.map(r=><option key={r} value={r}/>)}</datalist>
      <input className="field" aria-label="Location" placeholder="India" value={city} onChange={e=>location(e.target.value)}/>
      <button className="cta" disabled={busy}><Search/>Search</button>
    </form>}
    {error&&<p role="alert">{error}</p>}
    {!job?<Empty title={busy?'Searching…':q?'No matching jobs':tab==='external'?'Search by role and city':'No open drives yet'}>
      <p>{tab==='batch'?'Your placement team’s openings for this batch will appear here.':'Choose a role to find open positions.'}</p></Empty>:
    <div className="jobs-layout">
      <div className="job-list">{items.map(j=><button key={j.id} className="paper" aria-pressed={j.id===job.id} onClick={()=>{select(j.id);fail('')}}>
        <span className="byline"><i>{j.company?.slice(0,2).toUpperCase()}</i><span><b>{j.title}</b><small>{j.company}</small></span></span>
        <small>{j.location} · {j.jobType}{appliedJobs[j.id]?' · Applied':''}</small>
      </button>)}</div>
      <section className="paper stack job-detail">
        <span className="eyebrow">{tab==='batch'?'Campus drive':'External application'}</span>
        <h2>{job.title}</h2><h3>{job.company}</h3>
        <div className="flexline"><MapPin/>{job.location}</div>
        <Tags items={[job.jobType,job.salary,job.experienceLevel]}/>
        <div className="flexline">
          {/^https?:\/\//i.test(job.applyUrl)?
          <a className="cta" href={job.applyUrl} rel="noopener noreferrer" target="_blank" onClick={()=>setOpened(job.id)}>Apply now <ArrowUpRight/></a>:
          <p>Ask your placement team for the application link.</p>}
          {appliedJobs[job.id]?<span className="flexline"><Check/>Applied</span>:
            <button className="soft" onClick={record} disabled={busy}>Mark as applied</button>}
        </div>
        <small>{opened===job.id?'Finish the employer’s form in the new tab. ':''}Marking a job as applied updates your tracker only.</small>
        <hr/><h3>About the role</h3><p className="job-copy">{job.description}</p>
        {job.requiredSkills?.length>0&&<><h3>Skills</h3><Tags items={job.requiredSkills}/></>}
      </section>
    </div>}
  </>
}

export function Resume(){
  const {profile,intake,score,refreshStudentData,user,resumeQuota,openUpgradeModal}=useInfo();
  const [zoom,setZoom]=useState(()=>typeof window!=='undefined'&&window.innerWidth<700?65:95);
  const [busy,setBusy]=useState('');
  const [error,fail]=useState('');
  const {params,change,close:closeLayer}=useSteps();
  const view=params.has('preview');
  const show=visible=>visible?change({preview:1},false,'preview'):closeLayer('preview');
  const [previous,keep]=useState(null);
  const [restore,compare]=useState(false);
  const [message,notify]=useState('');
  const report=profile.atsReport||{};
  async function update(file){
    if(!file&&!profile.intake)return;
    if(!file && !resumeQuota?.unlimited && resumeQuota?.remaining===0){openUpgradeModal('resume');return}
    if(!file && !confirm('Generate a new resume using your saved details? This uses one generation from your plan.'))return;
    if(file && profile.resume && !confirm('Replace your current resume with this PDF?'))return;
    setBusy(file?'Checking your PDF…':'Rewriting your resume…');fail('');notify('');
    try{
      const result=file?await importResumePdf(file):await generateResumeWithAI(intake,user.id,true);
      if(!result?.resume && !result?.intake)throw Error('No resume returned. Try again.');
      if(profile.resume)keep({resume:profile.resume,personal:intake.personal,score});
      compare(false);
      if(!await refreshStudentData())throw Error('Saved. Refresh the page to see the updated version.');
      notify(file?'Resume imported. Check the extracted details before applying.':'Resume regenerated. Review your details before sharing.');
      show(true);
    }catch(err){fail(err.message)}finally{setBusy('')}
  }
  return <>
    <Head tag="Resume studio" title="ATS score"><Link className="soft" to="/resume/editor"><Settings2/>Resume editor</Link></Head>
    <div className="columns">
      <div className="stack">
        <section className="paper stack">
          <div className="score-row"><Score score={score}/><div><h2>Current resume</h2><p>{score==null?'Upload a PDF to see your score.':'An estimate based on the content we extracted. Each employer may score it differently.'}</p></div></div>
          {Object.entries(report.breakdown||{}).map(([key,row])=><div key={key}>
            <div className="split"><b>{row.label}</b><small>{row.score} / {row.max}</small></div>
            <div className="meter"><i style={{width:100*row.score/row.max+'%'}}/></div>
          </div>)}
          <Evidence title="How to improve your score" items={report.tips}/>
        </section>
      </div>
      <div className="stack">
        <section className="paper stack actions">
          <h2>Your resume</h2>
          {busy?<><Orb busy/><b role="status">{busy}</b></>:<>
            {profile.resume&&<button className="soft" onClick={()=>{compare(false);show(true)}}><FileText/>View current resume</button>}
            {profile.intake&&<button className="cta" onClick={()=>update()}><RefreshCw/>Regenerate resume</button>}
            <label className="soft upload"><UploadCloud/>Upload new PDF<input type="file" accept=".pdf" onChange={e=>{const f=e.target.files[0];if(f)update(f);e.target.value=''}}/></label>
            {previous&&<button className="bare" onClick={()=>{compare(true);show(true)}}>Previous version · {previous.score}/100</button>}
            <small>PDF up to 2 MB · {resumeQuota?.unlimited?'Unlimited generations':(resumeQuota?.remaining??0)+' generations left'}</small>
          </>}
          {error&&<div><p role="alert">{error}</p><Link className="textlink" to="/resume/editor">Edit resume details <ArrowRight/></Link></div>}{message&&<p role="status">{message}</p>}
        </section>
        <Courses/>
      </div>
    </div>
    {view&&<Preview close={()=>show(false)} resume={restore?previous.resume:profile.resume} personal={restore?previous.personal:intake.personal} {...{zoom,setZoom,restore}}/>}
  </>
}
function Preview({close,resume,personal,zoom,setZoom,restore}){
  const ref=React.useRef(null);
  useEffect(()=>{const node=ref.current;node.showModal();return ()=>node.close()},[]);
  return <dialog className="resume-dialog" ref={ref} onCancel={close}>
    <div className="split"><b>{restore?'Previous resume':'Current resume'}</b><button className="bare" onClick={()=>window.print()}><Printer/>Print / PDF</button><button className="bare" aria-label="Close preview" onClick={close}><X/></button></div>
    <div className="preview-body"><ResumePreview personal={personal} resume={resume} zoom={zoom} onZoomChange={setZoom}/></div>
  </dialog>
}

export function Profile(){
  const {user,intake,logout,refreshStudentData}=useInfo();
  const [busy,set]=useState(false);
  const [error,fail]=useState('');
  const [ok,done]=useState(false);
  async function save(e){
    e.preventDefault();set(true);fail('');done(false);
    try{
      await apiFetch('/api/student/identity',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)))});
      if(!await refreshStudentData())throw Error('Saved. Refresh to see your changes.');
      done(true);
    }catch(err){fail(err.message)}finally{set(false)}
  }
  return <div className="profile-page">
    <Head title="Your profile" tag="Account" />
    <form className="paper stack" onSubmit={save} onChange={()=>done(false)}>
      <div className="byline"><i>{user.name?.[0]}</i><div><h3>{user.name}</h3><small>{user.email} · {user.batch}</small></div></div>
      {[['name','Display name','Your full name'],['github','GitHub','https://github.com/username'],['linkedin','LinkedIn','https://www.linkedin.com/in/username']].map(([key,title,hint])=>
        <label key={key}>{title}<input className="field" required={key==='name'} name={key} maxLength={key==='name'?100:400} defaultValue={key==='name'?user.name:intake.personal?.[key]} placeholder={hint}/></label>)}
      {error&&<p role="alert">{error}</p>}{ok&&<p role="status">Profile saved.</p>}
      <div className="split"><button className="cta" disabled={busy}>{busy?'Saving…':'Save changes'}<Check/></button>
        <button type="button" className="bare" onClick={logout}><LogOut/>Sign out</button></div>
    </form>
    <Link to="/upgrade" className="textlink">Plan and usage <ArrowRight/></Link>
  </div>
}
