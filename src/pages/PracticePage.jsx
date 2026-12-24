import React,{useState,useEffect} from 'react';
import PracticeAnalysis from '../components/practice/PracticeAnalysis.jsx';
import {ChartNoAxesCombined,ArrowRight,BookOpenCheck,CheckCircle2,ChevronRight,Code2,Timer,History,Mic2,Calculator,Cpu,LockKeyhole,Monitor,Target} from 'lucide-react';
import {PRACTICE_TRACKS,exerciseSet} from '../../data/practice.js';
import {useSteps} from '../useSteps.js';
import {useApp} from '../context/AppContext.jsx';
import {apiFetch} from '../services/apiClient.js';
import LiveCompanyTest,{Result} from '../components/practice/LiveCompanyTest.jsx';
import MockInterviewArena from '../components/practice/MockInterviewArena.jsx';
import {AIOrbAvatar} from '../components/ui/ai-orb-avatar.tsx';
import '../student/practice.css';

const sections=[['practice',BookOpenCheck,'Practice'],['live',Monitor,'Company test'],['interview',Mic2,'AI interview'],['analysis',ChartNoAxesCombined,'Analysis'],['history',History,'History']];
const icons={coding:Code2,aptitude:Calculator,cs:Cpu};
const names={quick:'Role readiness',company:'Company test',interview:'AI interview',...Object.fromEntries(PRACTICE_TRACKS.map(t=>[t.id,t.title]))};
const timeLabel=n=>new Date(n).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'});
const post=(path,body)=>apiFetch('/api/student/'+path,{method:'POST',body:JSON.stringify(body)});

function Metrics({history}){
  const average=history.length?Math.round(history.reduce((sum,h)=>sum+Number(h.score),0)/history.length):null;
  return <div className="lab-metrics">
    {[['Completed',history.length],['Latest score',history.length?history[0].score+'%':'—'],['Average',average==null?'—':average+'%']].map(([title,value])=>
      <div key={title}><small>{title}</small><strong>{value}</strong></div>)}
  </div>;
}

