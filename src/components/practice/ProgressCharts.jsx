import React,{useId,useState} from 'react';
import {ChartNoAxesCombined,Timer,Target} from 'lucide-react';
import './progress.css';

const date=(value,detail=false)=>new Date(value).toLocaleString('en-IN',{
  day:'numeric',month:'short',...(detail?{hour:'2-digit',minute:'2-digit'}:{})
});
function duration(value){
  if(value==null)return '—';
  if(value<60)return value+'s';
  const t=Math.round(value);
  return Math.floor(t/60)+'m'+(t%60?' '+t%60+'s':'');
}
const label=(value,metric)=>metric==='score'?value+'%':duration(value);
const sectionNames={aptitude:'Aptitude',coding:'Coding',cs:'CS fundamentals'};

function Trend({series,metric,track}){
  const gradient='fill-'+useId().replace(/[^a-z0-9]/gi,'');
  const points=series.filter(p=>p[metric]!=null);
  const [selection,select]=useState(null);
  const score=metric==='score';
  const total=metric==='seconds';
  const unit=track==='coding'?'coding problem':track==='company'?'MCQ':'question';
  const title=score?'Test score':total?'Session duration':'Answer speed';
  const Icon=score?ChartNoAxesCombined:Timer;
  const latest=points.at(-1);
  const current=points.find(p=>p.id===selection)||latest;
  const index=points.indexOf(current);
  const difference=index>0?Math.round((current[metric]-points[index-1][metric])*10)/10:null;
  const change=difference==null?'First recorded':difference===0?'No change':
    score?(difference>0?'+':'')+difference+' pts':
      duration(Math.abs(difference))+(total?(difference<0?' shorter':' longer'):(difference<0?' faster':' slower'));
  const top=score?100:Math.max(2,Math.ceil(Math.max(0,...points.map(p=>p[metric]))/2)*2);
  const coords=points.map((p,i)=>({
    x:points.length===1?50:5+90*i/(points.length-1),y:100*(1-p[metric]/top)
  }));
  const path=coords.map(({x,y},i)=>(i?'L':'M')+x+','+y).join(' ');
  return <section className="paper insight-trend" data-metric={metric} aria-label={title}>
    <div className="split">
      <h3 className="flexline"><Icon/>{title}</h3>
      <small>{points.length===1?'1 result':points.length+' results'}</small>
    </div>
    {!current?<div className="trend-empty">
      <Timer size={25}/><b>No answer times yet</b>
      <p>Finish a new test to see your time per answered {unit}.</p>
    </div>:<>
      <div className="trend-reading" aria-live="polite">
        <strong>{label(current[metric],metric)}</strong>
        {!score&&!total&&<small>per {unit}</small>}
        <span title={difference==null?'Baseline':'Compared with the previous recorded result'}>{change}</span>
      </div>
      <div className="trend-plot">
        {[top,top/2,0].map((n,i)=><div className="trend-guide" key={i} style={{top:i*50+'%'}}>
          <small>{label(n,metric)}</small>
        </div>)}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".23"/>
            <stop offset="1" stopColor="currentColor" stopOpacity=".01"/>
          </linearGradient></defs>
          {points.length>1?<g>
            <path d={path+' L95,100 L5,100 Z'} fill={'url(#'+gradient+')'}/>
            <path d={path} className="trend-stroke" fill="none" stroke="currentColor"
              strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" pathLength="1" vectorEffect="non-scaling-stroke"/>
          </g>:<rect x="44" width="12" y={coords[0].y} height={100-coords[0].y} rx="2" fill={'url(#'+gradient+')'}/>}
        </svg>
        {points.map((p,i)=><button type="button" key={p.id} style={{left:coords[i].x+'%',width:Math.min(20,90/Math.max(1,points.length-1))+'%'}}
          onFocus={()=>select(p.id)} onClick={()=>select(p.id)} aria-pressed={p.id===current.id}
          aria-label={title+' · '+date(p.date,true)+' · '+label(p[metric],metric)}>
          <i style={{top:coords[i].y+'%'}}/>
        </button>)}
      </div>
      <div className="trend-dates"><small>{date(points[0].date)}</small>
        {points.length>1&&<small>{date(latest.date)}</small>}
      </div>
      <small className="trend-caption">
        {index===points.length-1?'Latest':'Result '+(index+1)} · {date(current.date,true)}
        {!total&&!score?' · '+current.answered+' answered':''}
      </small>
    </>}
  </section>;
}

