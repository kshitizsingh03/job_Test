import React,{useEffect,useState} from 'react';
import {NotebookPen,Plus,Trash2,ArrowRight,Pencil,StickyNote,LockKeyhole,RefreshCw,RotateCcw} from 'lucide-react';
import Sketch from './Sketch';
import Interview from './Interview';
import {aiSample,hasAiSample,samplePins} from './aiSample';
import NotebookPage from './NotebookPage';
import './notebook.css';

const palette=['lemon','mint','rose','sky'];
const weekName=w=>w.sample?'Sample':'Week '+w.position;
const recap=w=>w.sessions.map(s=>s.body).filter(Boolean).join('\n');

export default function Study({ctx,selected}){
  const {api,page,course,go}=ctx;
  const sampleAvailable=!api.readOnly&&hasAiSample(course);
  const pins=samplePins(course.id);
  const [stickies,setStickies]=useState(()=>sampleAvailable?pins.read():[]);
  const [book,load]=useState(),[active,edit]=useState(selected);
  const [error,fail]=useState(''),[busy,lock]=useState(false),[rev,retry]=useState(0);
  const [preparing,prepare]=useState(false);
  const study=(action,data)=>api.study(course.id,action,data);
  const interview=page==='Mock Interview';
  const [history,expand]=useState(false);
  const [replay,again]=useState(0);
  const [turn,flip]=useState('opening');
  function openWeek(next){
    flip(next.position<week.position?'backward':'forward');
    if(!active)flip('opening');
    if(next.id===week.id)again(n=>n+1);
    edit(next.id);
  }

  // Start with the visible week. A second viewer may already be generating its notes.
  useEffect(()=>{
    let live=true,timer,wake;
    const wait=ms=>new Promise(resolve=>{wake=resolve;timer=setTimeout(resolve,ms)});
    const fetchBook=()=>api.study(course.id,'notes');
    const current=d=>sampleAvailable&&(active===aiSample.id)
      ?aiSample:d.notes.find(w=>w.id===active)||d.notes[0];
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
  },[api,course.id,active,rev,sampleAvailable]);

  async function perform(fn){
    lock(true);fail('');
    try{await fn()}catch(e){fail(e.message)}finally{lock(false)}
  }
  const weeks=book?.notes.slice()||[];
  if(sampleAvailable){
    const sample={...aiSample,stickies};
    if(!weeks.length||selected===sample.id)weeks.push(sample);
  }
  const opened=weeks.find(w=>w.id===active);
  const week=opened||weeks[0];
  const notes=weeks.filter(recap).map(w=>({...w,title:weekName(w)+' · '+w.title}));
  const note=notes.find(n=>n.id===active)||notes[0];
  const refresh=()=>retry(n=>n+1);
  async function change(action,data,close){
    if(week.sample){
      const next=action==='removeSticky'?stickies.filter(p=>p.id!==data.id):
        data.id?stickies.map(p=>p.id===data.id?data:p):[{...data,id:String(Date.now())},...stickies];
      setStickies(next);pins.write(next);close();
      return;
    }
    await perform(async()=>{
      await study(action,{...data,week:week.id});
      close();
      load(await study('notes'));
    });
  }

  return <>
    {error&&<p role="alert">{error} <button onClick={refresh}><RefreshCw/>Try again</button></p>}
    {!book?!error&&<p role="status">Opening notebook…</p>:interview?
      <Interview key={note?.id||'start'} history={history} expand={expand} look={ctx.look} demo={!!(api.demo||note?.sample)} examples={!!api.demo} {...{notes,note,edit,study,perform,busy,go,course,preparing}}/>:
      !week?<section className="box stack">
        <h2><NotebookPen/>Your first page</h2>
        <p>Finish a video to start a notebook. Sessions from the same week will appear together here.</p>
        <button className="go" onClick={()=>go('Classroom',course.id)}>Open course <ArrowRight/></button>
      </section>:!opened?<section className="week-shelf">
        <p>Choose a week to open your notebook.</p>
        <div>{weeks.map(w=><button key={w.id} onClick={()=>openWeek(w)} className="week-cover">
          <strong>{weekName(w)}</strong><Sketch week={w}/>
          <b>{w.title}</b>
          <span>{w.sessions.length} {w.sessions.length===1?'session':'sessions'} · {w.stickies.length} sticky notes <ArrowRight/></span>
        </button>)}</div>
      </section>:<div className="folio">
        <div className="book-ribbon">
          <div className="book-tabs" aria-label="Weekly notebooks">
            <button onClick={()=>edit(null)} disabled={busy}>All weeks</button>
            {weeks.map(w=><button key={w.id} disabled={busy} onClick={()=>openWeek(w)} aria-pressed={w===week}>
              {weekName(w)} {!w.sample&&<span>{w.sessions.length}</span>}</button>)}
          </div>
          <div className="actions">
            <button className="replay-book" onClick={()=>{flip('opening');again(n=>n+1)}} aria-label="Replay notebook animation">
              <RotateCcw/> Replay
            </button>
          {!!recap(week)&&<button className="go" onClick={()=>go('Mock Interview',course.id,week.id)}>{week.sample?'Mock interview':'Practise this week'} <ArrowRight/></button>}
          </div>
        </div>
        <div className="bound" key={week.id}>
          <div key={replay} className={'book-film '+turn} aria-hidden="true">
            <div className="turning-page">
              {turn==='opening'&&<div className="leather-title">
                <NotebookPen/><small>{course.name}</small>
                <strong>{weekName(week)}</strong><span>{week.title}</span>
              </div>}
            </div>
          </div>
          <NotebookPage week={week} preparing={preparing} refresh={refresh}
            turnSheet={direction=>{flip(direction);again(n=>n+1)}}/>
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
    <p className="pin-privacy"><LockKeyhole/>{week.sample?'Sample · This tab only':'Private to you'}</p>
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
