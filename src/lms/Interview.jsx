import React,{useEffect,useRef,useState} from 'react';
import {ArrowRight,Mic,Volume2,Square,Play} from 'lucide-react';
import InterviewStage from './InterviewStage';

const criteria=['Accuracy','Application','Reasoning'];
const levels=['Revisit','Developing','Strong'];
const language=text=>/[\u0900-\u097F]/.test(text)?'hi-IN':'en-IN';

function practice(note){
  if(note.practice?.length===3)return note.practice;
  const [first,second]=note.sessions.filter(s=>s.body);
  return [
    'How would you explain “'+first.title+'” to a new team member?',
    'Describe a project where you would apply what you learned in “'+(second||first).title+'”. What would you do first?',
    'Imagine your approach gave an unexpected result. What would you check, and how would you decide what to change?'
  ];
}

// Keep microphone use opt-in. Spoken text goes only to the connected review action, never to the UI.
function useAudio(){
  const output=useRef(null),input=useRef(null),sample=useRef(''),mounted=useRef(false);
  const [status,set]=useState('idle'),[warning,warn]=useState('');
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  const canRead=!!(window.speechSynthesis&&window.SpeechSynthesisUtterance);
  function stop(){
    const line=output.current,listener=input.current;
    input.current=output.current=null;
    if(line)window.speechSynthesis.cancel();
    if(listener)try{listener.abort()}catch{}
  }
  function reset(){
    stop();sample.current='';set('idle');warn('');
  }
  useEffect(()=>{
    mounted.current=true;
    const suspend=()=>{if(document.hidden&&(input.current||output.current))reset()};
    document.addEventListener('visibilitychange',suspend);
    return ()=>{mounted.current=false;document.removeEventListener('visibilitychange',suspend);stop();sample.current=''};
  },[]);
  // Start and Next call this from the click handler. A delayed AI response must never speak after exit.
  function read(question,fresh=false){
    if(!mounted.current)return;
    stop();warn('');
    if(fresh)sample.current='';
    const after=sample.current?'ready':'idle';
    set(after);
    if(!canRead||document.hidden||(!fresh&&status==='speaking'))return;
    try{
      const line=new window.SpeechSynthesisUtterance(question);
      output.current=line;
      line.lang=language(question);
      line.onend=()=>{if(output.current===line){output.current=null;set(after)}};
      line.onerror=()=>{if(output.current===line){line.onend();warn('Audio did not start. Tap Read aloud to retry.')}};
      set('speaking');
      window.speechSynthesis.speak(line);
    }catch{
      output.current=null;set(after);warn('Read aloud is unavailable on this device.');
    }
  }
  function listen(question){
    if(input.current){
      try{input.current.stop()}catch{reset();warn('Please try again or continue without the mic.')}
      return;
    }
    reset();
    try{
      const listener=new Recognition();
      input.current=listener;
      listener.lang=language(question);
      listener.continuous=true;
      listener.interimResults=false;
      listener.onresult=e=>{
        if(input.current!==listener)return;
        sample.current=Array.from(e.results).filter(r=>r.isFinal).map(r=>r[0].transcript).join(' ').trim();
      };
      listener.onend=()=>{
        if(input.current!==listener)return;
        input.current=null;
        if(sample.current&&sample.current.length<=1200){set('ready');return}
        warn(sample.current?'Please try a shorter answer.':'No speech detected. Try again or continue without the mic.');
        sample.current='';set('idle');
      };
      listener.onerror=()=>{
        if(input.current!==listener)return;
        reset();warn('Voice input unavailable. You can continue without the mic.');
      };
      listener.start();set('listening');
    }catch{
      reset();warn('Voice input unavailable. You can continue without the mic.');
    }
  }
  return {status,warning,canRead,canListen:!!Recognition,sample,read,listen,reset};
}

