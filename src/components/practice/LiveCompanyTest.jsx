import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowRight,Check,Flag,Play,Clock3,ChevronLeft,ChartNoAxesCombined} from 'lucide-react';
import {useSteps} from '../../useSteps.js';
import {apiFetch} from '../../services/apiClient.js';
import {exerciseSet,passes} from '../../../data/practice.js';
import {questionTimer} from './questionTimer.js';
import {runSolution} from './runSolution.js';

const clock=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const display=v=>JSON.stringify(v)??'No output';
const starter=q=>'function '+q.fn+'('+q.args+') {\n  // Write your solution here\n\n}';

export function Result({result,title,done,analyse}){
  const questions=exerciseSet(result.track);
  return <div className="paper stack">
    <div className="split"><div><span className="eyebrow">Completed · {title}</span><h2>Session review</h2></div>
      <strong className="lab-score">{result.score}%</strong></div>
    {result.seconds!=null&&<small>Time used · {clock(result.seconds)} {result.switches!=null?' · Tab changes '+result.switches:''}</small>}
    {result.track==='coding'&&<p>Only test cases count towards your score. Interview responses are for your own review.</p>}
    {(result.review||[]).map((row,i)=>{
      const q=questions.find(item=>item.id===row.id)||row;
      const correct=row.correct??row.isCorrect;
      const choice=row.choice??row.selectedIndex;
      return <details key={q.id} className="review-item">
        <summary><b>{i+1}. {q.title?.replace(/^\d+\. /,'')||q.topic}</b>
          <span data-ok={correct}>{row.total?row.passed+' / '+row.total+' cases':correct?'Correct':row.choice===null||row.selectedIndex===-1?'Skipped':'Incorrect'}</span></summary>
        {row.timeMs>0&&<small>Time on question · {Math.max(.1,Math.round(row.timeMs/100)/10)} sec</small>}
        {q.question||q.statement?<p>{q.statement||q.question}</p>:
          <p>{choice!=null?'Selected option '+(choice+1):'No answer selected'}</p>}
        {q.options&&<><p>Your answer · {q.options[choice]||'Unanswered'}</p><b>Correct answer · {q.options[q.correctIndex]}</b><p>{q.explanation}</p></>}
        {q.fn&&q.inputs.map((input,n)=><p key={n}>{display(input)} → {display(q.expected[n])}</p>)}
      </details>
    })}
    {result.notes?.length>0&&<><h3>Interview notes</h3>{result.notes.map(note=><details className="review-item" key={note.id}><summary>{note.question}</summary><p>{note.text||'No response'}</p><p>{note.hint}</p></details>)}</>}
    <div className="flexline">
      {analyse&&<button className="cta" onClick={analyse}><ChartNoAxesCombined/>View track analysis</button>}
      <button className="soft" onClick={done}>Attempt history <ArrowRight/></button>
    </div>
  </div>;
}

