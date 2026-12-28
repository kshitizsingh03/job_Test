import React,{useEffect,useState} from 'react';
import {NotebookPen,Plus,Trash2,ArrowRight,Pencil,StickyNote,Sparkles,LockKeyhole,RefreshCw} from 'lucide-react';
import {AIOrbAvatar} from '../components/ui/ai-orb-avatar';
import './notebook.css';

const palette=['lemon','mint','rose','sky'];
const weekName=w=>'Week '+w.position;
const recap=w=>w.sessions.map(s=>s.body).filter(Boolean).join('\n');

export default function Study({ctx,selected}){
  const {api,page,course,go}=ctx;
  const [book,load]=useState(),[active,edit]=useState(selected);
  const [error,fail]=useState(''),[busy,lock]=useState(false),[rev,retry]=useState(0);
  const [preparing,prepare]=useState(false);
  const study=(action,data)=>api.study(course.id,action,data);
  const interview=page==='Mock Interview';

  // Start with the visible week. A second viewer may already be generating its notes.
  useEffect(()=>{
    let live=true,timer,wake;
    const wait=ms=>new Promise(resolve=>{wake=resolve;timer=setTimeout(resolve,ms)});
    const fetchBook=()=>api.study(course.id,'notes');
    const current=d=>d.notes.find(w=>w.id===active)||d.notes[0];
    async function open(){
      fail('');prepare(false);
      let data=await fetchBook();
      if(!live)return;
      load(data);
      const pending=current(data)?.sessions.filter(s=>s.ready&&!s.body)||[];
      if(!pending.length)return;
      prepare(true);
      for(const s of pending){
        if(!live)return;
        if(!s.processing){
          try{await api.study(course.id,'summarise',{item:s.id})}
          catch(e){if(live)fail(e.message);break}
        }
      }
      for(let i=0;live&&i<6;i++){
        if(i)await wait(2500);
        if(!live)return;
        data=await fetchBook();
        if(!live)return;
        load(data);
        if(!current(data)?.sessions.some(s=>s.processing&&!s.body))break;
      }
    }
    open().catch(e=>{if(live)fail(e.message)}).finally(()=>{if(live)prepare(false)});
    return ()=>{live=false;clearTimeout(timer);wake?.()};
  },[api,course.id,active,rev]);

  async function perform(fn){
    lock(true);fail('');
    try{await fn()}catch(e){fail(e.message)}finally{lock(false)}
  }
  const week=book?.notes.find(w=>w.id===active)||book?.notes[0];
  const notes=book?.notes.map(w=>({...w,title:weekName(w)+' · '+w.title,body:recap(w)})).filter(w=>w.body)||[];
  const note=active?notes.find(n=>n.id===active):notes[0];
  const refresh=()=>retry(n=>n+1);
  async function change(action,data,close){
    await perform(async()=>{
      await study(action,{...data,week:week.id});
      close();
      load(await study('notes'));
    });
  }

  return <>
    {error&&<p role="alert">{error} <button onClick={refresh}><RefreshCw/>Try again</button></p>}
    {!book?!error&&<p role="status">Opening notebook…</p>:interview?
      <Interview demo={api.demo} {...{notes,note,edit,study,perform,busy,go,course,preparing}}/>:
      !week?<section className="box stack">
        <h2><NotebookPen/>Your first page</h2>
        <p>Finish a video to start a notebook. Sessions from the same week will appear together here.</p>
        <button className="go" onClick={()=>go('Classroom',course.id)}>Open course <ArrowRight/></button>
      </section>:<div className="folio">
        <div className="book-ribbon">
          <div className="book-tabs" aria-label="Weekly notebooks">
            {book.notes.map(w=><button key={w.id} disabled={busy} onClick={()=>edit(w.id)} aria-pressed={w===week}>
              {weekName(w)} <span>{w.sessions.length}</span></button>)}
          </div>
          {!!recap(week)&&<button className="go" onClick={()=>go('Mock Interview',course.id,week.id)}>Practise this week <ArrowRight/></button>}
        </div>
        <div className="bound" key={week.id}>
          <article className="ruled">
            <div className="paper-meta"><span>{weekName(week)} · {week.module}</span><span><Sparkles/>AI notes</span></div>
            <h2>{week.title}</h2>
            {week.sessions.map((s,i)=><section key={s.id} className="lesson-notes">
              <h3><em>{String(i+1).padStart(2,'0')}</em>{s.title}</h3>
              {s.body?<ul>{s.body.split(/\n+/).filter(line=>line.trim()).map((line,j)=>
                <li key={j}>{line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/,'')}</li>)}</ul>:
                !s.ready?<p>Transcript pending. <button onClick={refresh}><RefreshCw/>Check again</button></p>:
                preparing?<p role="status">Preparing your short notes…</p>:<button onClick={refresh}><RefreshCw/>Check AI notes</button>}
            </section>)}
            <div className="paper-foot">Based on your completed videos · Check key facts against the lesson</div>
          </article>
          <StickyPage key={week.id} {...{week,change,busy}}/>
        </div>
      </div>}
    {!interview&&book?.legacy?.length>0&&<details className="box legacy"><summary>Earlier personal notes · Read only</summary>
      {book.legacy.map((n,i)=><section key={i}><h2>{n.title}</h2><p>{n.body}</p></section>)}</details>}
  </>;
}