export default function PracticePage(){
  const {studentDashboard:dash,practiceHistory:history,addPracticeAttempt,entitlements,openUpgradeModal,refreshStudentData,addToast}=useApp();
  const {params,change,close}=useSteps();
  const tab=params.get('tab')||'practice';
  const track=params.get('track')||'';
  const selected=PRACTICE_TRACKS.find(t=>t.id===track);
  const role=dash?.profile?.careerAim||dash?.aimProfile?.aimRole;
  const [waiting,setWaiting]=useState(false);
  const [failure,fail]=useState('');
  const [minutes,duration]=useState(30);
  const [agreed,agree]=useState(false);
  const {practiceSessions:sessions,setPracticeSessions:remember,practiceResults:finished,setPracticeResults:save}=useApp();
  const runId=params.get('run');
  const attemptId=params.get('attempt');
  const active=sessions[runId];
  const completed=finished[runId]||history.find(h=>h.id===runId);
  const report=history.find(h=>h.id===attemptId);
  const gaps=[...new Set([...(dash?.latestTest?.weakTopics||[]),...(dash?.gapReport?.missingSkills||[]).map(m=>m.skill)].filter(Boolean))].slice(0,4);

  function switchTab(next,extra={}){
    fail('');
    change({tab:next,run:null,q:null,review:null,track:null,attempt:null,room:null,focus:null,analysisFor:null,...extra});
  }
  function practise(track){
    if(track==='company')return switchTab('live');
    if(track==='interview')return switchTab('interview');
    switchTab('practice',{track:PRACTICE_TRACKS.some(t=>t.id===track)?track:null});
  }
  function analyse(row){
    const latest=history.find(h=>h.track===row.track&&(h.role||'')===(row.role||row.roleLabel||''));
    switchTab('analysis',{analysisFor:latest?.id});
  }
  async function start(kind){
    setWaiting(true);fail('');
    try{
      if(kind==='company'&&document.fullscreenEnabled){
        try{await document.documentElement.requestFullscreen()}catch{/* Allow a windowed test. */}
      }
      const quick=kind==='quick'?await post('quick-test/start',{}):null;
      const questions=quick?.questions||exerciseSet(kind);
      if(!questions.length)throw Error('No questions available. Please try again.');
      const id=crypto.randomUUID();
      const seconds=kind==='company'?2700:kind==='quick'?null:minutes*60;
      remember(previous=>({...previous,[id]:{id,kind,questions,roleKey:quick?.roleKey,seconds,started:Date.now(),title:names[kind]}}));
      change({run:id,q:1,review:null});
    }catch(err){fail(err.message)}finally{setWaiting(false)}
  }
  const complete=async result=>{
    // Make the server-confirmed attempt available even before the larger dashboard refresh finishes.
    const quick=result.track==='quick';
    addPracticeAttempt({
      id:quick?result.attemptId:result.id,track:result.track,score:result.score,
      date:result.completed_at||result.completedAt,seconds:result.seconds,role:result.roleLabel||null,
      weak_topics:result.weakTopics||null,
      review:quick?result.review.map(q=>({id:q.id,topic:q.topic,timeMs:q.timeMs,
        correct:q.isCorrect,choice:q.selectedIndex>=0?q.selectedIndex:null})):result.review
    });
    save(previous=>({...previous,[runId]:result}));
    remember(previous=>{
      const remaining={...previous};
      delete remaining[runId];
      return remaining;
    });
    await refreshStudentData();
  };
  if(runId){
    if(completed)return <Result result={completed} title={names[completed.track]} analyse={()=>analyse(completed)} done={()=>switchTab('history')}/>;
    if(active)return <LiveCompanyTest key={runId} session={active} onComplete={complete}/>;
    return <div className="paper stack"><h2>Practice session closed</h2><p>An unfinished session ends when you reload the page. Completed attempts are in History.</p>
      <button className="soft" onClick={()=>switchTab('history')}>Open history</button></div>;
  }

  return <div className="lab">
    <div className="lab-head">
      <div><span className="eyebrow">{role||'Placement preparation'}</span><h1>Mock practice</h1></div>
      <Metrics history={history}/>
    </div>
    <div className="lab-tabs" aria-label="Practice sections">{sections.map(([id,Icon,title])=>
      <button key={id} aria-pressed={id===tab} onClick={()=>switchTab(id)} disabled={waiting}>
        {id==='interview'?<AIOrbAvatar size="sm"/>:<Icon/>}{title}
      </button>)}</div>
    {failure&&<p role="alert">{failure}</p>}
    {tab==='practice'&&!selected&&<>
      <section className="lab-feature">
        <div><span className="eyebrow">Role readiness · 10 questions</span>
          <h2>{role?'Ready for '+role+'?':'Check your starting point'}</h2>
          <p>Find out which topics to practise next with a short multiple-choice test.</p>
          <button className="cta" disabled={waiting||!role} onClick={()=>start('quick')}>
            {waiting?'Preparing questions…':dash?.latestTest?'Retake quick test':'Start quick test'} <ArrowRight/>
          </button>
          {!role&&<p>Choose your target role in onboarding first.</p>}
        </div>
        <svg viewBox="0 0 260 190" className="lab-art" aria-hidden="true">
          <g fill="none" stroke="#b5d6c5" opacity=".3">{[53,73,93,113].map(r=><circle key={r} cx="142" cy="99" r={r}/>)}</g>
          <g transform="rotate(10 135 92)"><rect x="91" y="23" height="148" width="108" rx="12" fill="#9dc6b0"/></g>
          <g transform="rotate(-8 128 95)">
            <rect x="74" y="20" width="108" height="146" rx="12" fill="#fff8eb"/>
            <rect x="90" y="39" width="52" height="6" rx="3" fill="#2c594b"/>
            {[63,91,119].map(y=><g key={y}><circle cx="98" cy={y+5} r="8" fill="#d1e4d8"/><path d={'M94 '+(y+5)+'l3 3 6-7'} stroke="#21644b" fill="none" strokeWidth="2"/><rect x="115" y={y+2} width="45" height="5" rx="2.5" fill="#b2cabe"/></g>)}
          </g>
          <circle cx="186" cy="135" r="29" fill="#ffb377"/><path d="M174 135l8 8 15-17" fill="none" stroke="#63391c" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4"/>
        </svg>
      </section>
      <div className="split"><h2>Choose a track</h2><small>Timed sessions · 15 to 45 min</small></div>
      <div className="track-grid">{PRACTICE_TRACKS.map(t=>{
        const Icon=icons[t.id];
        return <button key={t.id} className="paper track" disabled={waiting} onClick={()=>change({track:t.id})}>
          <div className="split"><i><Icon/></i><ChevronRight/></div>
          <h3>{t.title}</h3><p>{t.subtitle}</p><small>{t.questionCount}</small>
        </button>
      })}</div>
      <section className="paper stack">
        <div className="split"><h2 className="flexline"><Target/>Focus areas</h2>
          {gaps.length>0&&!entitlements.weakPointPractice&&<button className="soft" onClick={()=>openUpgradeModal('weak_point_practice','growth_300')}><LockKeyhole/>View plans · ₹300/month</button>}
        </div>
        {!gaps.length?<p>Topics from your resume review and completed readiness tests will appear here.</p>:
          gaps.map(topic=><div key={topic} className="lab-topic"><span>{topic}</span>
            {entitlements.weakPointPractice?<button className="textlink" onClick={()=>change({track:/probab|quant|arith|math/i.test(topic)?'aptitude':/sql|databas|network|system|oop/i.test(topic)?'cs':'coding',focus:topic})}>Related practice <ArrowRight/></button>:<LockKeyhole size={15}/>}
          </div>)}
      </section>
    </>}
    {tab==='practice'&&selected&&<section className="paper stack">
      <span className="eyebrow">Set up your session</span>
      <h2>{selected.title}</h2>
      <p>{selected.subtitle}. {track==='coding'?'Run JavaScript against test cases, then practise five interview responses for self-review. Only the code is scored.':'You can review answers before submitting.'}</p>
      {params.get('focus')&&<b>Focus area · {params.get('focus')}</b>}
      <div className="chips">{exerciseSet(track).filter(q=>q.fn||q.options).map(q=><span key={q.id}>{q.title||q.topic}</span>)}</div>
      <h3>Time limit</h3><div className="flexline">{[15,30,45].map(n=>
        <button className="soft" key={n} aria-pressed={minutes===n} onClick={()=>duration(n)}>{n} min</button>)}</div>
      <div className="flexline"><button className="cta" disabled={waiting} onClick={()=>start(track)}>Start session <ArrowRight/></button>
        <button className="bare" onClick={()=>change({track:null,focus:null})}>Change track</button></div>
    </section>}
    {tab==='live'&&<div className="paper stack">
      <div className="flexline"><Timer/><b>45 minutes</b></div><h2>Company screening test</h2>
      <p>Work through a full practice assessment. The timer keeps running if you leave this tab. Your answers are submitted at the end of the countdown.</p>
      <div className="track-grid">{[['JavaScript','2 problems','50 points'],['Aptitude','5 questions','25 points'],['CS fundamentals','5 questions','25 points']].map(([name,count,pts])=>
        <div key={name} className="round"><h3>{name}</h3><small>{count} · {pts}</small></div>)}</div>
      <label className="flexline"><input type="checkbox" checked={agreed} onChange={e=>agree(e.target.checked)}/> I’m ready to start in fullscreen where supported. Tab changes are counted during practice.</label>
      <div><button className="cta" disabled={!agreed||waiting} onClick={()=>start('company')}>Begin company test <ArrowRight/></button></div>
    </div>}
    {tab==='interview'&&<section className="lab-interview">
      <MockInterviewArena defaultRole={role} onUpgrade={()=>openUpgradeModal('mock_interview','pro_400')} onToast={addToast} onSessionCompleted={refreshStudentData}/>
    </section>}
    {tab==='analysis'&&<PracticeAnalysis history={history} names={names} practice={practise}/>}
    {tab==='history'&&(report?<Result result={report} title={names[report.track]} analyse={()=>analyse(report)} done={()=>close('attempt')}/>:
      <section className="paper stack"><h2>Attempt history</h2>
        {!history.length?<div className="empty-state"><History/><h3>No completed sessions yet</h3><p>Your first result will appear here.</p><button className="soft" onClick={()=>switchTab('practice')}>Explore practice</button></div>:
        history.map(h=><div className="lab-topic" key={h.id}>
          <div><b>{names[h.track]}{h.role?' · '+h.role:''}</b><small>{timeLabel(h.date)}</small></div>
          <strong>{h.score}%</strong>{h.review&&<button className="textlink" onClick={()=>change({attempt:h.id},false,'attempt')}>Review <ChevronRight/></button>}
          {h.track==='interview'&&<button className="textlink" onClick={()=>change({tab:'interview',room:h.id})}>Interview <ChevronRight/></button>}
        </div>)}
      </section>)}
  </div>
}