export default function LiveCompanyTest({session,onComplete}){
  const {params,change,close}=useSteps();
  const {questions,id,started,seconds,kind}=session;
  const index=Math.max(0,Math.min(questions.length-1,Math.floor(Number(params.get('q'))||1)-1));
  const q=questions[index];
  const review=params.has('review');
  const [draft,update]=useState(()=>session.draft||{answers:{},code:{},runs:{},flags:{},switches:0});
  const {answers,code,runs,flags,switches}=draft;
  const [busy,setBusy]=useState(false);
  const [error,fail]=useState('');
  const [elapsed,tick]=useState(()=>Math.floor((Date.now()-started)/1000));
  const remaining=seconds==null?null:Math.max(0,seconds-elapsed);
  const locked=remaining===0;
  const saving=useRef(false);
  const current=useRef(draft);
  const timer=useRef(null);
  useLayoutEffect(()=>{
    session.timeMs ??= {};
    const clock=questionTimer(session.timeMs,seconds==null?Infinity:started+seconds*1000);
    timer.current=clock;
    const sync=()=>clock.visit(document.hidden||review||locked||saving.current?null:q.id);
    sync();
    document.addEventListener('visibilitychange',sync);
    return ()=>{
      clock.pause();
      document.removeEventListener('visibilitychange',sync);
    };
  },[session,q.id,review,locked,started,seconds]);
  function patch(next){
    const value={...current.current,...next};
    current.current=value;
    session.draft=value;
    update(value);
  }
  function go(i){
    fail('');change({q:i+1,review:null});
  }
  function answered(item){
    if(item.fn)return !!runs[item.id]?.values;
    if(item.options)return answers[item.id]!=null;
    return !!answers[item.id]?.trim();
  }
  const done=questions.filter(answered).length;
  useEffect(()=>{
    const timer=setInterval(()=>tick(Math.floor((Date.now()-started)/1000)),500);
    function visibility(){
      if(document.hidden&&kind==='company')patch({switches:current.current.switches+1});
    }
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      clearInterval(timer);
      document.removeEventListener('visibilitychange',visibility);
      if(kind==='company'&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    };
  },[id]);
  useEffect(()=>{
    if(locked&&!saving.current)submit();
  },[locked]);
  async function run(){
    const source=code[q.id]??starter(q);
    setBusy(true);fail('');
    try{
      const values=await runSolution(q,source);
      if(current.current.code[q.id]===source)patch({runs:{...current.current.runs,[q.id]:{values}}});
    }catch(err){fail(err.message)}finally{setBusy(false)}
  }
  async function submit(){
    if(saving.current)return;
    timer.current?.pause();
    saving.current=true;setBusy(true);fail('');
    const {answers,code,runs}=current.current;
    try{
      const used=Math.max(0,Math.min(seconds??86400,Math.floor((Date.now()-started)/1000)));
      const timeMs={...session.timeMs};
      let result;
      if(kind==='quick'){
        const row=await apiFetch('/api/student/quick-test/submit',{method:'POST',body:JSON.stringify({roleKey:session.roleKey,answers,seconds:used,timeMs})});
        result={...row,track:'quick',seconds:used};
      }else{
        const outputs={};
        for(const item of questions.filter(x=>x.fn)){
          if(runs[item.id])outputs[item.id]=runs[item.id].values;
          else if(code[item.id]?.trim()){
            try {outputs[item.id]=await runSolution(item,code[item.id])}
            catch {outputs[item.id]=[]}
          }
        }
        const row=await apiFetch('/api/student/practice',{method:'POST',body:JSON.stringify({
          id,track:kind,seconds:used,timeMs,outputs,answers:Object.fromEntries(Object.entries(answers).filter(([,v])=>typeof v==='number'))
        })});
        result={...row.attempt,seconds:row.attempt.duration_seconds,switches:kind==='company'?switches:null,
          notes:questions.filter(item=>item.hint).map(item=>({...item,text:answers[item.id]}))};
      }
      await onComplete(result);
    }catch(err){saving.current=false;fail(err.message);setBusy(false)}
  }
  return <div className="lab exam">
    <div className="split"><div><span className="eyebrow">{session.title}</span><h2>{review?'Check your answers':'Question '+(index+1)+' of '+questions.length}</h2></div>
      <div className="lab-clock" data-warning={remaining!=null&&remaining<90}><Clock3 size={16}/>{clock(remaining??elapsed)} {seconds?'left':'elapsed'}</div>
    </div>
    <div className="exam-meter"><i style={{width:100*done/questions.length+'%'}}/></div>
    <div className="exam-grid">
      <div className="paper stack">
        {review||locked?<><h2>{locked?'Time is up':done+' of '+questions.length+' answered'}</h2>
          <p>{locked?'Submitting your saved answers.':'Unanswered questions score zero. You can revisit any question before submitting.'}</p>
          {questions.map((item,n)=><button key={item.id} disabled={busy||locked} className="split review-item" onClick={()=>go(n)}>
            <span>{n+1}. {item.title?.replace(/^\d+\. /,'')||item.topic||item.type}</span>
            <span>{flags[item.id]?'Flagged · ':''}{answered(item)?'Answered':item.fn&&code[item.id]?'Runs on submit':'Unanswered'}</span>
          </button>)}
          <div className="split">{!locked&&<button className="soft" disabled={busy} onClick={()=>close('review')}>Return to test</button>}
            <button className="cta" disabled={busy} onClick={submit}>{busy?'Submitting…':locked?'Retry submission':'Submit answers'} <Check/></button>
          </div></>:<>
          <div className="split"><span className="eyebrow">{q.topic||q.type||q.difficulty}</span>
            <button className="bare" disabled={busy} onClick={()=>patch({flags:{...flags,[q.id]:!flags[q.id]}})}><Flag fill={flags[q.id]?'currentColor':'none'}/> {flags[q.id]?'Flagged':'Flag for review'}</button></div>
          <h3>{q.question||q.title.replace(/^\d+\. /,'')}</h3>
          {q.fn?<><p>{q.statement}</p><details className="review-item"><summary>Examples & constraints</summary>
            {q.examples.map(ex=><p key={ex.input}>{ex.input} → {ex.output}</p>)}{q.constraints.map(c=><small key={c}>{c}</small>)}</details>
            <label className="code-box">JavaScript<textarea spellCheck={false} rows={10} disabled={busy} value={code[q.id]??starter(q)}
              onChange={e=>patch({code:{...code,[q.id]:e.target.value},runs:{...runs,[q.id]:null}})}/></label>
            <div className="split"><button className="soft" disabled={busy||!code[q.id]?.trim()} onClick={run}><Play/>{busy?'Running…':'Run tests'}</button>
              <small>Only the outputs are submitted.</small></div>
            {runs[q.id]&&q.inputs.map((input,i)=>{
              const val=runs[q.id].values[i],ok=passes(q,val,i);
              return <div key={i} className="case-row" data-ok={ok}><b>{ok?'Passed':'Failed'} · {display(input)}</b><small>Expected {display(q.expected[i])} · Received {display(val)}</small></div>
            })}
          </>:q.options?<div className="lab-options">{q.options.map((option,i)=><button key={i} aria-pressed={answers[q.id]===i}
            onClick={()=>patch({answers:{...answers,[q.id]:i}})}><span>{'ABCD'[i]||i+1}</span>{option}</button>)}</div>:
            <><p>{q.hint}</p><textarea aria-label="Interview response" className="field" rows={6} value={answers[q.id]||''} onChange={e=>patch({answers:{...answers,[q.id]:e.target.value}})}/><small>For self-review. Your response stays in this session.</small></>}
          <div className="split">
            <button className="soft" onClick={()=>go(index-1)} disabled={index===0||busy}><ChevronLeft/>Previous</button>
            <button className="cta" disabled={busy} onClick={()=>index<questions.length-1?go(index+1):change({review:1},false,'review')}>{index<questions.length-1?'Next':'Review'} <ArrowRight/></button>
          </div>
        </>}
        {error&&<p role="alert">{error}</p>}
      </div>
      <aside className="paper stack"><b>{done} / {questions.length} answered</b>
        <div className="question-map">{questions.map((item,i)=><button key={item.id} disabled={locked||busy} data-current={index===i&&!review} data-flag={flags[item.id]} data-done={answered(item)} onClick={()=>go(i)}>{i+1}</button>)}</div>
        <small>Green means answered. An orange dot marks a flag.</small>
        {kind==='company'&&<small>Tab changes · {switches}</small>}
        {!review&&<button className="soft" disabled={busy||locked} onClick={()=>change({review:1},false,'review')}>Review answers</button>}
      </aside>
    </div>
  </div>
}