function StickyPage({week,change,busy}){
  const [draft,compose]=useState(null);
  const close=()=>compose(null);
  function submit(e){
    e.preventDefault();
    const body=e.currentTarget.elements.body.value.trim();
    if(body)change('sticky',{id:draft.id,colour:draft.colour,body},close);
  }
  return <aside className="pin-page">
    <div className="pin-title"><h2><StickyNote/>Sticky notes</h2>
      <button disabled={busy||!!draft} onClick={()=>compose({colour:palette[week.stickies.length%4]})}><Plus/>Add sticky</button></div>
    <p className="pin-privacy"><LockKeyhole/>Private to you</p>
    {draft&&<form className={'pin '+draft.colour} onSubmit={submit}>
      <textarea name="body" aria-label="Sticky note" maxLength={500} required rows={5} autoFocus defaultValue={draft.body} placeholder="A question, a reminder, an example…"/>
      <div className="swatches">{palette.map(colour=><button type="button" key={colour} aria-label={colour}
        className={colour} aria-pressed={colour===draft.colour} onClick={()=>compose({...draft,colour})}/>)}</div>
      <div className="actions"><button disabled={busy}>Save sticky</button>
        <button type="button" disabled={busy} onClick={close}>Cancel</button></div>
    </form>}
    {!draft&&!week.stickies.length&&<div className="pin-hint">Pin a thought to this week.<br/>Your AI notes stay on the other page.</div>}
    {week.stickies.filter(p=>p.id!==draft?.id).map(p=><article className={'pin '+p.colour} key={p.id}>
      <p>{p.body}</p><div className="actions">
        <button aria-label="Edit sticky" disabled={busy||!!draft} onClick={()=>compose(p)}><Pencil/></button>
        <button aria-label="Delete sticky" disabled={busy||!!draft} onClick={()=>{
          if(window.confirm('Delete this sticky note?'))change('removeSticky',{id:p.id},close);
        }}><Trash2/></button>
      </div>
    </article>)}
  </aside>;
}

function Voice({busy}){
  const bars=Array.from({length:11},(_,i)=><i key={i} style={{'--beat':i}}/>);
  return <div className="voice-intro" aria-hidden="true">
    <div>{bars}</div><AIOrbAvatar preset="ember" size="lg" thinking={busy}/><div>{bars}</div>
  </div>;
}

// Offline practice is deliberately labelled and never simulates a model assessment.
function practice(note){
  const point=note.body.split(/[.?!\n]/).find(s=>s.trim().length>12)?.trim().slice(0,120)||note.title;
  return ['How would you explain “'+note.title+'” to a beginner?',
    'Your notes mention “'+point+'”. What example illustrates this?',
    'How would you apply this idea in a project and test whether it worked?'];
}
function Interview({demo,notes,note,edit,study,busy,perform,go,course,preparing}){
  const [round,start]=useState(null),[answers,add]=useState([]),[feedback,review]=useState('');
  const n=answers.length;
  async function submit(e){
    e.preventDefault();
    const answer=e.currentTarget.elements.answer.value.trim();
    if(!answer)return;
    const all=[...answers,{question:round.questions[n],answer}];
    if(all.length!==3){add(all);return}
    await perform(async()=>{
      const report=round.local?'Compare each answer with your note below. Check for a definition, an example and a way to measure the outcome.':
        (await study('interview',{id:note.id,answers:all})).feedback;
      review(report);add(all);
    });
  }
  return <div className="box stack practice">
    <Voice busy={busy}/>
    {!note?<><h2>{preparing?'Preparing your interview…':'Start with a video'}</h2><p>Complete a video with a transcript. Practise three questions from its weekly AI notes.</p>
      <button className="go" onClick={()=>go('Your Notebook',course.id)}>Open notebook</button></>:
    !round?<><h2>Practise from your notes</h2>
      <label>Choose a week<select disabled={busy} value={note.id} onChange={e=>edit(e.target.value)}>
        {notes.map(n=><option key={n.id} value={n.id}>{n.title}</option>)}</select></label>
      <p>Answer three questions in writing. AI mode uses the selected week’s summaries and your answers. Your sticky notes stay private.</p>
      <div className="actions">
        <button className="go" disabled={busy} onClick={()=>start({questions:practice(note),local:true})}>Self-practice</button>
        {!demo&&<button className="go" disabled={busy} onClick={()=>perform(async()=>start(await study('interview',{id:note.id})))}>
          {busy?'Preparing…':'Start AI interview'}<ArrowRight/></button>}
      </div></>:
      feedback?<><h2>{round.local?'Self-review':'Interview feedback'}</h2><p className="body">{feedback}</p>
        {answers.map((a,i)=><section key={i}><strong>{a.question}</strong><p className="body">{a.answer}</p></section>)}
        <details><summary>Original note</summary><p className="body">{note.body}</p></details>
        <button className="go" onClick={()=>{start(null);add([]);review('')}}>Practise again</button></>:
      <form key={n} className="stack" onSubmit={submit}>
        <small>Question {n+1} of 3 · {note.title}</small><h2>{round.questions[n]}</h2>
        <textarea aria-label="Your answer" rows={6} name="answer" required maxLength={1200} placeholder="Answer in your own words…"/>
        <button className="go" disabled={busy}>{busy?'Reviewing…':n===2?'Review answers':'Next question'}<ArrowRight/></button>
      </form>}
  </div>;
}
