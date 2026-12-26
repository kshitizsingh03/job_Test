import React,{useState,useEffect} from 'react';
import {BookOpenCheck,Play,FileText,Check,ChevronDown,ArrowRight,LogOut,Award} from 'lucide-react';
import {duration,price,label} from './common';

export default function Student({api,leave,initial}){
  const [data,set]=useState(),[error,fail]=useState(''),[selected,choose]=useState(initial);
  const [revision,retry]=useState(0);
  useEffect(()=>{
    const ctl=new AbortController();
    api.load(ctl.signal).then(d=>{if(!ctl.signal.aborted)set(d)})
      .catch(e=>{if(!ctl.signal.aborted)fail(e.status===401?'login':e.message)});
    return ()=>ctl.abort();
  },[api,revision]);
  const course=data?.courses.find(c=>c.id===selected)||data?.courses[0];
  const issue=new URLSearchParams(window.location.search).get('error');
  return <div className="jr"><div className="shell light lm lm-student">
    <header>
      <span className="mark"><BookOpenCheck size={19}/></span><b>{data?.institute||'Job Ready'} <span className="muted">/ LMS</span></b>
      <div className="tools row">
        {data&&<small>{course?.learner||data.user.name}</small>}
        {(data||api.demo)&&<button className="btn" onClick={()=>Promise.resolve(leave()).catch(e=>fail(e.message))}><LogOut/>{api.demo?'Back to admin':'Sign out'}</button>}
      </div>
    </header>
    <main>
      {!data||error?<section className="panel lm-login lm-stack">
        <span className="lm-glyph"><BookOpenCheck/></span>
        <h1>{!error?'Opening your courses…':'Student portal'}</h1>
        {error==='login'?<>
          <p>Use the Google account your instructor enrolled to open your classes.</p>
          {issue&&<p role="alert">{issue}</p>}
          <a className="btn primary" href={api.login}>Continue with Google <ArrowRight/></a>
        </>:error&&<><p role="alert">{error}</p><button className="btn" onClick={()=>{fail('');retry(n=>n+1)}}>Retry</button>
          {api.login&&<a className="link" href={api.login}>Switch Google account</a>}</>}
      </section>:!course?<div className="lm-empty">No active courses for {data.user.email}. Ask your instructor to check your enrolment.</div>:
      <>
        <div className="between intro lm-wrap">
          <div><h1>{course.name}</h1><p>{[course.intake,course.tutor,course.fee&&!api.readOnly?'Fees paid '+price(course.paid)+' of '+price(course.fee):''].filter(Boolean).join(' · ')}</p></div>
          {data.courses.length>1&&<select aria-label="Switch course" value={course.id} onChange={e=>choose(e.target.value)}>
            {data.courses.map(c=><option key={c.id} value={c.id}>{c.name} · {c.intake}</option>)}
          </select>}
        </div>
        <Classroom key={course.id} course={course} api={api}/>
      </>}
    </main>
  </div></div>;
}

