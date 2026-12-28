import React,{useState,useEffect,useCallback} from 'react';
import {House,BookOpen,NotebookPen,MessagesSquare,Megaphone,CalendarDays,ClipboardList,Award,Layers,ReceiptText,
  Users,LifeBuoy,GraduationCap,Menu,ArrowRight,LogOut,ChevronRight,ArrowLeft,Bell,Search,X,RefreshCw,Check,Play,Clock3} from 'lucide-react';
import {AIOrbAvatar} from '../components/ui/ai-orb-avatar';
import {initials,label,percent,dateAt} from './common';
import {Cover} from './StudentArt';
import Classroom from './Classroom';
import Study from './Study';
import StudentTools from './StudentTools';
import './student.css';

const menu=[
  ['Home',House],['My Learning',BookOpen],['Your Notebook',NotebookPen],['Communities',MessagesSquare],
  ['Announcements',Megaphone],['Calendar',CalendarDays],['Exams',ClipboardList],['Certificates',Award],
  ['Memberships',Layers],['My Purchases',ReceiptText],['Peer Evaluations',Users],['Help',LifeBuoy],['Mentorships',GraduationCap]
];
const dateKey=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(d);

export function Login({api,error,retry,enter}){
  const issue=new URLSearchParams(window.location.search).get('error');
  const waiting=!error&&!enter;
  return <main className="stu stu-login">
    <div className="stu-orbit"><i/><i/><AIOrbAvatar size="lg" thinking={waiting}/></div>
    <section>
      <small>STUDENT PORTAL</small>
      <h1>{waiting?'Opening your courses…':'Welcome back'}</h1>
      {!waiting&&<>
        <p>{enter?'Try the student dashboard with four sample courses.':'Sign in with the Google account your institute enrolled.'}</p>
        {(issue||error!=='login'&&error)&&<p role="alert">{issue||error}</p>}
        {enter?<button className="go" onClick={enter}>Open student demo <ArrowRight/></button>:
          <>{api.login&&<a href={api.login} className="go">Continue with Google <ArrowRight/></a>}
          {error!=='login'&&<button onClick={retry}>Try again</button>}</>}
      </>}
    </section>
  </main>;
}

