import React,{useState,useEffect,useRef} from 'react';
import {ArrowRight,ChartNoAxesCombined,RefreshCw,Send,Target} from 'lucide-react';
import {AIOrbAvatar} from '../ui/ai-orb-avatar.tsx';
import {apiFetch} from '../../services/apiClient.js';
import {useApp} from '../../context/AppContext.jsx';

const post=(path,body={})=>apiFetch('/api/student/'+path,{method:'POST',body:JSON.stringify(body)});
function WeeklySummary({history,names}){
  const {studentDashboard:dash,entitlements}=useApp();
  const trends=dash?.campusTrends;
  const recent=history.filter(h=>Date.now()-Date.parse(h.date)<7*86400000);
  const types=[...new Set(recent.map(h=>h.track))];
  return <>
    {entitlements.weeklyReport&&<section className="paper stack">
      <div className="split"><h2>Weekly progress report</h2><span className="eyebrow">Last 7 days</span></div>
      <p>{recent.length?recent.length+' completed '+(recent.length===1?'session':'sessions')+' this week.':'No completed sessions in the last seven days.'}</p>
      {types.map(track=>{
        const group=recent.filter(h=>h.track===track);
        const average=Math.round(group.reduce((sum,h)=>sum+Number(h.score),0)/group.length);
        return <div key={track} className="lab-topic"><b>{names[track]}</b>
          <span>{group.length} {group.length===1?'attempt':'attempts'}</span>
          {entitlements.testBasedWeeklyReport&&<strong>{average}% average</strong>}</div>
      })}
    </section>}
    {entitlements.newDemandsAndRoles&&trends&&<section className="paper stack">
      <div className="split"><h2>Skills and roles in demand</h2><small>Your batch · Last 30 days</small></div>
      {!trends.roles.length?<p>No new hiring trends for this batch yet.</p>:
        ['roles','skills'].map(group=>trends[group].length>0&&<div key={group} className="stack">
          <span className="eyebrow">{group} · mentions in openings</span>
          <div className="chips">{trends[group].map(item=><span key={item.name}>{item.name} · {item.count}</span>)}</div>
        </div>)}
    </section>}
  </>;
}

function CoachQuestion(){
  const [reply,answer]=useState('');
  const [busy,wait]=useState(false);
  const [error,fail]=useState('');
  return <form className="paper stack" onSubmit={async e=>{
    e.preventDefault();
    const message=new FormData(e.currentTarget).get('message').trim();
    if(!message||busy)return;
    wait(true);answer('');fail('');
    try{answer((await post('mentor',{message})).reply)}
    catch(e){fail(e.message)}finally{wait(false)}
  }}>
    <div className="flexline"><AIOrbAvatar size="sm"/><h2>Ask your AI coach</h2></div>
    <input required maxLength={600} name="message" className="field" placeholder="How should I prepare for my target role?" aria-label="Question for your coach"/>
    <div><button className="cta" disabled={busy}>{busy?'Thinking…':'Ask a question'} <Send/></button></div>
    {reply&&<p role="status" className="coach-answer">{reply}</p>}
    {error&&<p role="alert">{error}</p>}
  </form>;
}

export default function PracticeAnalysis({history,names,practice}){
  const {entitlements}=useApp();
  const [report,show]=useState(null);
  const [error,fail]=useState('');
  const [round,retry]=useState(0);
  const pending=useRef(null);
  const key=history[0]?.id;
  useEffect(()=>{
    if(!key)return;
    let mounted=true;
    fail('');show(null);
    const request=key+'-'+round;
    if(pending.current?.request!==request)
      pending.current={request,result:post('practice/analysis')};
    pending.current.result.then(r=>{if(mounted)show(r)}).catch(e=>{if(mounted)fail(e.message)});
    return ()=>{mounted=false};
  },[key,round]);
  const again=<button className="soft" onClick={()=>retry(n=>n+1)}><RefreshCw/>Retry analysis</button>;
  return <div className="stack analysis-board">
    {!history.length||report?.attempts===0?
      <section className="paper empty-state">
        <ChartNoAxesCombined/><h2>Take your first test</h2>
        <p>After you finish, your AI coach can review the result and suggest what to practise next.</p>
        <button className="cta" onClick={practice}>Choose a test <ArrowRight/></button>
      </section>:
      error?<section className="paper stack"><p role="alert">{error}</p><div>{again}</div></section>:
      !report?<section className="paper flexline" role="status"><AIOrbAvatar size="md" thinking/>Reviewing your results…</section>:
      <>
        <section className="paper stack coach-card">
          <div className="flexline"><AIOrbAvatar size="md"/><span className="eyebrow">Job Ready · Performance review</span></div>
          <h2>{names[report.track]}{report.role?' · '+report.role:''}</h2>
          <div className="score-change"><strong>{report.score}%</strong>
            {report.change==null?'First result for this test':report.change===0?'Same score as last time':
              (report.change>0?'+':'')+report.change+' percentage points since last time'}</div>
          {report.advice?<p>{report.advice.summary}</p>:<div>
            <p>AI advice is currently unavailable. Your recorded results are shown below.</p>{again}</div>}
          {report.series.length>1&&<div className="score-bars" aria-label="Recent scores, oldest first">
            {report.series.map(({date,score},i)=><div key={i}>
              <b>{score}%</b><div><i style={{height:score+'%'}}/></div>
              <small>{new Date(date).toLocaleDateString('en-IN',{day:'numeric',month:'short'})}</small>
            </div>)}
          </div>}
        </section>
        <section className="paper stack">
          <div className="flexline"><Target/><h2>Where to focus</h2></div>
          {report.focus.length>0?<><small>Topics missed in the last {report.samples} comparable {report.samples===1?'attempt':'attempts'}</small>
            {report.focus.map(row=><div className="lab-topic" key={row.topic}><b>{row.topic}</b><small>{row.count} of {report.samples}</small></div>)}
          </>:<p>No weak topics were recorded for these attempts.</p>}
          {report.advice?.steps.map((step,i)=><div key={i} className="coach-step"><b>{i+1}</b><p>{step}</p></div>)}
          <div><button className="cta" onClick={practice}>Back to practice <ArrowRight/></button></div>
        </section>
      </>}
    <WeeklySummary history={history} names={names}/>
    {entitlements.aiAssistant&&<CoachQuestion/>}
  </div>;
}
