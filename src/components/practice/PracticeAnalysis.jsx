import React,{useState,useEffect,useRef,useMemo} from 'react';
import {ArrowRight,ChartNoAxesCombined,RefreshCw,Send,ChevronDown} from 'lucide-react';
import {AIOrbAvatar} from '../ui/ai-orb-avatar.tsx';
import {apiFetch} from '../../services/apiClient.js';
import {useApp} from '../../context/AppContext.jsx';

import {testGroups,practiceInsights} from '../../../data/practiceInsights.js';
import {ProgressCharts} from './ProgressCharts.jsx';
import {useSteps} from '../../useSteps.js';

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

function PerformanceReview({history,selected,names,groups,choose,practice,requests}){
  const [answer,show]=useState(null);
  const [error,fail]=useState('');
  const [round,retry]=useState(0);
  const metrics=useMemo(()=>practiceInsights(history,selected),[history,selected]);
  const key=selected.id;
  useEffect(()=>{
    let mounted=true;
    fail('');show(null);
    // Keep fast track switches and React Strict Mode from submitting duplicate reviews.
    const cache=requests.current;
    if(!cache.has(key))cache.set(key,post('practice/analysis',{groupId:key}));
    cache.get(key).then(report=>{
      if(!report.advice)cache.delete(key);
      if(mounted)show(report);
    }).catch(err=>{
      cache.delete(key);
      if(mounted)fail(err.message);
    });
    return ()=>{mounted=false};
  },[key,round,requests]);
  const title=row=>names[row.track]+(row.role?' · '+row.role:'');
  const busy=!answer&&!error;
  const advice=answer?.advice;
  const wrong=metrics.topics.find(t=>t.wrong);
  const gaps=metrics.topics.filter(t=>t.skipped>0);
  const focus=wrong?.topic||gaps[0]?.topic||metrics.focus[0]?.topic;
  const fallback=wrong?'Review '+wrong.topic+' first. Try a similar question and explain each step before you check the answer.':
    focus?'Try a question on '+focus+' again before your next timed test.':
    metrics.topics.length?'All recorded answers in this breakdown were correct. Try a harder question and check that you can explain the solution.':
    'Complete another test in the same track to compare your results.';
  const track=selected.track;
  return <>
    <section className="paper coach-card">
      <div className="split">
        <div className="flexline"><AIOrbAvatar size="md" thinking={busy}/><span className="eyebrow">Job Ready · Performance review</span></div>
        {groups.length>1&&<label className="analysis-select">
          <select value={key} onChange={event=>choose(event.target.value)} aria-label="Choose test for analysis">
            {groups.map(row=><option key={row.id} value={row.id}>{title(row)}</option>)}
          </select><ChevronDown size={16}/>
        </label>}
      </div>
      <h2>{title(selected)}</h2>
      <div className="coach-review" aria-live="polite">
        {busy?<p role="status">Your AI coach is reviewing your results…</p>:advice?<p>{advice.summary}</p>:
          <div className="flexline"><small>{error||'AI coaching is unavailable. You can still explore your scores and topics.'}</small>
            <button className="textlink" onClick={()=>retry(n=>n+1)}><RefreshCw/>Retry analysis</button></div>}
      </div>
    </section>
    <ProgressCharts report={metrics}/>
    <section className="paper stack">
      <h2>{advice?'Your AI practice plan':'What to practise next'}</h2>
      {(advice?.steps||[fallback]).map((step,i)=><div key={i} className="coach-step"><b>{i+1}</b><p>{step}</p></div>)}
      <div><button className="cta" onClick={()=>practice(track)}>
        {track==='aptitude'?'Practise aptitude':track==='company'?'Set up company test':track==='interview'?'Open AI interview':'Back to practice'} <ArrowRight/>
      </button></div>
    </section>
  </>;
}

export default function PracticeAnalysis({history,names,practice}){
  const {entitlements}=useApp();
  const {params,change}=useSteps();
  const requests=useRef(new Map());
  const groups=useMemo(()=>testGroups(history),[history]);
  const selected=groups.find(g=>g.id===params.get('analysisFor'))||groups[0];
  return <div className="stack analysis-board">
    {!selected?<section className="paper empty-state">
      <ChartNoAxesCombined/><h2>Take your first test</h2>
      <p>Finish a test to see your score, answer speed and topics to practise.</p>
      <button className="cta" onClick={()=>practice()}>Choose a test <ArrowRight/></button>
    </section>:<PerformanceReview key={selected.id} {...{history,names,practice,selected,groups,requests}}
      choose={id=>change({analysisFor:id})}/>}
    <WeeklySummary history={history} names={names}/>
    {entitlements.aiAssistant&&<CoachQuestion/>}
  </div>;
}
