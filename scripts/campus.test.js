import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {OAuth2Client} from 'google-auth-library';
import {randomBytes} from 'node:crypto';
import {setPoolForTests,runMigrations,queryOne,query,newId} from '../server/db.js';
import {createAdminBatch,createAdminJob,createPoster,listPosters,setPosterLike,getJobReadyAdminSnapshot} from '../server/services/adminService.js';
import {getAdminProfile,saveAdminProfile,sendInvitation,startGmail,completeGmail,disconnectGmail} from '../server/services/campusMail.js';
import {claimInvite,recentInvites} from '../server/services/placementService.js';
import {getPlanForUser} from '../server/lib/plans.js';
import {getSubscriptionState,checkoutSubscriptionPlan} from '../server/services/subscriptionService.js';
import {listBatchJobsForStudent,applyToJobForStudent} from '../server/services/jobsService.js';
import {listNotifications,consumeResumeQuota,getStudentDashboardState} from '../server/services/studentService.js';
import {savePractice} from '../server/services/practiceService.js';
import {analysePractice} from '../server/services/practiceAnalysis.js';
import {exerciseSet} from '../data/practice.js';

test('Email invitations, campus feed and monthly plans',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());setPoolForTests(db);
  globalThis.fetch=async()=>{throw Error('Unexpected network request')};
  Object.assign(process.env,{BASE_URL:'https://example.test',MAIL_FROM:'notify@example.test',RESEND_API_KEY:'test',
    GOOGLE_CLIENT_ID:'demo-client',GOOGLE_CLIENT_SECRET:'demo-secret',MAIL_TOKEN_KEY:randomBytes(32).toString('base64')});
  await runMigrations();
  const add=role=>queryOne('INSERT INTO users(id,name,email,role) VALUES($1,$2,$3,$4) RETURNING *',
    [newId(),'Test',newId()+'@example.test',role]);
  const admin=await add('admin'),owner=await add('super_admin'),student=await add('student'),second=await add('student');
  const batch=await createAdminBatch(admin,'Learners');
  const invite={name:'Ava',email:student.email,phone:'+91 9000000000',college:'University',stream:'Science',batch:batch.id,requestId:newId()};
  const details={name:'Registrar',company:'College',address:'Campus',email:'info@example.test',sender:'platform'};
  let sent,calls=0;
  const transport=async(url,opt)=>{
    calls++;sent=JSON.parse(opt.body);
    return Response.json({id:newId()});
  };
  await t.test('Admin profile keeps contact and login separate, with no unverified custom sender',async()=>{
    await saveAdminProfile(admin,details);
    const p=await getAdminProfile(admin);
    assert.equal(p.company,'College');assert.equal(p.loginEmail,admin.email);assert.equal(p.email,details.email);
    assert.equal((await getAdminProfile(owner)).company,'');
    await assert.rejects(saveAdminProfile(admin,{...details,sender:'gmail'}),/Connect/);
    await assert.rejects(sendInvitation(admin,{...invite,phone:''},transport),/phone/);
    await assert.rejects(sendInvitation(admin,{...invite,college:''},transport),/college/);
    assert.equal(calls,0);
  });
  await t.test('Only one credit for a repeated request, failure preserves the previous link',async()=>{
    assert.equal((await getAdminProfile(admin)).credits,100);
    const initial=await sendInvitation(admin,invite,transport);
    assert.equal(initial.credits,99);assert.equal(initial.token,undefined);
    const token=sent.text.split('#join=')[1].slice(0,64);
    assert.deepEqual(sent.to,[student.email]);
    assert.deepEqual(await sendInvitation(admin,invite,transport),initial);
    assert.equal(calls,1);
    await assert.rejects(sendInvitation(admin,{...invite,requestId:newId()},async()=>Response.json({}, {status:503})),/No credits/);
    assert.equal((await getAdminProfile(owner)).credits,99);
    const rows=await recentInvites();
    assert.equal(rows.length,1);assert.equal(rows[0].sent,true);assert.equal(rows[0].college,invite.college);
    await claimInvite(student,token);
    const s=(await getJobReadyAdminSnapshot(admin)).students.find(u=>u.id===student.id);
    assert.deepEqual(s.onboarding,{phone:invite.phone,college:invite.college,stream:invite.stream});
    assert.equal(s.batchId,batch.id);
  });
  await t.test('Empty workspace balance blocks platform email',async()=>{
    await query('UPDATE workspace_mail SET remaining=0');
    await assert.rejects(sendInvitation(admin,{...invite,requestId:newId()},transport),/100 emails/);
    assert.equal(calls,1);
  });
  await t.test('Gmail consent is single use and bound to this session. Own mail costs no credits',async t=>{
    const session={user:admin,tokenHash:newId()};
    const auth=new URL(await startGmail(session));
    const params=new URLSearchParams({code:'test',state:auth.searchParams.get('state')});
    await assert.rejects(completeGmail({...session,tokenHash:'other'},params),/Restart/);
    t.mock.method(OAuth2Client.prototype,'getToken',async()=>({tokens:{scope:auth.searchParams.get('scope'),refresh_token:'test-refresh',id_token:'test'}}));
    t.mock.method(OAuth2Client.prototype,'verifyIdToken',async()=>({getPayload:()=>({email:'admin@example.test',email_verified:true})}));
    t.mock.method(OAuth2Client.prototype,'getAccessToken',async function(){assert.equal(this.credentials.refresh_token,'test-refresh');return {token:'test-access'}});
    await completeGmail(session,params);
    await assert.rejects(completeGmail(session,params),/Restart/);
    assert.equal((await getAdminProfile(admin)).gmail,'admin@example.test');
    const stored=await queryOne('SELECT gmail_token FROM admin_profiles WHERE user_id=$1',[admin.id]);
    assert.notEqual(stored.gmail_token,'test-refresh');
    const res=await sendInvitation(admin,{...invite,email:second.email,requestId:newId()},transport);
    assert.equal(res.credits,0);
    const mime=Buffer.from(sent.raw,'base64url').toString();
    assert.ok(mime.includes('From: admin@example.test'));assert.ok(mime.includes('To: '+second.email));
    await claimInvite(second,Buffer.from(mime.split('\r\n\r\n')[1],'base64').toString().split('#join=')[1].slice(0,64));
    assert.equal((await disconnectGmail(admin)).sender,'platform');
  });
  await t.test('Like and unlike are persistent, per-student and restricted to visible updates',async()=>{
    const {id}=await createPoster(admin,{headline:'Welcome'});
    await setPosterLike(student.id,{id,liked:true});
    await setPosterLike(student.id,{id,liked:true});
    assert.equal((await listPosters(student.id))[0].likes,1);
    assert.equal((await listPosters(second.id))[0].liked,false);
    assert.equal((await setPosterLike(second.id,{id,liked:true})).likes,2);
    assert.equal((await setPosterLike(student.id,{id,liked:false})).likes,1);
    assert.equal((await listPosters(student.id))[0].liked,false);
    const hidden=await createPoster(admin,{headline:'Private',batch:'batch1'});
    await assert.rejects(setPosterLike(student.id,{id:hidden.id,liked:true}),/available/);
  });
  const activate=async plan=>queryOne("UPDATE users SET subscription_plan=$1,subscription_status='active' WHERE id=$2 RETURNING *",[plan,student.id]);
  await t.test('Plan caps are enforced at 3, 10 and 20. Razorpay order uses the server price',async()=>{
    await query("UPDATE jr_control.clients SET balance=500000 WHERE slug='main'");
    Object.assign(process.env,{RAZORPAY_KEY_ID:'test',RAZORPAY_KEY_SECRET:'test'});
    for(const [plan,price,limit] of [['starter_150',150,3],['growth_300',300,10],['pro_400',400,20]]){
      const user=await activate(plan);
      const {resumeQuota:q}=await getSubscriptionState(student.id);
      assert.equal(q.limit,limit);
      for(let n=q.used;n<limit;n++)await consumeResumeQuota(user);
      await assert.rejects(consumeResumeQuota(user),/monthly/);
      const {order}=await checkoutSubscriptionPlan(user.id,{planId:plan,priceInr:1},async(url,options)=>{
        const payload=JSON.parse(options.body);
        assert.equal(payload.amount,price*100);
        return Response.json({id:newId(),amount:payload.amount});
      });
      assert.equal(order.amount,price*100);
      await query("UPDATE jr_control.orders SET created=now()-interval '21 minutes' WHERE id=$1",[order.subscriptionOrderId]);
      assert.equal(getPlanForUser(user).entitlements.aiMockInterview,price===400);
    }
  });
  await t.test('Career Builder has demand trends but no job feeds, alerts or application access',async()=>{
    const user=await activate('growth_300');
    const job=await createAdminJob(admin,{batch:batch.id,title:'Developer',company:'Test',description:'Work on services',requiredSkills:['SQL'],applyUrl:'https://example.test/apply'});
    assert.deepEqual((await listBatchJobsForStudent(user.id)).adminPicks,[]);
    assert.ok(!(await listNotifications(user.id)).some(n=>n.kind==='new_job'));
    await assert.rejects(applyToJobForStudent(user.id,{jobId:job.id,jobTitle:job.title,company:job.company}),/plan/);
    assert.equal((await getStudentDashboardState(user.id)).campusTrends.skills[0].name,'SQL');
    await activate('pro_400');
    assert.equal((await listBatchJobsForStudent(user.id)).adminPicks[0].id,job.id);
    assert.equal((await getSubscriptionState(user.id)).jobApplyQuota.limit,25);
    await applyToJobForStudent(user.id,{jobId:job.id});
    await applyToJobForStudent(user.id,{jobId:job.id});
    assert.equal((await getSubscriptionState(user.id)).jobApplyQuota.remaining,24);
    await query('UPDATE student_profiles SET job_apply_count=25 WHERE user_id=$1',[user.id]);
    const next=await createAdminJob(admin,{batch:batch.id,title:'Designer',company:'Test',description:'Design UI',applyUrl:'https://example.test/apply'});
    await assert.rejects(applyToJobForStudent(user.id,{jobId:next.id}),/monthly application limit/);
  });
  await t.test('Analysis is based on comparable attempts and works without invented AI advice',async()=>{
    assert.deepEqual(await analysePractice(student),{attempts:0});
    const full=Object.fromEntries(exerciseSet('cs').map(q=>[q.id,q.correctIndex]));
    const first=await savePractice(student.id,{id:newId(),track:'cs',answers:full});
    const other=await savePractice(student.id,{id:newId(),track:'aptitude'});
    await query("UPDATE practice_runs SET completed_at=now()-interval '2 days' WHERE id=$1",[first.id]);
    await query("UPDATE practice_runs SET completed_at=now()-interval '1 day' WHERE id=$1",[other.id]);
    await savePractice(student.id,{id:newId(),track:'cs'});
    const noAI=await analysePractice(student,async()=>{throw Error('offline')});
    assert.equal(noAI.change,-100);assert.equal(noAI.series.length,2);assert.equal(noAI.advice,null);
    const checked=await analysePractice(student,async opts=>{
      assert.equal(JSON.parse(opts.userPrompt).attempts.length,2);
      assert.ok(!opts.userPrompt.includes(student.email));
      return {text:JSON.stringify({summary:'Review missed questions.',steps:['Try one DBMS problem.']})};
    });
    assert.equal(checked.advice.steps.length,1);
    assert.ok(checked.focus.some(t=>t.topic.includes('Indexing')));
    assert.deepEqual((await analysePractice(student,async()=>{throw Error('cached')})).advice,checked.advice);
    assert.deepEqual(await analysePractice(second),{attempts:0});
  });
});
