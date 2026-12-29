import React,{useEffect,useRef,useState} from 'react';
import {Play,SkipForward,ChartColumn,ArrowRight} from 'lucide-react';
import InterviewStage from './InterviewStage';
import {createVoice} from './voice';

const label={correct:'Correct',retry:'Nice try',skipped:'Skipped'};
const score=r=>r.outcomes.filter(v=>v==='correct').length;
const stamp=r=>r.example?'Example report':new Date(r.finished).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
function practice(note){
  return note.practice||[
    'Explain '+note.sessions[0].title+' in your own words.',
    'Where could you apply this lesson?',
    'How would you check the result?'
  ];
}

// A small, explicitly labelled practice rubric for the bundled lessons only.
function demoGrade(note,i,text){
  const checks={
    sec1:[/temperature|weather/i,/three|\b3\b/i,/overfit|hold.?out|new data|test set|validation/i],
    sec2:[/eighty|80|0\.8/i,/false positive/i,/recall|trade.?off|false negative/i],
    sample:[/label.*feature|feature.*label/i,/eighty|80|0\.8/i,/false positive/i]
  };
  const rule=checks[note.sample?'sample':note.id]?.[i];
  const terms=note.sessions.map(s=>s.body).join(' ').toLowerCase().match(/[a-z]{6,}/g)||[];
  return (rule?rule.test(text):terms.some(w=>text.toLowerCase().includes(w)))?'correct':'retry';
}

function Report({report}){
  return <div className="round-report">
    <div className="round-score"><b>{score(report)} / 3</b><span>{stamp(report)} · {report.outcomes.filter(v=>v==='skipped').length} skipped</span></div>
    {report.questions.map((q,i)=><div key={i}><b data-grade={report.outcomes[i]}>{label[report.outcomes[i]]}</b> {q}</div>)}
    <p>{score(report)===3?'All three correct. Try the next week.':'Review the marked questions in this week’s notebook.'}</p>
  </div>;
}

