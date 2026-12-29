import React,{useState,useEffect} from 'react';
import {ChevronRight,Award,CalendarDays,LockKeyhole,BriefcaseBusiness} from 'lucide-react';
import {label,price,percent} from './common';

export default function StudentTools({ctx}){
  const {courses,course,page,name,data,activity,today,go,api,refresh}=ctx;
  const [msg,tell]=useState('');
  const [opening,lock]=useState(false);
  if(page==='Peer Evaluations')return <PeerReview ctx={ctx}/>;
  if(page==='Communities'){
    const posts=activity.filter(a=>a.kind==='post'&&a.member===course.id);
    return <div className="stack">
      <p className="visitor-space">{course.intake} · Only instructors can post here.<span data-aimo="visit"/></p>
      {posts.length===0&&<section className="box">Updates from your instructor will appear here.</section>}
      {posts.map(item=><article key={item.id} className="box stack">
        <small className="visitor-space">{course.tutor||'Instructor'} · {label(item.created,true)}<span data-aimo="visit"/></small>
        <h2>{item.name}</h2><p className="body">{item.body}</p>
      </article>)}
    </div>;
  }
  if(page==='Profile')return <div className="box stack">
    <h2>{name}</h2><p>{data.user.email} · {data.institute}</p>
    <form className="stack" onSubmit={async e=>{
      e.preventDefault();
      try{await api.study(course.id,'goal',{body:e.currentTarget.elements.goal.value});refresh();tell('Goal saved.')}catch(err){tell(err.message)}
    }}>
      <label>My goal for {course.name}<input name="goal" required maxLength={160} placeholder="What would you like to learn?" defaultValue={course.study_goal}/></label>
      <button className="go">Save goal</button><p role="status">{msg}</p>
    </form>
  </div>;
  if(page==='Help')return <div className="box stack">
    <h2>Learning help</h2>
    {[['Missing a course?','Confirm your enrolled Google email in Profile. Ask your institute to check the batch and whether access is paused.'],
      ['How do I submit work?','Open Exams, choose an assignment and submit your answer in the lesson. Your instructor reviews the submission.'],
      ['Where is my certificate?','Once every required lesson and assignment is approved, your instructor can issue your certificate. Open Certificates to print it.'],
      ['Where do my notes come from?','Finish a video. Your Notebook groups AI summaries by week using transcripts from your instructor. You can add private sticky notes.'],
      ['What is Peer Evaluation?','Students in the same batch can share work and give each other feedback. This is separate from instructor grading.']].map(([q,a])=>
        <details key={q}><summary>{q}</summary><p>{a}</p></details>)}

  </div>;
  if(['Memberships','My Purchases','Certificates'].includes(page)){
    const list=courses.filter(c=>page!=='Certificates'||c.certificate);
    return <div className="stack">
      {page==='Memberships'&&<>
        <section className="box line">
          <div><h2><BriefcaseBusiness/>Job Ready</h2><p>{data.jobReady?data.jobTier==='free'?'Free Starter · Paid tools require an upgrade.':'Active paid membership':'Unavailable for this account or institute.'}</p></div>
          {data.jobReady?<button className="go" disabled={opening} onClick={async()=>{
            lock(true);tell('');
            try{await api.openJob()}catch(e){tell(e.message)}finally{lock(false)}
          }}>{opening?'Opening…':'Open Job Ready'}<ChevronRight/></button>:<span className="actions"><LockKeyhole/>Locked</span>}
        </section>
        {msg&&<p role="alert">{msg}</p>}
      </>}
      {!list.length&&<p className="box">Certificates will appear here once your instructor issues them.</p>}
      {list.map(c=><div key={c.id} className="box line">
        <div><h2>{c.name}</h2><p>{c.intake} · {page==='Certificates'?'Issued '+label(c.issued,true):
          page==='My Purchases'?c.fee?price(c.paid)+' paid · '+price(c.fee-c.paid)+' due':'Free enrolment':
            'Active since '+label(c.enrolled,true)+' · '+percent(c)+'% complete'}</p></div>
        <button onClick={()=>go('Classroom',c.id)}>{page==='Certificates'?<><Award/>View & print</>:'Open course'}<ChevronRight/></button>
      </div>)}
    </div>;
  }
  const starts=courses.map(c=>({id:c.id,member:c.id,name:'Batch starts',due:c.start})).filter(c=>c.due);
  const exams=activity.filter(a=>a.kind==='assignment');
  const dated=[...starts,...exams].sort((a,b)=>a.due.localeCompare(b.due));
  const entries=page==='Calendar'?dated:page==='Exams'?exams:activity.filter(a=>a.kind==='post');
  return <div className="stack">
    {!entries.length&&<div className="box">Your instructor hasn’t posted any {page==='Exams'?'assignments':page==='Calendar'?'dates':'announcements'} yet.</div>}
    {entries.map(a=><section key={a.id} className="box stack">
      <small className="visitor-space">{page==='Announcements'&&<span data-aimo="visit"/>}{courses.find(c=>c.id===a.member)?.name} · {label(a.due||a.created,true)} {today===a.due?' · Today':''}</small>
      <h2>{page==='Calendar'&&<CalendarDays/>}{a.name}</h2>
      {a.body&&<p className="body">{a.body}</p>}
      {a.kind==='assignment'&&<small>{a.completed?'Approved':a.submitted?'Submitted':a.due<today?'Past due':'Open assignment'}</small>}
      <button onClick={()=>go('Classroom',a.member,a.kind==='assignment'?a.id:null)}>{a.kind==='assignment'?'View assignment':'Open course'} <ChevronRight/></button>
    </section>)}
  </div>;
}

function PeerReview({ctx}){
  const kind='peer';
  const {api,course}=ctx;
  const [items,set]=useState([]),[parent,reply]=useState(null),[error,fail]=useState(''),[busy,lock]=useState(false),[rev,refresh]=useState(0);
  useEffect(()=>{
    let live=true;
    api.study(course.id,'messages',{kind}).then(r=>{if(live)set(r.messages)}).catch(e=>{if(live)fail(e.message)});
    return ()=>{live=false};
  },[api,course.id,kind,rev]);
  async function post(e){
    e.preventDefault();
    const form=e.currentTarget;
    lock(true);fail('');
    try{
      await api.study(course.id,'post',{kind,body:form.elements.body.value,parent:parent?.id});
      form.reset();reply(null);refresh(n=>n+1);
    }catch(e){fail(e.message)}finally{lock(false)}
  }
  return <div className="stack">
    <form className="box stack" onSubmit={post}>
      <p>Share your work or review a classmate’s submission. Feedback is visible to this batch and does not affect your grades.</p>
      {parent&&<button type="button" onClick={()=>reply(null)}>Replying to {parent.name} · Cancel</button>}
      <textarea name="body" rows={4} maxLength={1600} aria-label="Message" placeholder="Write your message…" required/>
      <div className="actions"><button className="go" disabled={busy}>{parent?'Send feedback':'Share work'}</button>
        <button type="button" onClick={()=>refresh(n=>n+1)}>Refresh</button></div>
      {error&&<p role="alert">{error}</p>}
    </form>
    {items.map(m=><article className="box stack" key={m.id}><small>{m.mine?'You':m.name} · {label(m.created,true)}</small>
      {m.parent&&<blockquote>{items.find(i=>i.id===m.parent)?.body?.slice(0,120)||'Earlier message'}</blockquote>}
      <p className="body">{m.body}</p>
      {!m.parent&&<button onClick={()=>{reply(m);window.scrollTo(0,0)}}>Give feedback</button>}
    </article>)}
  </div>;
}