function Classroom({course,api}){
  const [data,set]=useState(),[active,pick]=useState(''),[error,fail]=useState(''),[busy,save]=useState(false);
  const [completed,mark]=useState([]);
  useEffect(()=>{
    const ctl=new AbortController();
    api.course(course.id,ctl.signal).then(d=>{
      if(ctl.signal.aborted)return;
      const items=d.weeks.flatMap(w=>w.items);
      mark(items.filter(i=>i.logged).map(i=>i.id));
      pick((items.find(i=>!i.logged&&i.kind==='video')||items[0])?.id);
      set(d);
    }).catch(e=>{if(!ctl.signal.aborted)fail(e.message)});
    return ()=>ctl.abort();
  },[api,course.id]);
  if(!data)return <p role="status">{error||'Loading curriculum…'}</p>;
  const items=data.weeks.flatMap(w=>w.items);
  const index=items.findIndex(i=>i.id===active),item=items[index];
  const progress=items.length?Math.round(completed.length*100/items.length):0;
  async function finish(){
    if(api.readOnly||busy||completed.includes(item.id))return;
    save(true);fail('');
    try{await api.complete(course.id,item.id);mark(prev=>[...new Set([...prev,item.id])])}
    catch(e){fail(e.message)}finally{save(false)}
  }
  return <div className="lm-class">
    <div className="lm-stack">
      {item?<section className="panel lm-player">
        {item.kind==='video'&&<Playback key={item.id} id={item.id} api={api} finish={finish}/>}
        <div className="lm-stack">
          <small>{item.kind==='assignment'?'Assignment · Due '+label(item.due,true):'Session '+(index+1)+' of '+items.length}</small>
          <h2>{item.name}</h2>
          {item.body&&<div className="lm-text">{item.body}</div>}
          {item.kind==='assignment'&&!api.readOnly&&<Submission onSaved={answer=>set(prev=>({...prev,weeks:prev.weeks.map(w=>({...w,items:w.items.map(i=>i.id===item.id?{...i,answer}:i)}))}))} key={item.id} item={item} api={api} member={course.id}/>}
          {error&&<p role="alert" className="lm-error">{error}</p>}
          <div className="between lm-wrap">
            {api.readOnly?<small>Student preview · Progress is disabled</small>:completed.includes(active)?<span className="row lm-tag complete"><Check size={14}/>Completed</span>:
              item.kind==='video'?<button className="btn" disabled={busy} onClick={finish}><Check/>Mark complete</button>:<small>Your instructor verifies this assignment.</small>}
            {items[index+1]&&<button className="btn primary" onClick={()=>pick(items[index+1].id)}>Next lesson <ArrowRight/></button>}
          </div>
        </div>
      </section>:<div className="panel lm-empty">Your instructor hasn’t published any sessions yet.</div>}
      {course.certificate&&<section className="panel lm-paper"><Award/><small>Certificate of completion</small><h1>{course.learner||course.student}</h1>
        <b>{course.name} · {course.intake}</b><small>{label(course.issued,true)} · {course.certificate}</small>
        <button className="btn" onClick={()=>window.print()}>Print certificate</button></section>}
      {data.posts.map(post=><section className="panel lm-note" key={post.id}><small>Batch announcement · {label(post.created,true)}</small>
        <h2>{post.name}</h2><div className="lm-text">{post.body}</div></section>)}
    </div>
    <section className="panel lm-playlist">
      <div><div className="between"><h2>Curriculum</h2><b>{progress}%</b></div>
        <span className="meter"><span style={{width:progress+'%'}}/></span>
        <small>{completed.length} of {items.length} completed</small></div>
      {data.weeks.map(w=><details key={w.id} open>
        <summary className="row"><b>Week {w.position} · {w.name}</b><ChevronDown size={15}/></summary>
        {w.items.map(i=>{
          const Icon=completed.includes(i.id)?Check:i.kind==='video'?Play:FileText;
          return <button className="row" key={i.id} aria-current={i.id===active?'step':undefined} onClick={()=>pick(i.id)}>
            <Icon size={15}/><span>{i.name}</span><small>{duration(i.seconds)}</small>
          </button>;
        })}
      </details>)}
    </section>
  </div>;
}

function Submission({item,api,member,onSaved}){
  const [answer,edit]=useState(item.answer||''),[sent,confirm]=useState(item.answer||'');
  const [busy,set]=useState(false),[error,fail]=useState('');
  async function send(e){
    e.preventDefault();set(true);fail('');
    try{
      await api.submit(member,item.id,answer.trim());
      confirm(answer.trim());onSaved(answer.trim());
    }catch(e){fail(e.message)}finally{set(false)}
  }
  if(item.logged)return item.answer?<div className="lm-response">{item.answer}</div>:null;
  return <form onSubmit={send} className="lm-stack">
    <label>Your answer<textarea rows={5} required maxLength={4000} value={answer} disabled={busy}
      onChange={e=>edit(e.target.value)} placeholder="Write your answer or paste a link to your project"/></label>
    {error&&<p role="alert">{error}</p>}
    {sent===answer.trim()&&sent?<p role="status">Submitted for review. Edit your answer to resubmit.</p>:
      <button className="btn primary" disabled={busy||!answer.trim()}>{busy?'Submitting…':sent?'Update answer':'Submit answer'}</button>}
  </form>;
}
function Playback({api,id,finish}){
  const [src,set]=useState(''),[error,fail]=useState('');
  useEffect(()=>{
    let alive=true,url;
    Promise.resolve(api.media(id)).then(u=>{
      url=u;
      if(alive)set(url);
      else if(u.startsWith('blob:'))URL.revokeObjectURL(u);
    }).catch(e=>fail(e.message));
    return ()=>{alive=false;if(url?.startsWith('blob:'))URL.revokeObjectURL(url)};
  },[id,api]);
  if(error)return <p role="alert">{error}</p>;
  return src?<video controls playsInline preload="metadata" src={src} onEnded={finish}
    onError={()=>fail('Video unavailable. Refresh the page or ask your instructor to check this file.')}/>:<div className="lm-skeleton"/>;
}
