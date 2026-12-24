import {exerciseSet} from './practice.js';

// Both the charts and the AI use this calculation. Attempt history is newest first.
const sameTest=(a,b)=>a.track===b.track && (a.role||'')===(b.role||'');
export function testGroups(history) {
  const seen=new Set();
  return history.filter(row=>{
    const key=JSON.stringify([row.track,row.role||'']);
    if(seen.has(key))return false;
    seen.add(key);
    return true;
  });
}

function questionRows(attempt) {
  const bank=exerciseSet(attempt.track);
  const rows=[];
  for(const item of Array.isArray(attempt.review)?attempt.review:[]){
    const question=bank.find(q=>q.id===item.id);
    const topic=question?.topic || question?.title?.replace(/^\d+\. /,'') ||
      (attempt.track==='quick' && typeof item.topic==='string' ? item.topic.trim() : '');
    if(!topic)continue;
    const section=question?.fn?'coding':attempt.track==='company'?
      (question.id.startsWith('apt-')?'aptitude':'cs'):attempt.track;
    const answered=question?.fn ? item.attempted!==false : Number.isInteger(item.choice) && item.choice>=0;
    const timeMs=answered && Number.isSafeInteger(item.timeMs) && item.timeMs>0 ? item.timeMs : null;
    rows.push({topic,section,answered,correct:answered && item.correct===true,timeMs});
  }
  return rows;
}

function meanSeconds(ms,count) {
  return count ? Math.max(.1,Math.round(ms/count/100)/10) : null;
}

function describe(attempt) {
  const rows=questionRows(attempt);
  // Never pool a programming task with a multiple-choice question.
  const measured=rows.filter(q=>q.answered && (attempt.track!=='company'||q.section!=='coding'));
  const timed=measured.filter(q=>q.timeMs!=null);
  const pace=timed.length===measured.length ?
    meanSeconds(timed.reduce((s,r)=>s+r.timeMs,0),timed.length) : null;
  const missed=new Set(rows.filter(q=>!q.correct).map(q=>q.topic));
  if(!rows.length && Array.isArray(attempt.weak_topics)){
    for(const t of attempt.weak_topics)if(typeof t==='string'&&t.trim())missed.add(t);
  }
  const point={
    id:attempt.id,date:attempt.date,score:Number(attempt.score),pace,
    seconds:attempt.seconds>0?Number(attempt.seconds):null,
    answered:measured.length,correct:measured.filter(q=>q.correct).length
  };
  return {point,rows,missed:[...missed]};
}

function topicResults(attempts) {
  const all=new Map();
  for(const {rows} of attempts)for(const row of rows){
    const key=JSON.stringify([row.section,row.topic]);
    const item=all.get(key)||{section:row.section,topic:row.topic,correct:0,wrong:0,skipped:0,timed:0,ms:0};
    if(!row.answered)item.skipped++;
    else if(row.correct)item.correct++;
    else item.wrong++;
    if(row.timeMs!=null){item.ms+=row.timeMs;item.timed++}
    all.set(key,item);
  }
  return [...all.values()].map(({ms,...item})=>{
    const answered=item.correct+item.wrong;
    const accuracy=answered?Math.round(100*item.correct/answered):null;
    return {...item,answered,accuracy,pace:meanSeconds(ms,item.timed)};
  }).sort((a,b)=>(a.accuracy??101)-(b.accuracy??101)||b.wrong-a.wrong);
}

export function practiceInsights(history,selected=history[0]){
  if(!selected)return {attempts:0};
  const group=history.filter(h=>sameTest(h,selected));
  if(!group.length)return {attempts:0};
  const attempts=group.slice(0,8).map(describe);
  const recent=attempts.slice(0,5);
  const misses=new Map();
  for(const attempt of recent)for(const topic of attempt.missed)misses.set(topic,(misses.get(topic)||0)+1);
  const focus=[...misses].sort((a,b)=>b[1]-a[1]).slice(0,4).map(([topic,count])=>({topic,count}));
  const topics=topicResults(recent);
  const latest=attempts[0].point,previous=attempts[1]?.point;
  const priorPace=attempts.slice(1).find(a=>a.point.pace!=null)?.point;
  const paceChange=latest.pace!=null && priorPace ? Math.round((latest.pace-priorPace.pace)*10)/10 : null;
  return {
    attempts:history.length,track:selected.track,role:selected.role||'',score:latest.score,
    samples:recent.length,focus,topics,paceChange,
    change:previous?latest.score-previous.score:null,
    series:attempts.map(a=>a.point).reverse(),
    evidence:recent.map(({point,missed,rows})=>({
      score:point.score,secondsPerAnswer:point.pace,answered:point.answered,
      missed:missed.slice(0,12),skipped:rows.filter(q=>!q.answered).map(q=>q.topic),
      solved:rows.filter(q=>q.correct).map(q=>q.topic)
    }))
  };
}