export default function Student({api,leave,initial}){
  const [data,set]=useState(),[error,fail]=useState(''),[rev,reload]=useState(0);
  const [page,view]=useState(api.readOnly?'Classroom':'Home'),[id,choose]=useState(initial),[item,pick]=useState();
  const [drawer,toggle]=useState(false),[search,filter]=useState(''),[notice,warn]=useState('');
  const refresh=useCallback(()=>reload(n=>n+1),[]);
  useEffect(()=>{
    const ctl=new AbortController();
    api.load(ctl.signal).then(d=>{
      if(!ctl.signal.aborted){set(d);fail('');warn('')}
    }).catch(e=>{
      if(ctl.signal.aborted)return;
      if([401,403].includes(e.status)){set(null);fail(e.status===401?'login':e.message)}
      else fail(e.message);
    });
    return ()=>ctl.abort();
  },[api,rev]);
  useEffect(()=>{
    const focus=()=>refresh(),escape=e=>{if(e.key==='Escape')toggle(false)};
    window.addEventListener('focus',focus);window.addEventListener('keydown',escape);
    return ()=>{window.removeEventListener('focus',focus);window.removeEventListener('keydown',escape)};
  },[refresh]);
  if(!data||error)return <Login api={api} error={error} retry={()=>{fail('');refresh()}}/>;
  const {courses,user,activity=[]}=data;
  const course=courses.find(c=>c.id===id)||courses[0];
  const name=course?.learner||user.name||'Learner';
  const today=dateKey(new Date());
  function go(next,member=course?.id,lesson){
    toggle(false);filter('');choose(member);pick(lesson);view(next);window.scrollTo(0,0);
  }
  const ctx={api,course,courses,data,activity,today,page,go,refresh,name};
  const home=page==='Home'||page==='My Learning',room=page==='Classroom';
  const current=room?'My Learning':page;
  const heading=page==='Home'?'Your Courses':room?course?.name:page;
  const study=page==='Your Notebook'||page==='Mock Interview';
  const leavePortal=()=>Promise.resolve(leave()).catch(e=>warn(e.message));
  return <div className={'stu stu-shell'+(drawer?' showing':'')}>
    {!api.readOnly&&<div className="stu-arrival" aria-hidden="true"><AIOrbAvatar size="lg" thinking/><strong>Welcome, {name.split(' ')[0]}</strong></div>}
    {drawer&&<button className="shade" aria-label="Close menu" onClick={()=>toggle(false)}/>}
    <aside className="rail">
      <div className="identity"><span className="crest">{data.logo?<img alt="" src={data.logo}/>:<GraduationCap/>}</span>
        <div><strong>{data.institute||'Student portal'}</strong><small>Learning space</small></div>
        <button className="mobile" aria-label="Close" onClick={()=>toggle(false)}><X/></button>
      </div>
      <button className="mock" onClick={()=>go('Mock Interview')} aria-current={page==='Mock Interview'?'page':undefined}>
        <AIOrbAvatar size="sm" preset="ember"/>Mock Interview<ChevronRight/></button>
      <nav aria-label="Student navigation">{menu.map(([title,Icon])=>
        <button key={title} aria-current={title===current?'page':undefined} onClick={()=>go(title)}><Icon/>{title}</button>)}</nav>
      <button className="leave" onClick={leavePortal}><LogOut/>{api.readOnly?'Back to admin':'Sign out'}</button>
    </aside>
    <div className="space">
      <header>
        <button className="mobile" aria-label="Open menu" onClick={()=>toggle(true)}><Menu/></button>
        <button className="crumb" onClick={()=>go('Home')}>Student portal</button><ChevronRight/><b>{current}</b>
        <div className="tools">
          <button title="Refresh" aria-label="Refresh" onClick={refresh}><RefreshCw/></button>
          <button aria-label="View announcements" onClick={()=>go('Announcements')}><Bell/>{activity.some(a=>a.kind==='post')&&<i/>}</button>
          <button className="mini" aria-label="My profile" onClick={()=>go('Profile')}>{initials(name)}</button>
          <button title="Sign out" onClick={leavePortal}><LogOut/></button>
        </div>
      </header>
      <main key={page}>
        {notice&&<p role="alert">{notice}</p>}
        {room&&<button className="back" onClick={()=>go('Home')}><ArrowLeft/>Your Courses</button>}
        <div className="intro">
          <div><h1>{heading}{home&&<small>{courses.length}</small>}</h1>
            {room&&course&&<p>{[course.intake,course.tutor].filter(Boolean).join(' · ')}</p>}</div>
          {home?<label className="find"><Search/><input type="search" placeholder="Search courses" aria-label="Search courses" value={search} onChange={e=>filter(e.target.value)}/></label>:
            courses.length>1&&!['Announcements','Calendar','Exams','Certificates','Memberships','My Purchases','Help'].includes(page)&&
            <select value={course.id} aria-label="Choose course" onChange={e=>go(page,e.target.value)}>
              {courses.map(c=><option key={c.id} value={c.id}>{c.name} · {c.intake}</option>)}
            </select>}
        </div>
        {!course?<div className="box">No active courses for {user.email}. Contact your institute to check enrolment.</div>:
          home?<Home ctx={ctx} search={search}/>:
          room?<div className="jr"><div className="shell light lm lm-student course-body">
            <Classroom key={course.id+(item||'')} api={api} course={course} start={item} onChange={refresh}/>
          </div></div>:
          api.readOnly?<div className="box">This feature needs a learner account. Sign in using your student link to try it.</div>:
          study?<Study key={course.id} ctx={ctx} selected={item}/>:<StudentTools ctx={ctx} key={course.id}/>}
      </main>
    </div>
  </div>;
}

