import {questionTimes} from './practiceTiming.js';
import {queryOne,queryAll} from '../db.js';
import {ApiError} from '../lib/llm.js';
import {exerciseSet,passes} from '../../data/practice.js';

// Self-practice only. Code is never sent to, or executed on, the API host.
export async function savePractice(userId,{id,track,answers={},outputs={},seconds=0,timeMs}) {
  const questions=exerciseSet(track);
  if (!questions.length || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))
    throw new ApiError(400,'Invalid practice session.');
  const duration=Math.min(2700,Math.max(0,Math.floor(Number(seconds)||0)));
  const times=questionTimes(questions,timeMs,duration);
  const review=questions.filter(q=>q.options||q.fn).map(q=>{
    if(q.fn){
      const values=outputs?.[q.id];
      const passed=q.inputs.filter((_,i)=>Array.isArray(values)&&passes(q,values[i],i)).length;
      return {id:q.id,timeMs:times.get(q.id),attempted:Array.isArray(values),passed,total:q.inputs.length,correct:passed===q.inputs.length};
    }
    const answer=answers?.[q.id];
    const choice=Number.isInteger(answer)&&answer>=0&&answer<q.options.length?answer:null;
    return {id:q.id,timeMs:times.get(q.id),choice,correct:choice===q.correctIndex};
  });
  const score=Math.round(review.reduce((sum,r)=>{
    const points=track==='company'?(r.total?25:5):100/review.length;
    return sum+(r.total?r.passed/r.total:Number(r.correct))*points;
  },0));
  const row=await queryOne(`INSERT INTO practice_runs (id,user_id,track,score,duration_seconds,review)
    VALUES ($1,$2,$3,$4,$5,$6::jsonb) ON CONFLICT (user_id,id) DO NOTHING RETURNING *`,
    [id,userId,track,score,duration,JSON.stringify(review)]);
  return row||queryOne('SELECT * FROM practice_runs WHERE user_id=$1 AND id=$2',[userId,id]);
}

export async function getPracticeHistory(userId){
  return queryAll(`SELECT id,track,score,completed_at AS date,duration_seconds AS seconds,review,NULL::text AS role,NULL::jsonb AS weak_topics
    FROM practice_runs WHERE user_id=$1 UNION ALL
    SELECT id,'quick',score,created_at,
      CASE WHEN answers_json->'practiceV1'->>'seconds' ~ '^[0-9]{1,5}$'
        THEN (answers_json->'practiceV1'->>'seconds')::integer END,
      CASE WHEN jsonb_typeof(answers_json->'practiceV1'->'review')='array'
        THEN answers_json->'practiceV1'->'review' END,
      role_label,weak_topics_json FROM test_attempts WHERE user_id=$1 UNION ALL
    SELECT id,'interview',overall_score,completed_at,duration_seconds,NULL,target_role,weak_topics_json
    FROM mock_interviews WHERE user_id=$1 AND status='completed' AND overall_score IS NOT NULL
    ORDER BY date DESC,id DESC`,[userId]);
}
