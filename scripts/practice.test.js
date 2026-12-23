import {createSteps} from '../src/useSteps.js';
import {createMemoryRouter} from 'react-router-dom';
import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {PGlite} from '@electric-sql/pglite';
import {setPoolForTests,newId,runMigrations,queryOne,query} from '../server/db.js';
import {checkoutSubscriptionPlan,getSubscriptionState} from '../server/services/subscriptionService.js';
import {getPracticeHistory,savePractice} from '../server/services/practiceService.js';
import {getJobReadyAdminSnapshot,getAdminDashboardSummary} from '../server/services/adminService.js';
import {finishMockInterview} from '../server/services/mockInterviewService.js';
import {createOnboardingPayment,listOnboardingPayments} from '../server/services/onboardingPaymentService.js';
import {exerciseSet,passes} from '../data/practice.js';
import {makeProgram} from '../src/components/practice/runSolution.js';

test('JavaScript runner uses the submitted algorithm on every case',()=>{
  const question=exerciseSet('coding')[1];
  function run(source){
    let values;
    // Only the two literal fixtures below run in Node. The app uses an isolated browser worker.
    const ctx={self:{},postMessage:msg=>{values=msg.values}};
    runInNewContext(makeProgram(question.fn,source),ctx);
    ctx.self.onmessage({data:question.inputs});
    return values.map((v,i)=>passes(question,v,i));
  }
  assert.equal(run('function twoSum(){return []}').filter(Boolean).length,0);
  assert.equal(run('function twoSum(a,n){for(let i=0;i<a.length;i++) for(let j=i+1;j<a.length;j++)if(a[i]+a[j]===n)return [j,i]}').filter(Boolean).length,3);
});

test('Practice and payments with an isolated workspace',async t=>{
  const db=new PGlite();
  setPoolForTests(db);t.after(()=>db.close());
  await runMigrations();
  const add=role=>queryOne('INSERT INTO users(id,email,name,role) VALUES($1,$2,$3,$4) RETURNING *',[newId(),newId()+'@example.test','User',role]);
  const owner=await add('super_admin');
  await t.test('Empty workspace has no placeholder students, jobs, batches or payments',async()=>{
    const snapshot=await getJobReadyAdminSnapshot(owner);
    assert.deepEqual(snapshot.students,[]);
    assert.deepEqual(snapshot.batches,[]);
    assert.deepEqual((await getAdminDashboardSummary()).trackerRows,[]);
    assert.equal((await queryOne('SELECT COUNT(*)::int AS n FROM job_posts')).n,0);
    assert.deepEqual((await listOnboardingPayments()).onboardings,[]);
  });
  const a=await add('student'),b=await add('student');
  await t.test('Zero is retained, retries are idempotent and history belongs to one student',async()=>{
    assert.deepEqual(await getPracticeHistory(a.id),[]);
    const id=newId();
    assert.equal((await savePractice(a.id,{id,track:'cs',score:100})).score,0);
    const answers=Object.fromEntries(exerciseSet('cs').map(q=>[q.id,q.correctIndex]));
    assert.equal((await savePractice(a.id,{id,track:'cs',answers})).score,0);
    assert.equal((await savePractice(a.id,{id:newId(),track:'cs',answers})).score,100);
    assert.equal((await getPracticeHistory(a.id)).length,2);
    assert.deepEqual(await getPracticeHistory(b.id),[]);
  });
  await t.test('Company exam separates the coding and multiple-choice sections',async()=>{
    const tasks=exerciseSet('company');
    assert.equal(tasks.length,12);
    const answers=Object.fromEntries(tasks.filter(q=>q.options).map(q=>[q.id,q.correctIndex]));
    const outputs=Object.fromEntries(tasks.filter(q=>q.fn).map(q=>[q.id,q.expected]));
    assert.equal((await savePractice(a.id,{id:newId(),track:'company',answers})).score,50);
    assert.equal((await savePractice(a.id,{id:newId(),track:'company',answers,outputs})).score,100);
  });
  await t.test('A failed interview evaluator never produces an invented score',async()=>{
    const id=newId();
    await query(`INSERT INTO mock_interviews (id,user_id,interview_type,target_role,transcript_json)
      VALUES ($1,$2,'technical','Developer',$3::jsonb)`,[id,b.id,JSON.stringify([{role:'interviewer',text:'Describe a project'},{role:'candidate',text:'I built an app.'}])]);
    await assert.rejects(finishMockInterview(b,id,{callLlmFn:async()=>{throw Error('offline')}}),/Scoring is unavailable/);
    assert.deepEqual(await getPracticeHistory(b.id),[]);
    const fresh=await queryOne('SELECT status,overall_score FROM mock_interviews WHERE id=$1',[id]);
    assert.equal(fresh.status,'in_progress');assert.equal(fresh.overall_score,null);
  });
  await t.test('Missing credentials do not grant a paid subscription',async()=>{
    delete process.env.RAZORPAY_KEY_ID;delete process.env.RAZORPAY_KEY_SECRET;
    await assert.rejects(checkoutSubscriptionPlan(a.id,{planId:'pro_400'}),/unavailable/);
    const plan=await getSubscriptionState(a.id);
    assert.equal(plan.planId,'free');assert.equal(plan.orders.length,0);
  });
  await t.test('Payment links stay pending until payment is recorded',async()=>{
    Object.assign(process.env,{RAZORPAY_KEY_ID:'offline',RAZORPAY_KEY_SECRET:'offline',RAZORPAY_WEBHOOK_SECRET:'offline'});
    const created=await createOnboardingPayment(owner,{studentName:a.name,studentEmail:a.email,programSlot:'March',amountInr:501},
      async (url,opts)=>{assert.equal(JSON.parse(opts.body).amount,50100);return Response.json({id:'test-link',short_url:'https://example.test/pay'})});
    assert.equal(created.status,'pending');assert.equal(created.paymentUrl,'https://example.test/pay');
    assert.equal((await listOnboardingPayments({status:'pending'})).onboardings.length,1);
  });
});

test('Back and Forward return to each successive page, tool, test question and overlay', async ()=>{
  const router=createMemoryRouter([{path:'*'}],{initialEntries:['/admin']});
  const view=()=>createSteps(router.state.location,router.navigate);
  const current=()=>router.state.location.pathname+router.state.location.search;
  const pages=[current()];
  for(const step of [
    s=>s.visit('/admin/products'),s=>s.visit('/admin/job-ready'),s=>s.visit('/admin/onboarding'),
    s=>s.change({payment:'id'},false,'payment'),s=>s.visit('/practice'),s=>s.change({tab:'interview'}),
    s=>s.change({plans:'pro_400'},false,'plans'),s=>s.visit('/practice?track=cs'),s=>s.change({run:'x',q:1}),
    s=>s.change({q:2}),s=>s.change({review:1},false,'review')
  ]){
    step(view());await new Promise(r=>setImmediate(r));pages.push(current());
  }
  assert.equal(new Set(pages).size,12);
  for(const expected of pages.slice(0,-1).reverse()){
    view().back();await new Promise(r=>setImmediate(r));assert.equal(current(),expected);
  }
  for(const expected of pages.slice(1)){
    await router.navigate(1);assert.equal(current(),expected);
  }
  router.dispose();
});
