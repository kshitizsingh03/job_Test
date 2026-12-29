import React,{useState,useEffect} from 'react';
import {Play,FileText,Check,ChevronDown,ArrowRight,Award} from 'lucide-react';
import {aiSample,hasAiSample} from './aiSample';
import {CourseInfo} from './ProgramInfo';
import Material from './Material';
import {duration,label} from './common';

export default function Classroom({course,api,start,onChange,onNotebook,onInterview,revision}){
  const [data,set]=useState(),[active,pick]=useState(''),[error,fail]=useState(''),[busy,save]=useState(false);
  const [completed,mark]=useState([]);
  useEffect(()=>{
    const ctl=new AbortController();
    api.course(course.id,ctl.signal).then(d=>{
      if(ctl.signal.aborted)return;
      const items=d.weeks.flatMap(w=>w.items);
      mark(items.filter(i=>i.logged).map(i=>i.id));
      pick(prev=>(items.find(i=>i.id===prev)||items.find(i=>i.id===start)||items.find(i=>!i.logged)||items[0])?.id);
      set(d);
    }).catch(e=>{if(!ctl.signal.aborted){set(null);fail(e.message)}});
    return ()=>ctl.abort();
  },[api,course.id,revision,start]);
  if(!data)return <p role="status">{error||'Loading curriculum…'}</p>;
  const items=data.weeks.flatMap(w=>w.items);
  const index=items.findIndex(i=>i.id===active),item=items[index];
  const sample=!api.readOnly&&hasAiSample(course);
  const progress=items.length?Math.round(completed.length*100/items.length):0;
  async function finish(){
    if(api.readOnly||busy||completed.includes(item.id))return;
    save(true);fail('');
    try{
      await api.complete(course.id,item.id);
      onChange();mark(prev=>[...new Set([...prev,item.id])]);
      if(item.kind==='video')api.study(course.id,'summarise',{item:item.id}).catch(()=>{
        fail('Lesson completed. Open Your Notebook to retry AI notes.');
      });
    }
    catch(e){fail(e.message)}finally{save(false)}
  }
  return <div className="lm-class">
    <div className="lm-stack">
      <CourseInfo course={course} api={api}/>
      {data.outline&&<details className="panel lm-outline"><summary>Curriculum</summary><div className="lm-text">{data.outline}</div></details>}
      {sample&&<section className="panel lm-note lm-stack">
        <small>Sample lesson · 2 min</small>
        <h2>{aiSample.title}</h2>
        <p>Learn what a model uses to spot spam, work out its precision and try three interview questions.</p>
        <div className="row lm-wrap">
          <button className="btn" onClick={()=>onNotebook(aiSample.id)}><FileText size={16}/>Open sample note</button>
          <button className="btn" onClick={()=>onInterview(aiSample.id)}>Mock interview <ArrowRight size={15}/></button>
        </div>
      </section>}
      {item?<section className="panel lm-player">
        <Material key={item.id} item={item} api={api} finish={finish}/>
        <div className="lm-stack">
          <small>{item.kind==='assignment'?'Assignment · Due '+label(item.due,true):'Session '+(index+1)+' of '+items.length}</small>
          <h2>{item.name}</h2>
          {item.body&&<div className="lm-text">{item.body}</div>}
          {item.kind==='assignment'&&!api.readOnly&&<Submission onSaved={answer=>{
            onChange();
            set(prev=>({...prev,weeks:prev.weeks.map(w=>({
              ...w,items:w.items.map(i=>i.id===item.id?{...i,answer}:i)
            }))}));
          }} key={item.id} item={item} api={api} member={course.id}/>}
          {error&&<p role="alert" className="lm-error">{error}</p>}
          <div className="between lm-wrap">
            {api.readOnly?<small>Student preview · Progress is disabled</small>:completed.includes(active)?<span className="row lm-tag complete"><Check size={14}/>Completed</span>:
              item.kind==='video'?<small>{busy?'Saving progress…':'Finish this video to unlock your weekly notebook.'}</small>:
              item.kind!=='assignment'?<button className="btn" disabled={busy} onClick={finish}><Check/>Mark complete</button>:<small>Your instructor verifies this assignment.</small>}
            {!api.readOnly&&item.kind==='video'&&completed.includes(active)&&<button className="btn" onClick={()=>onNotebook(item.week_id)}>Open weekly notebook</button>}
            {items[index+1]&&<button className="btn primary" onClick={()=>pick(items[index+1].id)}>Next lesson <ArrowRight/></button>}
          </div>
        </div>
      </section>:!sample&&<div className="panel lm-empty">Your instructor hasn’t published any sessions yet.</div>}
      {course.certificate&&<section className="panel lm-paper"><Award/><small>Certificate of completion</small><h1>{course.learner||course.student}</h1>
        <b>{course.name} · {course.intake}</b><small>{label(course.issued,true)} · {course.certificate}</small>
        <button className="btn" onClick={()=>window.print()}>Print certificate</button></section>}
      {data.posts.map(post=><section className="panel lm-note" key={post.id}><small>Batch announcement · {label(post.created,true)}</small>
        <h2>{post.name}</h2><div className="lm-text">{post.body}</div></section>)}
    </div>
    <section className="panel lm-playlist">
      {sample&&!items.length?<div className="lm-stack">
        <h2>In this lesson</h2>
        {aiSample.sessions.map(s=><span key={s.id} className="row"><FileText size={15}/>{s.title}</span>)}
        <small>Sample practice does not count towards your certificate.</small>
      </div>:<div><div className="between"><h2>Learning materials</h2><b>{progress}%</b></div>
        <span className="meter"><span style={{width:progress+'%'}}/></span>
        <small>{completed.length} of {items.length} completed</small></div>}
      {data.weeks.map(w=><details key={w.id} open>
        <summary className="row"><b>{w.module_name} · {w.name}</b><ChevronDown size={15}/></summary>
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