export default function Interview({note,notes,edit,look,demo,examples,study,course,go,preparing,history,expand}){
  const [voice]=useState(()=>createVoice());
  const [phase,set]=useState('idle'),[hint,say]=useState('');
  const [turn,show]=useState(null),[result,finish]=useState(null);
  const [reports,save]=useState([]),[warning,warn]=useState('');
  const panel=useRef(null);
  useEffect(()=>{if(history)panel.current?.scrollIntoView?.({block:"nearest"})},[history,reports]);
  const token=useRef(0),timer=useRef(),locked=useRef(false);
  const sampleKey='jr-v93-practice:'+JSON.stringify([course.id,note?.id]);
  useEffect(()=>{
    let live=true;
    if(note&&demo){
      let stored=[];
      try{stored=JSON.parse(sessionStorage.getItem(sampleKey)||'[]')}catch{}
      save(examples?[...stored,{id:'example',example:true,questions:practice(note),outcomes:['correct','retry','correct']}]:stored);
    }else if(note){
      study('roundHistory',{id:note.id}).then(d=>{
        if(live)save(old=>[...old,...d.reports.filter(r=>!old.some(a=>a.id===r.id))]);
      }).catch(()=>{if(live)warn('Earlier results could not be loaded.')});
    }
    return ()=>{live=false;token.current++;clearTimeout(timer.current);voice.stop()};
  },[voice,sampleKey,demo,examples]);

  function ask(round,index){
    const key=++token.current;
    locked.current=false;
    const current={round,index},question=round.questions[index];
    show(current);set('speaking');say('Listen to the question');
    voice.speak(question,ok=>{
      if(key!==token.current)return;
      set('listening');say(ok?'Listening… Pause to finish.':'Audio unavailable. Read the question and answer aloud.');
      voice.listen(question,answer=>submit(current,answer),message=>{
        if(key===token.current){set('error');say(message)}
      });
    });
  }

  async function start(){
    const key=++token.current;
    expand(false);finish(null);say('');set('thinking');
    try{
      const round=demo?{questions:practice(note),outcomes:[]}:await study('interview',{id:note.id,startRound:true});
      if(key===token.current)ask(round,0);
    }catch(e){if(key===token.current){set('idle');say(e.message)}}
  }

  async function submit({round,index},answer){
    if(locked.current)return;
    locked.current=true;
    const key=++token.current;
    voice.stop();set('review');say(answer?'Checking your answer…':'Skipping…');
    try{
      let verdict,report;
      if(demo){
        verdict=answer?demoGrade(note,index,answer):'skipped';
        round.outcomes.push(verdict);
        if(index===2)report={...round,id:String(Date.now()),finished:new Date().toISOString()};
      }else{
        ({verdict,report}=await study('answerTurn',{id:note.id,round:round.round,index,...(answer?{answer}:{skip:true})}));
      }
      if(key!==token.current)return;
      say(label[verdict]);
      function advance(){
        if(key!==token.current)return;
        if(!report){ask(round,index+1);return}
        const next=[report,...reports.filter(r=>!r.example)].slice(0,30);
        if(demo)try{sessionStorage.setItem(sampleKey,JSON.stringify(next))}catch{}
        save([...next,...reports.filter(r=>r.example)]);
        finish(report);show(null);set('analyse');say('');
      }
      if(verdict==='skipped')advance();
      else voice.speak(label[verdict],()=>{timer.current=setTimeout(advance,700)});
    }catch(e){
      if(key===token.current){locked.current=false;set('error');say(e.message+' You can skip this question.')}
    }
  }

  const pending=phase==='thinking';
  return <div className="round-area">
    <div className="interview-room">
      <InterviewStage state={phase} look={look} active={!!turn}/>
      <section className="interview-copy">
        {!note?<><h2>{preparing?'Preparing notes…':'Start with a video'}</h2>
          <button className="go" onClick={()=>go('Your Notebook',course.id)}>Open notebook <ArrowRight/></button></>:
        turn?<section className="interview-prompt" key={turn.index}>
          <div className="question-bar"><small>Question {turn.index+1} of 3</small></div>
          <div className="question-progress">{turn.round.questions.map((_,i)=><i key={i} className={i<=turn.index?'filled':''}/>)}</div>
          <h2>{turn.round.questions[turn.index]}</h2>
          <p role="status" className="voice-cue">{hint}</p>
          <div className="actions"><button disabled={phase==='review'} onClick={()=>submit(turn)}><SkipForward/> Skip question</button></div>
        </section>:
        result?<><small>{note.title}</small><h2>Interview complete</h2><Report report={result}/>
          <button className="go" onClick={()=>{finish(null);set('idle');expand(false)}}>New interview</button></>:
        <><small>3 questions · {demo?'Demo practice':'AI practice'}</small><h2>Practise from your notes</h2>
          <label>Notebook<select value={note.id} disabled={pending} onChange={e=>edit(e.target.value)}>
            {notes.map(n=><option key={n.id} value={n.id}>{n.title}</option>)}
          </select></label>
          <p>Listen, then answer aloud. Pause for two seconds to finish each answer.</p>
          <small>Start enables the microphone after each question. Your browser may process speech online. {demo?'This demo checks keywords.':'Recognised text goes to AI for feedback.'}</small>
          {hint&&<p role="alert">{hint}</p>}
          <button className="go" onClick={start} disabled={pending}><Play/>{pending?'Preparing…':'Start'}</button>
        </>}
      </section>
    </div>
    {!turn&&!pending&&note&&<section className="round-history" ref={panel}>
      <button className="step-link" aria-expanded={history} onClick={()=>expand(!history)}><ChartColumn/> {history?'Hide results':'See results'}</button>
      {history&&<><label>Results by week<select value={note.id} onChange={e=>edit(e.target.value)}>
        {notes.map(n=><option key={n.id} value={n.id}>{n.title}</option>)}
      </select></label>
      {warning&&<p role="alert">{warning}</p>}
      {!reports.length&&!warning&&<p>No completed interviews this week.</p>}
      {reports.map(r=><details key={r.id}><summary>{stamp(r)} · {score(r)} / 3 correct</summary><Report report={r}/></details>)}</>}
    </section>}
  </div>;
}
