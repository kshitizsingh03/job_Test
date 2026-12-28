import React,{useEffect,useState} from 'react';
import {NotebookPen,Plus,Trash2,ArrowRight} from 'lucide-react';
import {AIOrbAvatar} from '../components/ui/ai-orb-avatar';
import {label} from './common';

export default function Study({ctx,selected}){
  const {api,page,course,go,refresh}=ctx;
  const [notes,list]=useState(),[active,edit]=useState(selected),[error,fail]=useState(''),[busy,lock]=useState(false);
  const study=(action,data)=>api.study(course.id,action,data);
  useEffect(()=>{
    let live=true;
    api.study(course.id,'notes').then(d=>{if(live)list(d.notes)}).catch(e=>{if(live)fail(e.message)});
    return ()=>{live=false};
  },[api,course.id]);
  async function perform(fn){
    lock(true);fail('');
    try{await fn()}catch(e){fail(e.message)}finally{lock(false)}
  }
  const note=notes?.find(n=>n.id===active)||(active==='new'?null:notes?.[0]);
  async function change(action,data){
    await perform(async()=>{
      const {id}=await study(action,data);
      const result=await study('notes');
      list(result.notes);edit(action==='removeNote'?undefined:id);refresh();
    });
  }
  return <>
    {error&&<p role="alert">{error}</p>}
    {!notes?!error&&<p>Opening notebook…</p>:page==='Mock Interview'?
      <Interview demo={api.demo} {...{notes,note,edit,study,perform,busy,go,course}}/>:
      <div className="notebook">
        <div className="box stack">
          <button className="go" disabled={busy} onClick={()=>edit('new')}><Plus/>New note</button>
          {notes.map(n=><button key={n.id} disabled={busy} className="snippet" aria-pressed={n===note} onClick={()=>edit(n.id)}>
            <strong>{n.title}</strong><small>{label(n.updated)} · {n.body.slice(0,42)}</small></button>)}
        </div>
        <form className="box stack" key={note?.id||'new'} onSubmit={e=>{
          e.preventDefault();
          change('saveNote',{id:note?.id,title:e.currentTarget.elements.heading.value,body:e.currentTarget.elements.body.value});
        }}>
          <h2><NotebookPen/> {note?'Edit note':'New note'}</h2>
          <input aria-label="Note title" name="heading" maxLength={100} required defaultValue={note?.title} placeholder="Note title"/>
          <textarea aria-label="Notes" rows={13} name="body" maxLength={8000} required defaultValue={note?.body} placeholder="Write down key ideas, examples and questions…"/>
          <div className="actions">
            <button className="go" disabled={busy}>{busy?'Saving…':'Save note'}</button>
            {note&&<><button type="button" disabled={busy} onClick={()=>go('Mock Interview',course.id,note.id)}>Practise saved note <ArrowRight/></button>
              <button type="button" title="Delete note" disabled={busy} onClick={()=>{if(window.confirm('Permanently delete this note?'))change('removeNote',{id:note.id})}}><Trash2/></button></>}
          </div>
        </form>
      </div>}
  </>;
}

// Offline practice is deliberately labelled and never simulates a model assessment.
function practice(note){
  const point=note.body.split(/[.?!\n]/).find(s=>s.trim().length>12)?.trim().slice(0,120)||note.title;
  return ['How would you explain “'+note.title+'” to a beginner?',
    'Your notes mention “'+point+'”. What example illustrates this?',
    'How would you apply this idea in a project and test whether it worked?'];
}
function Interview({demo,notes,note,edit,study,busy,perform,go,course}){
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
    <AIOrbAvatar preset="ember" size="lg" thinking={busy}/>
    {!note?<><h2>Start with a note</h2><p>Save a topic in Your Notebook to practise three interview questions.</p>
      <button className="go" onClick={()=>go('Your Notebook',course.id)}>Write a note</button></>:
    !round?<><h2>Practise from your notes</h2>
      <label>Choose a saved note<select disabled={busy} value={note.id} onChange={e=>edit(e.target.value)}>
        {notes.map(n=><option key={n.id} value={n.id}>{n.title}</option>)}</select></label>
      <p>Answer three questions in writing. AI mode shares the selected note and your answers with the institute’s AI provider for feedback.</p>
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