export default function Interview({look,demo,notes,note,edit,study,busy,perform,go,course,preparing,error}){
  const [questions,start]=useState(null),[n,step]=useState(0),[result,finish]=useState(null);
  const [scored,enable]=useState(false),[turn,answer]=useState(false);
  const answers=useRef([]);
  const audio=useAudio();
  const talking=audio.status==='speaking',listening=audio.status==='listening',ready=audio.status==='ready';
  const question=questions?.[n];
  const pose=busy?(questions?'review':'thinking'):talking?'speaking':result?'analyse':
    listening||turn?'listening':questions?'reading':error?'error':preparing?'thinking':'idle';
  function clear(){
    audio.reset();answers.current=[];answer(false);enable(false);
  }
  function begin(list){
    if(!Array.isArray(list)||list.length!==3||list.some(q=>typeof q!=='string'||!q.trim())){
      throw Error('Interview questions are unavailable. Try again.');
    }
    start(list);step(0);answer(false);
    audio.read(list[0],true);
  }
  function launch(){
    if(busy)return;
    if(demo){begin(practice(note));return}
    perform(async()=>begin((await study('interview',{id:note.id})).questions));
  }
  function next(){
    if(busy||(scored&&!ready))return;
    if(n<2){
      if(scored)answers.current.push({question,answer:audio.sample.current});
      answer(false);step(n+1);audio.read(questions[n+1],true);return;
    }
    if(!scored){clear();finish([]);return}
    perform(async()=>{
      const response=await study('interview',{id:note.id,ratingsOnly:true,
        answers:[...answers.current,{question,answer:audio.sample.current}]}).catch(()=>({}));
      const ratings=response?.ratings;
      if(!Array.isArray(ratings)||ratings.length!==3||!ratings.every(x=>Number.isInteger(x)&&levels[x])){
        throw Error('Could not review this round. Retry or finish without a review.');
      }
      clear();finish(ratings);
    });
  }
  return <div className="interview-room">
    <InterviewStage state={pose} look={look} active={!!questions&&!result}/>
    <section className="interview-copy">
      {!note?<><h2>{preparing?'Preparing your interview…':'Start with a video'}</h2>
        <p>Complete a video with a transcript to practise from your weekly notes.</p>
        <button className="go" onClick={()=>go('Your Notebook',course.id)}>Open notebook <ArrowRight/></button></>:
      !questions?<><small>3 questions · Spoken practice</small><h2>Practise from your notes</h2>
        <label>Notebook<select disabled={busy} value={note.id} onChange={e=>edit(e.target.value)}>
          {notes.map(n=><option key={n.id} value={n.id}>{n.title}</option>)}</select></label>
        <p>{audio.canRead?'Press Start to hear the first question.':'Press Start to see the first question.'} Answer aloud, then choose Next question.</p>
        {!demo&&audio.canListen&&<label className="audio-option"><input type="checkbox" checked={scored}
          onChange={e=>enable(e.target.checked)} disabled={busy}/>Use mic for AI ratings</label>}
        {scored?<p>Your browser’s speech service may process audio online. The LMS sends recognised text for AI review after all three questions.</p>:
          <small>Microphone off · No recording</small>}
        <div className="actions">
          <button className="go" disabled={busy} onClick={launch}>
            <Play size={16} fill="currentColor"/>{busy?'Preparing…':'Start'}
          </button>
          {!demo&&!scored&&<button disabled={busy} onClick={()=>begin(practice(note))}>Self-practice</button>}
        </div></>:
      result?<><small>3 of 3 questions</small><h2>Interview complete</h2>
        {result.map((level,i)=><div className="score-row" key={i}>{criteria[i]}<b>{levels[level]}</b></div>)}
        <div className="actions">
          <button className="go" onClick={()=>{clear();start(null);step(0);finish(null)}}>Practise again</button>
          <button onClick={()=>go('Your Notebook',course.id,note.id)}>Open notebook</button>
        </div></>:
      <section key={n} className="interview-prompt">
        <div className="question-bar"><small>Question {n+1} of 3</small>
          {audio.canRead&&<button disabled={busy||listening} onClick={()=>{answer(false);audio.read(question)}}>
            {talking?<Square/>:<Volume2/>}{talking?'Stop audio':'Read aloud'}</button>}
        </div>
        <div className="question-progress" aria-hidden="true">{questions.map((q,i)=><i className={i<=n?'filled':''} key={i}/>)}</div>
        <h2 aria-live="polite">{question}</h2>
        {audio.warning&&<p role="status" className="audio-alert">{audio.warning}</p>}
        <div className="actions">
          {scored?<button className={listening?'active':''} disabled={busy} onClick={()=>audio.listen(question)}>
            {listening?<Square/>:<Mic/>}{listening?'Stop mic':ready?'Try again':'Start mic'}</button>:
            !turn&&<button onClick={()=>{audio.reset();answer(true)}}>My turn</button>}
          <button className="go" disabled={busy||(scored&&!ready)} onClick={next}>
            {busy?'Reviewing…':n===2?'Finish interview':'Next question'}<ArrowRight/></button>
        </div>
        {scored&&<button disabled={busy} className="step-link" onClick={clear}>Continue without mic</button>}
      </section>}
    </section>
  </div>;
}
