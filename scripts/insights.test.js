import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {newId,query,queryOne,runMigrations,setPoolForTests} from '../server/db.js';
import {questionTimer} from '../src/components/practice/questionTimer.js';
import {practiceInsights,testGroups} from '../data/practiceInsights.js';
import {questionTimes} from '../server/services/practiceTiming.js';
import {savePractice,getPracticeHistory} from '../server/services/practiceService.js';
import {submitQuickTest} from '../server/services/studentService.js';
import {analysePractice} from '../server/services/practiceAnalysis.js';

test('Timing sums revisits, excludes hidden/review intervals and stops on deadline',()=>{
  let now=0;
  const totals={};
  const clock=questionTimer(totals,15000,()=>now);
  clock.visit('apt-1');now=2500;clock.visit('apt-2');
  now=4000;clock.visit(null);now=8000;clock.visit('apt-1');
  now=9000;clock.pause();clock.pause();now=10000;clock.visit('apt-2');
  now=22000;clock.pause();
  assert.deepEqual(totals,{'apt-1':3500,'apt-2':6500});
});
test('Unknown, impossible and missing timing samples do not produce false speed readings',()=>{
  const items=[{id:1},{id:2}];
  for(const data of [null,{1:-20},{2:22000},{1:3000,2:3001},{1:'1000'},[1,2],{1:Infinity}]){
    assert.equal(questionTimes(items,data,5).size,0);
  }
  assert.deepEqual([...questionTimes(items,{1:2456,2:3000,3:12},5)],[[1,2456],[2,3000]]);
  const legacy=practiceInsights([{track:'aptitude',score:0,seconds:55,review:[{id:'apt-1',choice:null,correct:false}]}]);
  assert.equal(legacy.series[0].pace,null);
  assert.equal(legacy.series[0].seconds,55);
  assert.equal(legacy.topics[0].accuracy,null);
  assert.equal(legacy.topics[0].skipped,1);
});
test('Score trends, topic samples and past role tests stay separate',()=>{
  const history=Array.from({length:10},(_,i)=>({id:i,track:'quick',role:'Engineer',score:100-i,weak_topics:['SQL']}));
  history.splice(1,0,{track:'quick',role:'Analyst',id:88,score:10},{track:'cs',id:89,score:25});
  const report=practiceInsights(history);
  assert.deepEqual(testGroups(history).map(x=>x.id),[0,88,89]);
  assert.equal(report.change,1);
  assert.deepEqual(report.series.map(x=>x.score),[93,94,95,96,97,98,99,100]);
  assert.deepEqual(report.focus,[{topic:'SQL',count:5}]);
  assert.deepEqual(report.topics,[]);
  assert.equal(practiceInsights(history,history[1]).change,null);
});
test('Saved aptitude and quick test analysis',async t=>{
  const db=new PGlite();
  setPoolForTests(db);t.after(()=>db.close());
  await runMigrations();
  const add=()=>queryOne("INSERT INTO users(id,email,name,role) VALUES($1,$2,'Test','student') RETURNING *",[newId(),newId()+'@example.test']);
  const student=await add(),other=await add();
  const first=await savePractice(student.id,{id:newId(),track:'aptitude',seconds:60,
    answers:{'apt-1':0,'apt-2':1},timeMs:{'apt-1':18000,'apt-2':32000,'apt-3':2000}});
  await query("UPDATE practice_runs SET completed_at=now()-interval '2 days' WHERE id=$1",[first.id]);
  const second=await savePractice(student.id,{id:newId(),track:'aptitude',seconds:48,
    answers:{'apt-1':0,'apt-2':2,'apt-4':1},timeMs:{'apt-1':10000,'apt-2':23000,'apt-4':9000}});
  await query("UPDATE practice_runs SET completed_at=now()-interval '1 day' WHERE id=$1",[second.id]);
  const screen=await savePractice(student.id,{id:newId(),track:'company',seconds:140,
    answers:{'cs-1':1,'apt-2':2},outputs:{q1:[]},timeMs:{q1:110000,'cs-1':6000,'apt-2':14000}});
  const offline=async()=>{throw Error('offline')};
  await t.test('Company test pace excludes coding and its accuracy separates skipped questions',async()=>{
    const result=await analysePractice(student,offline,screen.id);
    assert.equal(result.advice,null);
    assert.equal(result.series[0].pace,10);
    assert.equal(result.topics.find(t=>t.section==='coding'&&t.wrong===1).pace,110);
    assert.equal(result.topics.find(t=>t.section==='coding'&&t.skipped===1).pace,null);
    assert.equal(result.topics.find(t=>t.topic==='Probability').wrong,1);
    assert.equal(result.topics.find(t=>t.topic==='DBMS & Indexing').accuracy,100);
  });
  await t.test('Selected aptitude group feeds matching scores, speed and topics into AI',async()=>{
    let prompt;
    const ask=async body=>{
      prompt=JSON.parse(body.userPrompt);
      return {text:JSON.stringify({summary:'Compare your pace.',steps:['Review probability.']})};
    };
    const report=await analysePractice(student,ask,second.id);
    assert.equal(report.score,40);
    assert.equal(report.change,20);
    assert.equal(report.paceChange,-11);
    assert.deepEqual(report.series.map(h=>h.pace),[25,14]);
    assert.equal(prompt.attempts[0].secondsPerAnswer,14);
    assert.equal(prompt.track,'aptitude');
    assert.deepEqual(prompt.topics,report.topics);
    assert.equal(JSON.stringify(prompt).includes(student.email),false);
    assert.equal(report.topics[0].topic,'Probability');
    assert.equal(report.topics[0].wrong,2);
    assert.equal(report.topics[0].pace,27.5);
    assert.equal(report.topics.find(t=>t.topic==='Speed & Distance').accuracy,100);
    assert.equal(report.topics.find(t=>t.topic==='Speed & Distance').skipped,1);
    assert.equal((await analysePractice(student,offline,second.id)).advice.summary,'Compare your pace.');
  });
  await t.test('Selecting another student’s group or a stale result cannot load it',async()=>{
    await savePractice(other.id,{id:newId(),track:'cs'});
    await assert.rejects(analysePractice(other,offline,second.id),/history changed/);
    await assert.rejects(analysePractice(student,offline,first.id),/history changed/);
  });
  await t.test('Quick test stores compact server-graded evidence and leaves old data usable',async()=>{
    const questions=[1,2,3].map(id=>({id,topic:id===3?'CSS':'SQL',correctIndex:1,options:['A','B','C','D']}));
    await query('INSERT INTO mcq_bank(id,role_key,role_label,questions_json,model) VALUES ($1,$2,$3,$4::jsonb,$5)',
      [newId(),'dev','Developer',JSON.stringify(questions),'test']);
    const {attemptId}=await submitQuickTest(student.id,{roleKey:'dev',answers:{1:1,2:0,3:9},
      timeMs:{1:5000,2:15000,3:3500},seconds:35});
    const report=await analysePractice(student,offline,attemptId);
    assert.equal(report.topics[0].accuracy,50);
    assert.equal(report.topics[0].pace,10);
    assert.equal(report.topics[1].skipped,1);
    assert.equal(report.series[0].seconds,35);
    await query("INSERT INTO test_attempts(id,user_id,role_label,score,total,weak_topics_json,answers_json) VALUES($1,$2,'Legacy',30,10,'[]','{}')",[newId(),student.id]);
    const legacy=(await getPracticeHistory(student.id)).find(row=>row.role==='Legacy');
    assert.equal(legacy.seconds,null);
    assert.equal(legacy.review,null);
  });
});