function TopicResults({report}){
  const {track,topics,focus,samples}=report;
  const [filter,setFilter]=useState('aptitude');
  const sections=['aptitude','cs','coding'].filter(group=>topics.some(t=>t.section===group));
  const section=track==='company'?(sections.includes(filter)?filter:sections[0]):track;
  const rows=topics.filter(t=>t.section===section);
  const slowest=rows.filter(t=>t.pace!=null).sort((a,b)=>b.pace-a.pace)[0];
  const weakest=rows.find(t=>t.wrong);
  const caption='Last '+samples+' '+(samples===1?'attempt':'attempts');
  if(!rows.length)return <section className="paper stack">
    <div className="split"><h2>Topics to revisit</h2><small>{caption}</small></div>
    {focus.length?focus.map(t=><div key={t.topic} className="lab-topic">
      <b>{t.topic}</b><small>Flagged in {t.count} of {samples}</small></div>):
      <p>No topic breakdown was saved for these results.</p>}
  </section>;
  return <section className="paper stack skill-panel">
    <div className="split"><h2 className="flexline"><Target/>Topic breakdown</h2><small>{caption}</small></div>
    {track==='company'&&<div className="flexline">{sections.map(key=>
      <button type="button" key={key} className="soft" aria-pressed={key===section} onClick={()=>setFilter(key)}>{sectionNames[key]}</button>)}</div>}
    <div className="topic-summary">
      <div><small>{weakest?'Review first':rows.some(t=>t.skipped)?'Still to try':'All correct'}</small>
        <b>{weakest?.topic||rows.find(t=>t.skipped)?.topic||'Keep it up'}</b>
        {weakest&&<small>{weakest.wrong} wrong out of {weakest.answered} answered</small>}</div>
      <div><small>Most time per answer</small><b>{slowest?.topic||'No timing yet'}</b>
        {slowest&&<small>{duration(slowest.pace)} average · {slowest.timed} timed</small>}</div>
    </div>
    <div className="skill-legend">
      <span><i/>Correct</span><span><i/>Wrong</span><span><i/>Skipped</span>
    </div>
    <div className="skill-table" key={section}>
      <div className="skill-line skill-head" aria-hidden="true">
        <span>Topic</span><span>Answers</span><span>Accuracy</span><span>Avg. time</span>
      </div>
      {rows.map((row,i)=>{
        const total=row.answered+row.skipped;
        return <div className="skill-line" key={row.topic} style={{'--wait':Math.min(8,i)*45+'ms'}}>
          <div><b>{row.topic}</b>
            <small>{row.correct} correct · {row.wrong} wrong{row.skipped?' · '+row.skipped+' skipped':''}</small></div>
          <div className="skill-bar" aria-hidden="true">
            {[row.correct,row.wrong,row.skipped].map((n,j)=><i key={j} style={{width:100*n/total+'%'}}/>)}
          </div>
          <b className="topic-percent" data-review={row.wrong>0}>
            {row.accuracy==null?'—':row.accuracy+'%'}<small>accuracy</small>
          </b>
          <div className="topic-pace">
            <span>{duration(row.pace)}<small>avg. time</small></span>
            {row.pace!=null&&<div aria-hidden="true"><i style={{width:100*row.pace/slowest.pace+'%'}}/></div>}
          </div>
        </div>;
      })}
    </div>
    <small>Accuracy excludes skipped questions. Time is the average across timed answers. Look for patterns across several attempts.</small>
  </section>;
}

export function ProgressCharts({report}){
  const {series,track}=report;
  const hasTimes=series.some(p=>p.pace!=null);
  const elapsedOnly=!hasTimes && series.some(p=>p.seconds!=null);
  const last=series.at(-1);
  const prior=series.slice(0,-1).reverse().find(p=>p.pace!=null);
  const speedComparison=prior && last.pace!=null && last.answered>0 && prior.answered>0;
  const accuracy=p=>Math.round(100*p.correct/p.answered);
  return <>
    <div className="insight-grid">
      <Trend series={series} metric="score" track={track}/>
      <Trend series={series} metric={elapsedOnly?'seconds':'pace'} track={track}/>
    </div>
    <small className="insight-hint">
      {series.length>1?'Select a point to inspect a result. ':''}
      {elapsedOnly?'Only total session time was recorded.':hasTimes?
        'Speed uses time on answered '+(track==='company'?'MCQs only':track==='coding'?'coding problems':'questions')+
        ', including revisits. Review screens and hidden tabs are excluded.':''}
    </small>
    {speedComparison&&<div className="pace-context">
      <div><span className="eyebrow">Speed and accuracy</span>
        <p>{report.paceChange===0?'Your average time stayed the same.':
          'You answered '+duration(Math.abs(report.paceChange))+(report.paceChange<0?' faster':' slower')+' per '+(track==='coding'?'problem':'question')+' on average.'}
          {' '}{accuracy(last)===accuracy(prior)?'Accuracy stayed at '+accuracy(last)+'%.':
            'Accuracy went from '+accuracy(prior)+'% to '+accuracy(last)+'%.'}</p>
        <small>{track==='company'?'MCQs only · ':''}Previous timed result · {prior.correct}/{prior.answered} correct &nbsp; · &nbsp; Latest · {last.correct}/{last.answered} correct</small>
      </div>
    </div>}
    <TopicResults report={report}/>
  </>;
}