function Home({ctx,search}){
  const {courses,go,page,activity,today,name}=ctx;
  const learning=page==='My Learning';
  const [tab,select]=useState('All');
  const status=c=>percent(c)===100?'Completed':c.done?'In progress':'Not started';
  const shown=courses.filter(c=>(c.name+' '+c.intake).toLowerCase().includes(search.toLowerCase())&&(tab==='All'||tab===status(c)));
  const tasks=activity.filter(a=>a.kind==='assignment'&&!a.submitted&&!a.completed);
  const focus=courses.reduce((sum,c)=>sum+(c.done||0),0),total=courses.reduce((sum,c)=>sum+(c.required||0),0);
  const pct=total?Math.round(100*focus/total):0;
  return <div className={'overview'+(learning?' all':'')}>
    <div>{learning&&<div className="tabs">{['All','In progress','Not started','Completed'].map(t=>
      <button key={t} aria-pressed={t===tab} onClick={()=>select(t)}>{t}</button>)}</div>}
      <div className="grid">{shown.map(c=><button className="course" key={c.id} onClick={()=>go('Classroom',c.id)}>
        <div className="cover"><Cover course={c}/><span>{c.intake}</span></div>
        <div className="meta">
          <strong>{c.name}</strong>
          <p>{[c.tutor,c.modules?c.modules+' module'+(c.modules>1?'s':''):null].filter(Boolean).join('  ·  ')||'Self-paced'}</p>
          <div className="line"><small>{c.done||0} of {c.required||0} lessons</small><b>{percent(c)}%</b></div>
          <progress value={percent(c)} max="100"/>
          <div className="line action"><span>{percent(c)===100?<Check/>:<Play/>}{percent(c)===100?'Review course':c.done?'Continue learning':c.required?'Start learning':'View course'}</span><ArrowRight/></div>
        </div>
      </button>)}</div>
      {!shown.length&&<div className="box">No matching courses. Try another title or filter.</div>}
    </div>
    {!learning&&<aside className="summary">
      <section className="box hello">
        <div className="line"><div><h2>Hey, {name.split(' ')[0]}!</h2><p>Overall progress</p></div>
          <span className="ring" style={{'--angle':pct*3.6+'deg'}}><b>{pct}%</b></span></div>
        <button onClick={()=>go('Profile')}>View profile <ArrowRight/></button>
      </section>
      <section className="box">
        <div className="line"><h2>Today’s Classes</h2><button title="Calendar" onClick={()=>go('Calendar')}><CalendarDays/></button></div>
        <div className="week">{Array.from({length:7},(_,i)=>dateAt(today,i-3)).map(d=>
          <span className={d===today?'now':''} key={d}><small>{new Date(d).toLocaleDateString('en-GB',{weekday:'narrow',timeZone:'UTC'})}</small>{d.slice(-2)}</span>)}</div>
        {courses.some(c=>c.start===today)?courses.filter(c=>c.start===today).map(c=>
          <button key={c.id} className="entry" onClick={()=>go('Classroom',c.id)}>{c.name} · Batch starts today <ChevronRight/></button>):
          <p className="quiet"><Clock3/>No scheduled classes today</p>}
      </section>
      <section className="box">
        <h2>At a Glance</h2>
        {[[ClipboardList,'Open assignments',tasks.length,'Exams'],[NotebookPen,'Saved notes',courses.reduce((s,c)=>s+(c.notes||0),0),'Your Notebook'],
          [Award,'Certificates',courses.filter(c=>c.certificate).length,'Certificates']].map(([Icon,title,n,to])=>
          <button key={title} className="entry" onClick={()=>go(to,to==='Your Notebook'?courses.find(c=>c.notes)?.id:undefined)}><Icon/>{title}<b>{n}</b></button>)}
        {tasks[0]&&<button className="due" onClick={()=>go('Classroom',tasks[0].member,tasks[0].id)}>Due {label(tasks[0].due)} · {tasks[0].name}</button>}
      </section>
    </aside>}
  </div>;
}
