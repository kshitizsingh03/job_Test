import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {setPoolForTests,query,queryOne,inCampus,newId,runMigrations} from '../server/db.js';
import {OWNER,ownerAction} from '../server/services/platform.js';
import {createSession,authenticateWithVerifiedGoogleUser} from '../server/lib/auth.js';

test('LMS admin integration on an isolated database',async t=>{
  const db=new PGlite();
  setPoolForTests(db);
  const dir=await mkdtemp(join(tmpdir(),'jr-lms-'));
  Object.assign(process.env,{DATABASE_URL:'postgres://offline.test/test',ADMIN_EMAIL:OWNER,ADMIN_PASSWORD:newId(),
    GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',BASE_URL:'http://localhost',OWNER_ONLY:'false',CRON_SECRET:newId(),LMS_MEDIA_DIR:dir});
  const {handleApiRequest,resetBootstrapForTests}=await import('../server/httpHandler.js');
  const removed=[];
  let stored;
  const lmsBucket=async()=>({
    put:async(key,mime,bytes)=>{stored={key,mime,bytes,head:Buffer.alloc(12)};return 'https://bucket.invalid/'+key},
    remove:async key=>removed.push(key),
    inspect:async key=>{assert.equal(key,stored.key);return stored},
    read:async key=>'https://read.invalid/'+key
  });
  delete process.env.LMS_BUCKET;
  resetBootstrapForTests();
  await runMigrations();await runMigrations();
  const sent=[];
  const lmsMail=async(url,options)=>{
    assert.equal(url,'https://api.resend.com/emails');
    const body=JSON.parse(options.body);
    if(body.to[0]==='fail@test.invalid')return {ok:false};
    sent.push(body);
    return {ok:true,json:async()=>({id:'mail-test'})};
  };
  const verifyGoogleToken=async token=>({
    sub:token==='staff'?'staff':'user',iss:'accounts.google.com',aud:'test',email:token==='staff'?'west@test.invalid':'user@test.invalid',
    email_verified:token==='verified'||token==='staff',name:'Demo learner'
  });
  const exchangeGoogleCode=async({code})=>({
    ...(['anna','raj'].includes(code)?{sub:code,name:code,email:'demo.'+code+'@gmail.com'}:{
    sub:code==='teacher'?'staff':'user',name:'Demo',
    email:code==='teacher'?'west@test.invalid':code==='student'?'user@test.invalid':'unassigned@test.invalid'})
  });
  const server=createServer((req,res)=>handleApiRequest(req,res,{lmsBucket,lmsMail,verifyGoogleToken,exchangeGoogleCode,callLlm:async input=>{
    if(input.route==='/api/student/lms/summary'){
      assert.match(input.userPrompt,/precision/);
      assert.doesNotMatch(input.userPrompt,/-->|WEBVTT|private sticky/);
      return {text:'Use precision to measure positive predictions.'};
    }
    if(input.route==='/api/student/lms/interview'){
      assert.ok(input.userPrompt.includes('precision'));
      assert.ok(!input.userPrompt.includes('@test.invalid'));
      if(input.systemPrompt.includes('spoken answer'))return {text:JSON.stringify({correct:JSON.parse(input.userPrompt).answer==='Precision'})};
      if(input.systemPrompt.includes('one integer per criterion')){
        if(input.userPrompt.includes('invalid review'))return {text:'{"ratings":["echo",1,2]}'};
        return {text:'{"ratings":[1,2,0],"answer":"must not reach the client"}'};
      }
      return {text:input.jsonMode?'{"questions":["Define precision","Use it","Compare it"]}':'Good start.'};
    }
    assert.equal(input.route,'/api/admin/lms/ask');
    assert.equal(input.userPrompt.includes('private@example.test'),false);
    return {text:'Based on aggregate LMS data.'};
  }}));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{server.close();await db.close();await rm(dir,{recursive:true,force:true})});
  const base='http://127.0.0.1:'+server.address().port;
  process.env.BASE_URL=base;
  const url=base+'/api/admin/lms';
  async function request(suffix='',headers={},body,code=200){
    const r=await fetch((suffix.startsWith("student:")?base+"/api/student/lms":url)+suffix.replace(/^student:/,""),{method:body?'POST':'GET',headers:{origin:base,'content-type':'application/json',...headers},
      body:Buffer.isBuffer(body)?body:body?JSON.stringify(body):undefined});
    const result=await r.json();
    assert.equal(r.status,code,suffix+' '+result.error);
    return result;
  }
  await request('',{},null,401);
  const headers=async(slug,member=false)=>inCampus(slug,async()=>{
    const user=member?await authenticateWithVerifiedGoogleUser({email:'user@test.invalid',name:'Learner',sub:'user'},'student'):
      await queryOne("SELECT * FROM users WHERE role='super_admin' LIMIT 1");
    const portal=member?'student':'admin';
    const session=await createSession(user.id,false,null,portal);
    return {'x-campus':slug,cookie:'jr_session_'+portal+'_'+slug+'='+session.sessionToken,'x-csrf-token':session.csrfToken};
  });
  const enable=slug=>inCampus(slug,()=>query("INSERT INTO workspace_products(id,workspace_id,product_name,status) VALUES($1,'default','LMS','active')",[newId()]));
  for(const slug of ['west','east']){
    await ownerAction({owner:true,email:OWNER},{action:'create',name:slug,slug,email:slug+'@test.invalid'});
  }
  const a=await headers('west'),b=await headers('east');
  const save=(x,code=200,h=a)=>request('/save',h,x,code);
  await t.test('Admin role, active LMS entitlement and CSRF',async()=>{
    await request('',a,null,403);
    await enable('west');await enable('east');
    await request('',await headers('west',true),null,401);
    await save({op:'program',name:'AI',art:0},403,{...a,'x-csrf-token':''});
    assert.deepEqual((await request('',a)).programs,[]);
  });
  const program=(await save({op:'program',name:'AI',art:0})).id;
  const batch=(await save({op:'batch',program,name:'November',start:'2026-01-01'})).id;
  const other=(await save({op:'batch',program,name:'December',start:'2026-02-01'})).id;
  const memberInput={op:'member',name:'Private',email:'private@example.test',batch,enrolled:'2026-01-05'};
  const member=(await save(memberInput)).id;
  const assignment=(await save({op:'assignment',name:'Model',body:'Explain',due:'2026-12-15',batch})).id;
  const otherItem=(await save({op:'assignment',name:'Train',body:'Explain',due:'2026-12-16',batch:other})).id;
  await t.test('Duplicate handling, tenant separation, batch filter and search',async()=>{
    await save(memberInput,409);
    await save({...memberInput,batch:other});
    assert.deepEqual((await request('',b)).programs,[]);
    await request('/member?id='+member,b,null,404);
    await save({op:'credit',member,item:otherItem,checked:true},404);
    assert.equal((await request('/list?kind=member&q=priv&program='+program,a)).total,2);
    assert.equal((await request('/list?kind=member&batch='+batch,a)).total,1);
    await save({op:'post',batch,name:'Hi',body:'Welcome!'});
    assert.equal((await request('/list?kind=post',a)).rows[0].body,'Welcome!');
  });
  let video;
  await t.test('Streamed private upload, draft, publish, ranges and campus isolation',async()=>{
    const data=Buffer.from('0000ftypisom-video-test');
    const path='/upload?name=Intro&batch='+batch+'&published=false';
    assert.equal((await request('/prepare',a,{name:'Intro',batch,mime:'video/mp4',bytes:data.length})).direct,false);
    await request(path,{...a,'content-type':'video/mp4'},Buffer.from('invalid header'),400);
    video=(await request(path,{...a,'content-type':'video/mp4'},data)).id;
    assert.equal((await request('',a)).drafts,1);
    await save({op:'publish',id:video,published:true});
    assert.equal((await request('/list?kind=video&status=published',a)).total,1);
    await request('/media?id='+video,b,null,404);
    const res=await fetch(url+'/media?campus=west&id='+video,{headers:{cookie:a.cookie,range:'bytes=4-11'}});
    assert.equal(res.status,206);assert.equal(await res.text(),'ftypisom');
  });
  await t.test('Direct upload handshake with simulated private bucket',async()=>{
    process.env.LMS_BUCKET='private';
    const result=await request('/prepare',a,{name:'Demo',batch:other,mime:'video/mp4',bytes:150,published:true});
    assert.equal(result.url,'https://bucket.invalid/west/'+result.id);
    await request('/finish',a,{id:result.id},400);
    stored.head=Buffer.from('0000ftypisom');
    await request('/finish',b,{id:result.id},404);
    await request('/finish',a,{id:result.id});
    await request('/finish',a,{id:result.id},404);
    const r=await fetch(url+'/media?campus=west&id='+result.id,{headers:{cookie:a.cookie},redirect:'manual'});
    assert.equal(r.status,302);
    assert.equal(r.headers.get('location'),'https://read.invalid/west/'+result.id);
    delete process.env.LMS_BUCKET;
  });
  let student;
  const course=(await save({op:'program',name:'Cloud',art:1})).id;
  const group=(await save({op:'batch',program:course,name:'December',fee:105050,start:'2026-02-01'})).id;
  const learner=(await save({...memberInput,email:'user@test.invalid',batch:group})).id;
  const week=(await save({op:'week',batch:group,name:'Foundations'})).id;
  const second=await save({op:'week',batch:group,name:'Architecture'});
  await t.test('Campus-specific LMS Google entry and verified session (local identity provider mock)',async()=>{
    const start=await fetch(base+'/api/auth/google/start?campus=west&portal=learn',{redirect:'manual'});
    const state=JSON.parse(new URL(start.headers.get('location')).searchParams.get('state'));
    assert.equal(state.portal,'learn');
    const login=token=>fetch(base+'/api/auth/google',{method:'POST',headers:{origin:base,'x-campus':'west','content-type':'application/json'},
      body:JSON.stringify({idToken:token,portal:'learn'})});
    assert.equal((await login('unverified')).status,403);
    const result=await login('verified');
    assert.equal(result.status,200);
    const cookie=result.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');
    student={cookie,'x-campus':'west','x-csrf-token':(await result.json()).csrfToken};
    const {checkEnrolment}=await import('../server/services/lmsLearning.js');
    await inCampus('west',()=>checkEnrolment('user@test.invalid'));
    await assert.rejects(inCampus('east',()=>checkEnrolment('user@test.invalid')),/enrolment/);
  });
  await t.test('Concurrent Google callbacks bind each tab to its own portal and campus',async()=>{
    const begin=async portal=>{
      const r=await fetch(base+'/api/auth/google/start?campus=west&portal='+portal,{redirect:'manual'});
      const state=new URL(r.headers.get('location')).searchParams.get('state');
      return {state,pin:r.headers.getSetCookie()[0].split(';')[0]};
    };
    const [teacher,studentFlow]=await Promise.all([begin('admin'),begin('learn')]);
    const cookie=teacher.pin+'; '+studentFlow.pin;
    const callback=async(flow,code)=>fetch(base+'/api/auth/google/callback?'+new URLSearchParams({state:flow.state,code}),
      {redirect:'manual',headers:{cookie}});
    const denied=await callback(studentFlow,'unknown');
    assert.match(denied.headers.get('location'),/^\/c\/west\/learn\?error=/);
    assert.equal(denied.headers.getSetCookie().length,0);
    const [staff,learner]=await Promise.all([callback(teacher,'teacher'),callback(studentFlow,'student')]);
    assert.equal(staff.headers.get('location'),'/c/west/enter');
    assert.equal(learner.headers.get('location'),'/c/west/learn');
    const combined={cookie:[staff,learner].flatMap(r=>r.headers.getSetCookie().slice(0,2).map(c=>c.split(';')[0])).join('; '),'x-campus':'west'};
    assert.equal((await request('student:',combined)).courses[0].name,'Cloud');
    assert.equal((await request('',combined)).user.email,'west@test.invalid');
  });
  let uploaded;
  await t.test('Verified student access, week ordering, published video, HTTP ranges and completion',async()=>{
    await request('student:',await headers('west',true),null,401);
    await request('student:',a,null,401);
    assert.deepEqual((await request('student:',student)).courses.map(r=>r.id),[learner]);
    await request('student:/course?id='+member,student,null,404);
    await request('student:/media?id='+video,student,null,404);
    await save({op:'assignment',batch,week,name:'Wrong batch',body:'Read',due:'2026-10-05'},404);
    const data=process.env.LMS_TEST_VIDEO?await readFile(process.env.LMS_TEST_VIDEO):Buffer.from('0000ftypisom-test-file');
    const params=new URLSearchParams({batch:group,week,name:'First session',seconds:120,body:'What is a model?',published:false});
    uploaded=(await request('/upload?'+params,{...a,'content-type':'video/mp4'},data)).id;
    const courseData=()=>request('student:/course?id='+learner,student);
    assert.deepEqual((await courseData()).weeks,[]);
    await request('student:/media?id='+uploaded,student,null,404);
    await request('student:/complete',student,{item:uploaded,member:learner},404);
    await save({op:'publish',id:uploaded,published:true});
    const weeks=(await request('/curriculum?batch='+group,a)).weeks;
    assert.deepEqual(weeks.map(w=>w.id),[week,second.id]);
    assert.equal((await request('/weeks?batch='+group,a)).weeks.length,2);
    const item=(await courseData()).weeks[0].items[0];
    assert.equal(item.seconds,120);
    assert.equal(item.body,'What is a model?');
    const edit={op:'rename',type:'video',id:uploaded,name:'Session 01',body:'Updated overview',week:second.id};
    await save(edit);
    assert.equal((await courseData()).weeks[0].id,second.id);
    await save({...edit,week:(await request('/weeks?batch='+batch,a)).weeks[0].id},404);
    const src=base+'/api/student/lms/media?campus=west&id='+uploaded;
    const res=await fetch(src,{headers:{cookie:student.cookie,range:'bytes=4-11'}});
    assert.equal(res.status,206);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()),data.subarray(4,12));
    const all=await fetch(src,{headers:{cookie:student.cookie}});
    assert.deepEqual(Buffer.from(await all.arrayBuffer()),data);
    for(let i=0;i<2;i++)await request('student:/complete',student,{member:learner,item:uploaded});
    assert.equal((await request('/member?id='+learner,a)).row.done,1);
    await request('student:/complete',student,{member:learner,item:assignment},404);
  });
  await t.test('Caption worker reads a completed video privately and skips it on the next run',async()=>{
    const {captionNext}=await import('./lms-captions.js');
    await inCampus('west',async()=>{
      const transcribe=async file=>{
        const data=await readFile(file);
        assert.equal(data.subarray(4,8).toString(),'ftyp');
        return 'A model uses examples to make predictions.';
      };
      assert.equal(await captionNext(transcribe),true);
      assert.equal(await captionNext(transcribe),false);
      const {transcript}=await request('/transcript?id='+uploaded,a);
      assert.equal(transcript,'A model uses examples to make predictions.');
    });
  });
  await t.test('Partial collections, retries, overpayment and reference protection',async()=>{
    const x={op:'payment',requestId:newId(),member:learner,amount:50025,method:'UPI',reference:'transaction-1'};
    await save(x);await save(x);
    await save({...x,requestId:newId()},409);
    await save({...x,requestId:newId(),amount:99999,reference:'other'},409);
    await save({...x,amount:-5},400);
    assert.equal((await request('',a)).fees.collected,50025);
    assert.equal((await request('/member?id='+learner,a)).receipts.length,1);
    assert.equal((await request('student:',student)).courses[0].paid,50025);
    await save({op:'fee',member:learner,fee:49999},409);
    await save({op:'fee',member:learner,fee:51000});
    assert.equal((await request('student:',student)).courses[0].fee,51000);
  });
  await t.test('Invite uses the enrolled address, charges once and rolls back failed mail',async()=>{
    Object.assign(process.env,{RESEND_API_KEY:'test',MAIL_FROM:'test@example.org'});
    const x={requestId:newId(),member:learner};
    const before=(await request('',a)).mail.credits;
    await request('/invite',a,x);await request('/invite',a,x);
    assert.equal(sent.length,1);
    assert.match(sent[0].text,/\/c\/west\/learn/);
    assert.deepEqual(sent[0].to,['user@test.invalid']);
    const bad=await save({...memberInput,email:'fail@test.invalid',batch:group});
    await request('/invite',a,{member:bad.id,requestId:newId()},502);
    assert.equal((await request('',a)).mail.credits,before-1);
    assert.ok((await request('/member?id='+bad.id,a)).row);
  });
  await t.test('Campus-scoped temporary password, rotation, enrolment and password-only session',async()=>{
    const email='user@test.invalid',password='a long test phrase 314159';
    const login=async(body,status,slug='west')=>{
      const res=await fetch(base+'/api/student/lms/password',{method:'POST',
        headers:{origin:base,'x-campus':slug,'content-type':'application/json'},body:JSON.stringify({email,password,...body})});
      const data=await res.json();
      assert.equal(res.status,status,data.error);
      return res.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
    };
    const getCode=()=>sent.at(-1).text.match(/Temporary password: ([A-Za-z0-9_-]{20})/)[1];
    const old=getCode();
    await request('/invite',a,{member:learner,requestId:newId()});
    const code=getCode();
    assert.notEqual(old,code);
    await login({setup:true,code:old},401);
    await login({setup:true,code},401,'east');
    await login({setup:true,code},200);
    await login({setup:true,code},401);
    await login({password:'not a matching passphrase'},401);
    const cookie=await login({},200);
    assert.match(cookie,/jr_session_learn_west=/);
    const account=await request('student:',{'x-campus':'west',cookie});
    assert.equal(account.courses[0].id,learner);
    assert.equal(account.jobReady,false);
    await request('',{'x-campus':'west',cookie},null,401);
    await request('/invite',a,{member:learner,requestId:newId()});
    await inCampus('west',()=>query("UPDATE lms_credential SET valid_until=now()-interval '1 day'"));
    await login({setup:true,code:getCode()},401);
    await login({},200);
  });
  await t.test('Common login, free and paid dashboard entitlements, CSRF and plan expiry',async()=>{
    const callback=async()=>{
      const start=await fetch(base+'/api/auth/google/start?campus=west&portal=hub',{redirect:'manual'});
      const state=new URL(start.headers.get('location')).searchParams.get('state');
      const cookie=start.headers.getSetCookie()[0].split(';')[0];
      const response=await fetch(base+'/api/auth/google/callback?'+new URLSearchParams({state,code:'student'}),
        {redirect:'manual',headers:{cookie}});
      return response.headers.get('location');
    };
    const checkPlan=async(tier,expected)=>{
      assert.equal((await request('student:',student)).jobTier,tier);
      const r=await fetch(base+'/api/student/lms/open-job',{method:'POST',headers:{...student,origin:base}});
      assert.equal(r.status,200);
      const cookie=r.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
      const dashboard=await fetch(base+'/api/student/dashboard',{headers:{'x-campus':'west',cookie}});
      const body=await dashboard.json();
      assert.equal(dashboard.status,200,body.error);
      assert.equal(body.subscription.planId,expected);
      assert.equal(body.user.email,'user@test.invalid');
      assert.equal(body.subscription.entitlements.aiMockInterview,tier==='paid');
    };
    assert.equal(await callback(),'/c/west/learn?choose=1');
    await checkPlan('free','free');
    const plan=(plan,status,days)=>inCampus('west',()=>query(
      "UPDATE users SET subscription_plan=$1, subscription_status=$2,subscription_expires_at=now()+$3*interval '1 day' WHERE email='user@test.invalid'",[plan,status,days]));
    await plan('pro_400','active',2);
    await checkPlan('paid','pro_400');
    assert.equal(await callback(),'/c/west/learn?choose=1');
    assert.equal((await request('student:',student)).jobReady,true);
    await request('student:/open-job',{...student,'x-csrf-token':'wrong'},{},403);
    const switcher=await fetch(base+'/api/student/lms/open-job',{method:'POST',headers:{...student,origin:base}});
    assert.equal((await switcher.json()).destination,'/c/west/');
    assert.match(switcher.headers.getSetCookie()[0],/^jr_session_student_west=/);
    assert.equal((await request('student:',student)).jobReady,true);
    await inCampus('west',()=>query("UPDATE workspace_products SET status='expired' WHERE product_name='Job Ready'"));
    await request('student:/open-job',student,{},403);
    assert.equal((await request('student:',student)).jobReady,false);
    await inCampus('west',()=>query("UPDATE workspace_products SET status='active' WHERE product_name='Job Ready'"));
    await plan('pro_400','active',-1);
    await checkPlan('free','free');
    await plan('free','inactive',0);
    const payment=newId();
    await inCampus('west',()=>query(`INSERT INTO onboarding_payments(id,student_name,student_email,program_slot,amount_inr,status)
      VALUES($1,'Demo learner','user@test.invalid','Spring',4999,'paid')`,[payment]));
    assert.equal(await callback(),'/c/west/learn?choose=1');
    await checkPlan('paid','pro_400');
    await inCampus('west',()=>query("UPDATE onboarding_payments SET status='cancelled' WHERE id=$1",[payment]));
    await checkPlan('free','free');
    await inCampus('west',()=>query("UPDATE users SET active=false WHERE email='user@test.invalid'"));
    await request('student:/open-job',student,{},403);
    assert.equal(await callback(),'/c/west/learn');
    await inCampus('west',()=>query("UPDATE users SET active=true WHERE email='user@test.invalid'"));
  });
  await t.test('Permanent removal, confirmation, campus isolation, receipt retention and name reuse',async()=>{
    await save({op:'rename',type:'program',id:course,name:'Cloud',cover:'data:text/html,bad'},400);
    await save({op:'rename',type:'program',id:course,name:'Cloud',cover:'data:image/jpeg;base64,/9j/4AAQ'});
    const c=await fetch(url+'/cover?campus=west&id='+course,{headers:{cookie:a.cookie}});
    assert.equal(c.headers.get('content-type'),'image/jpeg');
    const remove={op:'deleteProgram',id:course,name:'Cloud'};
    await save({...remove,name:'Wrong'},404);
    await save(remove,404,b);
    await save({...remove,op:'trash'},400);
    await save({op:'program',name:'cloud',art:0},409);
    assert.equal((await request('/member?id='+learner,a)).row.done,1);
    await save(remove);
    await save(remove,404);
    await save({...remove,op:'restore'},400);
    await request('/member?id='+learner,a,null,404);
    await assert.rejects(readFile(join(dir,'west',uploaded)),{code:'ENOENT'});
    await inCampus('west',async()=>{
      assert.equal(await queryOne('SELECT id FROM lms_program WHERE id=$1',[course]),null);
      assert.equal(await queryOne('SELECT id FROM lms_batch WHERE program=$1',[course]),null);
      assert.equal(await queryOne('SELECT id FROM lms_item WHERE batch=$1',[group]),null);
      assert.equal((await queryOne("SELECT member FROM lms_receipt WHERE reference='transaction-1'")).member,null);
      assert.equal((await queryOne("SELECT member FROM lms_mail WHERE provider_id='mail-test'")).member,null);
    });
    assert.deepEqual((await request('student:',student)).courses,[]);
    assert.equal((await request('/list?kind=member&batch='+group,a)).total,0);
    await request('student:/media?id='+uploaded,student,null,404);
    await request('/media?id='+uploaded,a,null,404);
    const replacement=await save({op:'program',name:'Cloud',art:1});
    assert.notEqual(replacement.id,course);
    await save({op:'program',name:'CLOUD',art:0},409);
    assert.equal('trash' in await request('',a),false);
  });
  await t.test('Common login preserves the Job Ready route when there is no active course',async()=>{
    const start=await fetch(base+'/api/auth/google/start?campus=west&portal=hub',{redirect:'manual'});
    const state=new URL(start.headers.get('location')).searchParams.get('state');
    const cookie=start.headers.getSetCookie()[0].split(';')[0];
    const result=await fetch(base+'/api/auth/google/callback?'+new URLSearchParams({state,code:'student'}),
      {redirect:'manual',headers:{cookie}});
    assert.equal(result.headers.get('location'),'/c/west/');
    assert.match(result.headers.getSetCookie()[0],/^jr_session_student_west=/);
  });
  await t.test('Legacy archived names can be used without purging archived rows',async()=>{
    const old=newId();
    await inCampus('west',()=>query("INSERT INTO lms_program(id,name,art,deleted_at) VALUES($1,'Legacy',1,now())",[old]));
    await save({op:'program',name:'Legacy',art:1});
    assert.ok(await inCampus('west',()=>queryOne('SELECT id FROM lms_program WHERE id=$1 AND deleted_at IS NOT NULL',[old])));
  });
  await t.test('Reused content survives, final owner removes disk and bucket files',async()=>{
    const make=async name=>{
      const {id}=await save({op:'program',name,art:1});
      const batch=(await save({op:'batch',program:id,name:'January',start:'2026-01-01'})).id;
      const week=(await save({op:'week',batch,name:'Materials'})).id;
      return {batch,week,remove:()=>save({op:'deleteProgram',id,name})};
    };
    const src=await make('Source'),dst=await make('Destination');
    const bytes=Buffer.from('0000ftypisom-shared');
    const params=new URLSearchParams({name:'Lesson',batch:src.batch,week:src.week});
    const item=await request('/upload?'+params,{...a,'content-type':'video/mp4'},bytes);
    const copy=()=>save({op:'reuse',name:'Copy',source:item.id,batch:dst.batch,week:dst.week});
    await save({op:'rename',type:'video',id:item.id,week:src.week,name:'Lesson',transcript:'Shared lesson notes.'});
    const copies=[await copy(),await copy()];
    assert.equal((await request('/transcript?id='+copies[0].id,a)).transcript,'Shared lesson notes.');
    process.env.LMS_BUCKET='private';
    const remote=await request('/prepare',a,{name:'Clip',batch:dst.batch,mime:'video/mp4',bytes:150,published:true});
    stored.head=Buffer.from('0000ftypisom');
    await request('/finish',a,{id:remote.id});
    delete process.env.LMS_BUCKET;
    await src.remove();
    for(const {id} of copies){
      const res=await fetch(url+'/media?campus=west&id='+id,{headers:{cookie:a.cookie}});
      assert.equal(res.status,200);
      assert.equal(await res.text(),bytes.toString());
    }
    await dst.remove();
    await assert.rejects(readFile(join(dir,'west',item.id)),{code:'ENOENT'});
    assert.deepEqual(removed,['west/'+remote.id]);
  });
  await t.test('Fresh campus upload without disk or bucket, retries, quota and cross-part seeking',async()=>{
    delete process.env.LMS_MEDIA_DIR;
    process.env.LMS_STARTER_MB='2';
    try{
      const fresh=(await save({op:'batch',program,name:'NOV',start:'2026-12-01'})).id;
      const person=await save({...memberInput,email:'user@test.invalid',batch:fresh});
      const data=process.env.LMS_TEST_VIDEO?await readFile(process.env.LMS_TEST_VIDEO):Buffer.from('0000ftypisom-test');
      const plan={batch:fresh,name:'First lesson',published:true,mime:'video/mp4',bytes:data.length};
      const small=await request('/prepare',a,plan);
      const part=(id,n)=>'/part?id='+id+'&part='+n;
      await request(part(small.id,0),b,data,404);
      await request(part(small.id,0),a,data);
      await request('/finish',a,{id:small.id});
      const path=base+'/api/student/lms/media?campus=west&id=';
      const res=await fetch(path+small.id,{headers:{cookie:student.cookie}});
      assert.equal(res.status,200);
      assert.deepEqual(Buffer.from(await res.arrayBuffer()),data);
      const courseData=await request('student:/course?id='+person.id,student);
      assert.equal(courseData.weeks[0].position,1);
      assert.equal(courseData.weeks[0].items[0].id,small.id);
      await request('student:/complete',student,{member:person.id,item:small.id});
      const {captionNext}=await import('./lms-captions.js');
      let temporary;
      await inCampus('west',()=>captionNext(async path=>{
        temporary=path;
        assert.deepEqual(await readFile(path),data);
        return 'From private inline video.';
      }));
      await assert.rejects(readFile(temporary),{code:'ENOENT'});
      assert.equal((await request('/transcript?id='+small.id,a)).transcript,'From private inline video.');
      await save({op:'credit',member:person.id,item:small.id,checked:false});
      const bytes=Buffer.concat([data,Buffer.alloc(1048588-data.length,7)]);
      const upload=await request('/prepare',a,{...plan,bytes:bytes.length});
      await request('/prepare',a,{...plan,bytes:bytes.length},413);
      const split=upload.partSize;
      await request(part(upload.id,0),a,bytes.subarray(0,split));
      await request('/finish',a,{id:upload.id},409);
      await request(part(upload.id,0),a,bytes.subarray(0,split));
      await request(part(upload.id,1),a,bytes.subarray(split));
      await request('/finish',a,{id:upload.id});
      const range=await fetch(path+upload.id,{headers:{cookie:student.cookie,range:'bytes=1048573-1048580'}});
      assert.equal(range.status,206);
      assert.deepEqual(Buffer.from(await range.arrayBuffer()),bytes.subarray(split-3,split+5));
      const pending=await request('/prepare',a,{...plan,bytes:50});
      await request('/cancel',a,{id:pending.id});
      await request(part(pending.id,0),a,Buffer.alloc(50),404);
      await save({op:'publish',id:small.id,published:false});
      await request('student:/media?id='+small.id,student,null,404);
    }finally{process.env.LMS_MEDIA_DIR=dir;delete process.env.LMS_STARTER_MB}
  });
  await t.test('Assignment submission belongs to one learner and locks after approval',async()=>{
    const task=(await save({op:'assignment',name:'Case study',body:'Submit',batch:other,due:'2026-12-30'})).id;
    const m=await save({...memberInput,email:'user@test.invalid',batch:other});
    const input={member:m.id,item:task,answer:'My analysis'};
    await request('student:/submit',student,{...input,member},404);
    await request('student:/submit',student,input);
    const rows=await request('/answers?id='+task,a);
    assert.equal(rows.answers[0].id,m.id);
    const detail=await request('/member?id='+m.id,a);
    assert.equal(detail.items.find(i=>i.id===task).answer,input.answer);
    await save({op:'credit',member:m.id,item:task,checked:true});
    await request('student:/submit',student,input,409);
    await save({op:'credit',member:m.id,item:task,checked:false});
  });
  await t.test('Independent outline, module sections, draft cloning, resource access and order',async()=>{
    const course=(await save({op:'program',name:'Robotics',art:1,description:'Build a robot'})).id;
    const fresh=(await save({op:'batch',program:course,name:'Spring',moduleName:'Motion',start:'2026-12-01'})).id;
    const person=await save({...memberInput,email:'user@test.invalid',batch:fresh});
    const read=()=>request('/curriculum?batch='+fresh,a);
    const portal=()=>request('student:/course?id='+person.id,student);
    assert.equal((await read()).modules[0].name,'Motion');
    assert.equal((await read()).weeks.length,0);
    await save({op:'outline',batch:fresh,body:'Week 1 — Motion'});
    assert.equal((await portal()).outline,'Week 1 — Motion');
    assert.equal((await portal()).weeks.length,0);
    const mod=await save({op:'module',batch:fresh,name:'Motors'});
    const w=await save({op:'week',batch:fresh,module:mod.id,name:'Week 1',description:'Starting up'});
    const y=await save({op:'week',batch:fresh,module:mod.id,name:'Week 2'});
    await save({op:'week',batch:other,module:mod.id,name:'Invalid'},404);
    await save({op:'move',batch:fresh,week:y.id,with:w.id});
    assert.equal((await read()).weeks[0].name,'Week 2');
    const entry={batch:fresh,week:w.id,name:'Motor primer',published:true};
    const lesson=await save({...entry,op:'text',body:'Notes'});
    await save({...entry,op:'link',url:'javascript:bad'},400);
    await save({...entry,op:'youtube',url:'https://example.org'},400);
    await save({...entry,op:'link',url:'https://example.org'});
    await save({...entry,op:'assignment',body:'Describe',due:'2026-12-20',published:false});
    const copy=await save({...entry,op:'reuse',source:video});
    await request('student:/media?id='+copy.id,student,null,404);
    await save({op:'publish',id:copy.id,published:true});
    const play=await fetch(base+'/api/student/lms/media?campus=west&id='+copy.id,{headers:{cookie:student.cookie}});
    assert.equal(play.status,200);
    assert.equal(await play.text(),'0000ftypisom-video-test');
    const pdf=Buffer.from('%PDF-1.4 file test');
    await request('/upload?'+new URLSearchParams({...entry,filename:'notes.pdf'}),{...a,'content-type':'application/pdf'},pdf);
    const clone=await save({op:'clone',week:w.id,batch:fresh,name:'Practice'});
    const cloned=(await read()).weeks.find(s=>s.id===clone.id);
    assert.equal(cloned.items.length,5);
    assert.ok(cloned.items.every(i=>!i.published));
    const result=await portal();
    assert.equal(result.weeks.length,1);
    assert.equal(result.weeks[0].module_name,'Motors');
    assert.equal(result.weeks[0].items.length,4);
    assert.equal(result.weeks[0].items.find(i=>i.kind==='pdf').filename,'notes.pdf');
    await request('student:/complete',student,{item:lesson.id,member:person.id});
    const destination=(await save({op:'program',name:'Shared Robotics',art:1})).id;
    const dest=(await save({op:'batch',program:destination,name:'Autumn',start:'2026-11-01'})).id;
    const seat=await save({...memberInput,email:'user@test.invalid',batch:dest});
    const transfer={op:'transfer',program:destination,batch:dest,module:dest,sourceBatch:fresh,sourceModule:mod.id,
      items:(await read()).weeks.find(q=>q.id===w.id).items.map(i=>i.id),matchPublished:true};
    await save(transfer,404,b);
    await save({...transfer,module:mod.id},404);
    await save({...transfer,items:[...transfer.items,video]},409);
    const imported=await save(transfer);
    assert.equal(imported.published,4);
    assert.equal(imported.copied,5);
    assert.equal((await save(transfer)).skipped,5);
    const weeks=(await request('student:/course?id='+seat.id,student)).weeks;
    assert.equal(weeks.length,1);
    assert.equal(weeks[0].description,'Starting up');
    assert.equal(weeks[0].items.length,4);
    assert.ok(weeks[0].items.every(i=>!i.logged));
    const importedVideo=weeks[0].items.find(i=>i.kind==='video');
    assert.notEqual(importedVideo.id,copy.id);
    const media=()=>fetch(base+'/api/student/lms/media?campus=west&id='+importedVideo.id,{headers:{cookie:student.cookie}});
    assert.equal(await (await media()).text(),'0000ftypisom-video-test');
    await save({op:'deleteProgram',id:course,name:'Robotics'});
    assert.equal(await (await media()).text(),'0000ftypisom-video-test');
    await save({op:'deleteProgram',id:destination,name:'Shared Robotics'});
  });
  await t.test('Separate cookies, enrolled admin email, four simultaneous courses and revocation',async()=>{
    const sign=async(token,portal,status=200)=>{
      const response=await fetch(base+'/api/auth/google',{method:'POST',headers:{origin:base,'x-campus':'west','content-type':'application/json'},
        body:JSON.stringify({idToken:token,portal})});
      assert.equal(response.status,status);
      const data=await response.json();
      return {'x-campus':'west','x-csrf-token':data.csrfToken,cookie:response.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')};
    };
    await sign('staff','learn',403);
    const staff=await sign('staff','admin');
    const job=await sign('verified','student');
    const groups=[];
    for(let i=0;i<4;i++){
      const name='Admin course '+i;
      const program=(await save({op:'program',name,art:i})).id;
      const intake=(await save({op:'batch',program,name:'Spring',start:'2026-12-01'})).id;
      const member=(await save({...memberInput,batch:intake,email:'WEST@test.invalid'})).id;
      groups.push({program,name,member,intake});
    }
    const learn=await sign('staff','learn');
    const cookie=[staff,job,learn].map(s=>s.cookie).join('; ');
    const all={...learn,cookie};
    assert.equal((await request('student:',all)).courses.length,4);
    assert.ok((await request('',{...staff,cookie})).programs.length);
    await request('student:',job,null,401);
    await request('student:',{...all,'x-campus':'east'},null,401);
    const fake=staff.cookie.replaceAll('_admin_','_learn_');
    await request('student:',{...all,cookie:fake},null,401);
    const {member}=groups[0];
    const study=(action,data={},status=200,h=all)=>request('student:/study',h,{action,member,...data},status);
    const note={title:'AI practice',body:'Use precision to measure positive predictions.'};
    await study('saveNote',note,403,{...all,'x-csrf-token':staff['x-csrf-token']});
    await study('saveNote',note,403);
    await request('student:/open-job',all,{},403);
    await study('notes',{},404,student);
    const upload=name=>request('/upload?'+new URLSearchParams({batch:groups[0].intake,name,published:true}),
      {...a,'content-type':'video/mp4'},Buffer.from('0000ftypisom-video-test'));
    const {id:item}=await upload('Classifiers');
    const text='WEBVTT\n1\n00:00:01.000 --> 00:00:10.000\nUse precision to measure positive predictions.';
    const {revision}=await request('/transcript',a,{id:item,text});
    await request('/transcript',a,{id:item,text},409);
    await request('/transcript?id='+item,b,null,404);
    await request('/transcript?id='+item,student,null,401);
    assert.equal((await request('/transcript?id='+item,a)).transcript,note.body);
    await study('summarise',{item},404);
    assert.equal((await study('notes')).notes.length,0);
    await request('student:/complete',all,{member,item});
    assert.ok((await study('summarise',{item})).updated);
    assert.equal((await study('summarise',{item})).updated,false);
    const {id}=(await study('notes')).notes[0];
    const {id:secondVideo}=await upload('Practice');
    await request('student:/complete',all,{member,item:secondVideo});
    const pages=(await study('notes')).notes;
    assert.equal(pages.length,1);
    assert.equal(pages[0].sessions.length,2);
    assert.equal(pages[0].sessions.find(v=>v.id===item).body,note.body);
    assert.equal(pages[0].sessions.find(v=>v.id===secondVideo).ready,false);
    const sticky={week:id,body:'private sticky',colour:'mint'};
    const pin=await study('sticky',sticky);
    await study('sticky',{...sticky,id:pin.id,colour:'sky'});
    assert.equal((await study('notes')).notes[0].stickies[0].colour,'sky');
    await study('removeSticky',{week:id,id:pin.id,member:groups[1].member},404);
    const otherUser=await save({...memberInput,email:'user@test.invalid',batch:groups[0].intake});
    await request('student:/complete',student,{item,member:otherUser.id});
    const secondLearner=await study('notes',{member:otherUser.id},200,student);
    assert.equal(secondLearner.notes[0].stickies.length,0);
    assert.equal(secondLearner.notes[0].sessions[0].body,note.body);
    await study('removeSticky',{member:otherUser.id,week:id,id:pin.id},404,student);
    await study('removeSticky',{week:id,id:pin.id});
    assert.equal((await study('notes')).notes[0].stickies.length,0);
    const {round}=await study('interview',{id,startRound:true});
    const turn=(index,fields={},code=200)=>study('answerTurn',{id,round,index,...fields},code);
    assert.equal((await turn(0,{answer:'Precision'})).verdict,'correct');
    await turn(0,{skip:true},409);
    await turn(1,{skip:true,member:otherUser.id},404);
    assert.equal((await turn(1,{answer:'unrelated response'})).verdict,'retry');
    assert.deepEqual((await study('roundHistory',{id})).reports,[]);
    const last=await turn(2,{skip:true});
    assert.deepEqual(last.report.outcomes,['correct','retry','skipped']);
    const history=await study('roundHistory',{id});
    assert.equal(history.reports[0].id,round);
    assert.ok(!JSON.stringify(history).includes('unrelated response'));
    const interview=await study('interview',{id});
    assert.equal(interview.questions.length,3);
    const answers=interview.questions.map(question=>({question,answer:'Precision'}));
    assert.ok((await study('interview',{id,answers})).feedback);
    assert.deepEqual(await study('interview',{id,answers,ratingsOnly:true}),{ok:true,ratings:[1,2,0]});
    await study('interview',{id,answers:answers.slice(0,2),ratingsOnly:true},400);
    await study('interview',{id,answers:answers.map(a=>({...a,answer:'invalid review'})),ratingsOnly:true},502);
    await request('/transcript',a,{id:item,text:text+' Updated.',revision});
    assert.equal((await study('notes')).notes[0].sessions.find(v=>v.id===item).body,null);
    await study('post',{kind:'mentor',body:'Help'},400);
    await study('post',{kind:'community',body:'Blocked'},403);
    await save({op:'post',batch:groups[0].intake,name:'Welcome',body:'Instructor only'});
    assert.equal((await study('messages',{kind:'community'})).messages[0].body,'Instructor only');
    await study('post',{kind:'peer',body:'Can you review?'});
    assert.equal((await study('messages',{kind:'peer'})).messages[0].body,'Can you review?');
    await save({op:'access',member,suspended:true});
    assert.equal((await request('student:',all)).courses.length,3);
    await request('student:/course?id='+member,all,null,404);
    await save({op:'access',member,suspended:false});
    assert.equal((await request('student:',all)).courses.length,4);
    const out=await fetch(base+'/api/auth/logout',{method:'POST',headers:{...all,origin:base,'x-portal':'learn'}});
    assert.equal(out.status,200);
    await request('student:',all,null,401);
    assert.ok((await request('',{...staff,cookie})).programs.length);
    const me=await fetch(base+'/api/auth/me',{headers:{...job,cookie}});
    assert.equal((await me.json()).user.email,'user@test.invalid');
    for(const g of groups)await save({op:'deleteProgram',name:g.name,id:g.program});
    await sign('staff','learn',403);
    await inCampus('west',()=>query("UPDATE workspace_products SET status='expired' WHERE product_name='Job Ready'"));
    await sign('verified','student',403);
    assert.deepEqual((await request('',a)).purchases,['LMS']);
    await inCampus('west',()=>query("UPDATE workspace_products SET status='active' WHERE product_name='Job Ready'"));
  });
  await t.test('Program and batch delivery to two verified Google identities, including private PDFs',async()=>{
    const google=async(code,portal='learn')=>{
      const start=await fetch(base+'/api/auth/google/start?campus=west&portal='+portal,{redirect:'manual'});
      const state=new URL(start.headers.get('location')).searchParams.get('state');
      const cookie=start.headers.getSetCookie()[0].split(';')[0];
      const r=await fetch(base+'/api/auth/google/callback?'+new URLSearchParams({state,code}),
        {redirect:'manual',headers:{cookie}});
      const cookies=r.headers.getSetCookie().map(c=>c.split(';')[0]);
      return {where:r.headers.get('location'),headers:{cookie:cookies.join('; '),'x-campus':'west',
        'x-csrf-token':cookies.find(v=>v.startsWith('jr_csrf_learn_west='))?.split('=')[1]||''}};
    };
    const pdf=process.env.LMS_TEST_BROCHURE?await readFile(process.env.LMS_TEST_BROCHURE):Buffer.from('%PDF-1.4\n% Academy catalog\n%%EOF\n');
    const brochure={action:'upload',filename:'Guide.pdf',data:pdf.toString('base64'),published:false};
    const info={format:'Self-paced',duration:'10 weeks',language:'Hindi',outcomes:'Train a small model'};
    const ai={op:'program',name:'Machine Learning',art:1,info,description:'Foundation course',brochure};
    await save({...ai,brochure:{...brochure,data:'ZmFrZQ=='}},400);
    const pid=(await save(ai)).id;
    const cloud=(await save({op:'program',name:'Cloud Essentials',art:3})).id;
    const group=async(program,name)=>(await save({op:'batch',name,program,start:'2026-01-01'})).id;
    const nov=await group(pid,'November'),dec=await group(pid,'December'),otherDec=await group(cloud,'December');
    const annaEmail='demo.anna@gmail.com',rajEmail='demo.raj@gmail.com';
    assert.match((await google('anna')).where,/learn\?error=/);
    await save({...memberInput,program:cloud,email:annaEmail,batch:nov},404);
    const anna=(await save({...memberInput,program:pid,batch:nov,email:'  '+annaEmail.toUpperCase()+'  '})).id;
    const raj=(await save({...memberInput,program:pid,batch:dec,email:rajEmail})).id;
    const extra=(await save({...memberInput,program:cloud,batch:otherDec,email:rajEmail})).id;
    const signA=await google('anna'),signB=await google('raj');
    assert.equal(signA.where,'/c/west/learn');
    assert.equal(signB.where,'/c/west/learn');
    assert.equal((await google('anna','hub')).where,'/c/west/learn?choose=1');
    const A=signA.headers,B=signB.headers;
    const load=h=>request('student:',h);
    const initial=await load(A);
    assert.equal(initial.jobTier,'free');
    assert.equal(initial.user.email,annaEmail);
    assert.deepEqual(initial.courses.map(c=>c.id),[anna]);
    assert.equal(initial.courses[0].info.duration,'10 weeks');
    assert.equal(initial.courses[0].brochure,null);
    assert.equal(await inCampus('west',()=>queryOne('SELECT id FROM users WHERE email=$1',[annaEmail])),null);
    const get=(key,headers,admin=false)=>fetch((admin?url:base+'/api/student/lms')+'/brochure?id='+key,{headers});
    assert.equal((await get(anna,A)).status,404);
    assert.equal((await get(pid,b,true)).status,404);
    assert.deepEqual(Buffer.from(await (await get(pid,a,true)).arrayBuffer()),pdf);
    const file=(await request('',a)).programs.find(p=>p.id===pid).brochure;
    assert.equal(file.bytes,pdf.length);
    assert.equal('pdf' in file,false);
    const publish={op:'brochure',id:pid,revision:file.revision,action:'publish',published:true};
    const live=await save(publish);
    await save(publish,409);
    for(const [member,h] of [[anna,A],[raj,B]]){
      const response=await get(member,h);
      assert.equal(response.headers.get('content-type'),'application/pdf');
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),pdf);
    }
    assert.equal((await get(extra,B)).status,404);
    assert.equal((await get(raj,A)).status,404);
    assert.equal((await get(anna,B)).status,404);
    assert.equal((await get(pid,A,true)).status,401);
    assert.equal((await get(anna,{...A,'x-campus':'east'})).status,401);

    const week=async batch=>(await save({op:'week',name:'Week 1',batch})).id;
    const first=await week(nov),second=await week(dec),third=await week(otherDec);
    const media=async(batch,week,name,mime,data,status=200)=>request('/upload?'+
      new URLSearchParams({batch,week,name,published:true}),{...a,'content-type':mime},data,status);
    const sample=process.env.LMS_TEST_VIDEO?await readFile(process.env.LMS_TEST_VIDEO):Buffer.from('0000ftypisom-video-test');
    await request('/prepare',a,{batch:nov,week:first,program:cloud,mime:'video/mp4',name:'Wrong program',bytes:sample.length},404);
    await request('/upload?'+new URLSearchParams({batch:nov,week:first,program:cloud,name:'Wrong program'}),
      {...a,'content-type':'video/mp4'},sample,404);
    await media(nov,second,'Mismatched week','video/mp4',sample,404);
    const clip=await media(nov,first,'Training','video/mp4',sample);
    const doc=await media(dec,second,'Lab guide','application/pdf',pdf);
    await media(nov,first,'Recap','audio/mpeg',Buffer.from('ID3-test-media'));
    await media(nov,first,'Diagram','image/png',Buffer.from('89504e470d0a1a0a00000000','hex'));
    const text=await save({op:'text',batch:otherDec,week:third,name:'Cloud basics',body:'Cloud',published:true});
    await save({op:'link',batch:dec,week:second,name:'Reference',url:'https://example.org',published:true});
    await save({op:'youtube',batch:nov,week:first,name:'Tutorial',url:'https://youtu.be/lesson',published:true});
    await save({op:'post',batch:nov,name:'For November',body:'Read the slides'});
    await save({op:'post',batch:dec,name:'For December',body:'Lab 1'});
    const exam=await save({op:'assignment',batch:nov,week:first,name:'November test',body:'Discuss',due:'2026-12-29'});
    const draft=await save({op:'text',batch:nov,week:first,name:'Hidden',body:'Draft',published:false});
    const course=(member,h)=>request('student:/course?id='+member,h);
    const kinds=async(member,h)=>(await course(member,h)).weeks.flatMap(w=>w.items.map(i=>i.kind)).sort();
    assert.deepEqual(await kinds(anna,A),['assignment','audio','image','video','youtube']);
    assert.deepEqual(await kinds(raj,B),['link','pdf']);
    assert.deepEqual(await kinds(extra,B),['text']);
    assert.deepEqual((await load(A)).activity.map(i=>i.name).sort(),['For November','November test']);
    assert.deepEqual((await load(B)).activity.map(i=>i.name),['For December']);
    assert.equal((await load(B)).courses.find(c=>c.id===extra).brochure,null);
    assert.equal((await load(A)).courses[0].brochure.filename,'Guide.pdf');
    const modules=(await request('/program-modules?id='+pid,a)).modules;
    assert.equal(modules.length,2);
    assert.equal(modules.find(m=>m.batch===nov).published,5);
    await request('student:/course?id='+raj,A,null,404);
    await request('student:/complete',A,{member:anna,item:text.id},404);
    await request('student:/complete',A,{member:anna,item:draft.id},404);
    await request('student:/submit',B,{member:raj,item:exam.id,answer:'Wrong class'},404);
    await request('student:/media?id='+clip.id,B,null,404);
    await request('student:/media?id='+doc.id,A,null,404);
    const own=await fetch(base+'/api/student/lms/media?campus=west&id='+clip.id,{headers:A});
    assert.deepEqual(Buffer.from(await own.arrayBuffer()),sample);
    await save({op:'publish',id:clip.id,published:false});
    await request('student:/media?id='+clip.id,A,null,404);
    await save({op:'publish',id:draft.id,published:true});
    assert.ok((await kinds(anna,A)).includes('text'));
    await save({op:'access',member:raj,suspended:true});
    assert.equal((await get(raj,B)).status,404);
    assert.deepEqual((await load(B)).courses.map(c=>c.id),[extra]);
    await save({op:'access',member:raj,suspended:false});
    const privateDraft=await save({...publish,revision:live.revision,published:false});
    assert.equal((await get(anna,A)).status,404);
    const replaced=await save({op:'brochure',id:pid,...brochure,revision:privateDraft.revision,filename:'New.pdf',published:true});
    assert.equal((await load(A)).courses[0].brochure.filename,'New.pdf');
    await save({op:'brochure',id:pid,action:'remove',revision:replaced.revision});
    assert.equal((await get(anna,A)).status,404);
    await request('student:/open-job',A,{});
    assert.equal(await inCampus('west',async()=>(await queryOne('SELECT role FROM users WHERE email=$1',[annaEmail])).role),'student');
    await save({op:'deleteProgram',name:ai.name,id:pid});
    await save({op:'deleteProgram',name:'Cloud Essentials',id:cloud});
  });
  await t.test('Checklist, eligibility, duplicate issuance, activity and AI isolation',async()=>{
    await save({op:'issue',member},409);
    for(const item of [assignment,video])await save({op:'credit',member,item,checked:true});
    assert.equal((await request('/member?id='+member,a)).row.done,2);
    assert.equal((await request('/list?kind=member&status=ready',a)).total,1);
    await save({op:'issue',member});await save({op:'issue',member},409);
    assert.equal((await request('/list?kind=member&status=issued',a)).total,1);
    const data=await request('',a);
    assert.equal(data.history.at(-1).done,2);
    assert.equal(data.batches.find(x=>x.id===batch).percent,100);
    assert.equal((await request('/ask',a,{question:'How many programs?'})).answer,'Based on aggregate LMS data.');
    assert.match((await request('/ask',a,{question:'Jobs?'})).answer,/LMS/);
    await inCampus('west',()=>query("UPDATE workspace_products SET status='expired' WHERE product_name='LMS'"));
    await request('/media?id='+video,a,null,403);
    await inCampus('west',()=>query("UPDATE workspace_products SET status='active' WHERE product_name='LMS'"));
  });
  await t.test('Existing Job Ready user, enrolled admin and all four portals stay independent on main',async()=>{
    await enable('main');
    const adminSess=await headers('main');
    const prog=(await request('/save',adminSess,{op:'program',name:'Main AI',art:2})).id;
    const grp=(await request('/save',adminSess,{op:'batch',program:prog,name:'Dec',start:'2026-12-01'})).id;
    const learnerEmail='user@test.invalid';
    const staffEmail='west@test.invalid';
    await request('/save',adminSess,{op:'member',name:'Existing JR',email:learnerEmail,batch:grp,enrolled:'2026-12-01'});
    await request('/save',adminSess,{op:'member',name:'Enrolled Staff',email:staffEmail,batch:grp,enrolled:'2026-12-01'});
    await query("INSERT INTO users(id,email,name,role,active) VALUES($1,$2,'Main Admin','admin',true) ON CONFLICT(email) DO UPDATE SET role='admin',active=true",[newId(),staffEmail]);

    const prevBase=process.env.BASE_URL;
    process.env.BASE_URL='https://jobtest-phi.vercel.app';
    try{
      const oauthLearn=async code=>{
        const r1=await fetch(base+'/api/auth/google/start?campus=main&portal=learn',{redirect:'manual'});
        const state=new URL(r1.headers.get('location')).searchParams.get('state');
        const pin=r1.headers.getSetCookie()[0].split(';')[0];
        const r2=await fetch(base+'/api/auth/google/callback?'+new URLSearchParams({state,code}),{redirect:'manual',headers:{cookie:pin}});
        assert.equal(r2.status,302);
        assert.equal(r2.headers.get('location'),'/learn');
        const cookies=r2.headers.getSetCookie().filter(c=>!c.includes('Max-Age=0'));
        assert.ok(cookies.every(c=>!c.includes('; Secure')),'HTTP localhost cookies omit Secure even when BASE_URL is https');
        return {cookie:cookies.map(c=>c.split(';')[0]).join('; ')};
      };

      const signMain=async(token,portal)=>{
        const r=await fetch(base+'/api/auth/google',{method:'POST',headers:{origin:base,'content-type':'application/json'},
          body:JSON.stringify({idToken:token,portal})});
        assert.equal(r.status,200);
        const body=await r.json();
        return {cookie:r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; '),csrf:body.csrfToken};
      };

      // Existing Job Ready student can hold both Job Ready Student and LMS Student sessions simultaneously.
      const jrStudent=await signMain('verified','student');
      const lmsStudent=await oauthLearn('student');
      const bothCookies=jrStudent.cookie+'; '+lmsStudent.cookie;
      const lmsRes=await request('student:',{cookie:bothCookies,'x-campus':'main'});
      assert.equal(lmsRes.courses[0].name,'Main AI');
      const jrMe=await (await fetch(base+'/api/auth/me',{headers:{cookie:bothCookies}})).json();
      assert.equal(jrMe.user.email,learnerEmail);

      // Deactivating the Job Ready user account does not block explicit LMS enrolment login.
      await query("UPDATE users SET active=false WHERE email=$1",[learnerEmail]);
      const lmsAfterDeactivate=await oauthLearn('student');
      assert.equal((await request('student:',{cookie:lmsAfterDeactivate.cookie,'x-campus':'main'})).courses.length,1);

      // Enrolled admin can use LMS learner session without gaining admin or owner privileges.
      const adminLearn=await oauthLearn('teacher');
      assert.equal((await request('student:',{cookie:adminLearn.cookie,'x-campus':'main'})).courses[0].name,'Main AI');
      await request('',{cookie:adminLearn.cookie,'x-campus':'main'},null,401);
      assert.equal((await fetch(base+'/api/admin/dashboard',{headers:{cookie:adminLearn.cookie}})).status,401);
      assert.equal((await fetch(base+'/api/owner/overview',{headers:{cookie:adminLearn.cookie}})).status,401);

      // All four independent sessions (Job Ready Student, LMS Student, Client Admin, SaaS Owner) coexist cleanly.
      await query("UPDATE users SET active=true WHERE email=$1",[learnerEmail]);
      const jr2=await signMain('verified','student');
      const mainAdmin=await signMain('staff','admin');
      const ownerRow=await queryOne("INSERT INTO users(id,email,name,role,active) VALUES($1,$2,'Owner','super_admin',true) ON CONFLICT(email) DO UPDATE SET role='super_admin',active=true RETURNING id",[newId(),OWNER]);
      const ownerSess=await createSession(ownerRow.id,true,OWNER,'owner');
      const ownerCookie='jr_session_owner_main='+ownerSess.sessionToken+'; jr_csrf_owner_main='+ownerSess.csrfToken;
      const allFour=[jr2.cookie,adminLearn.cookie,mainAdmin.cookie,ownerCookie].join('; ');

      assert.equal((await (await fetch(base+'/api/auth/me',{headers:{cookie:allFour}})).json()).user.email,learnerEmail);
      assert.equal((await (await fetch(base+'/api/auth/me',{headers:{cookie:allFour,'x-portal':'learn'}})).json()).user.email,staffEmail);
      assert.equal((await (await fetch(base+'/api/auth/me',{headers:{cookie:allFour,'x-portal':'admin'}})).json()).user.email,staffEmail);
      assert.equal((await (await fetch(base+'/api/auth/me',{headers:{cookie:allFour,'x-portal':'owner'}})).json()).user.email,OWNER);

      // Logging out of LMS Student keeps the other three sessions active.
      const lmsCsrf=adminLearn.cookie.split('; ').find(c=>c.startsWith('jr_csrf_learn_main=')).split('=')[1];
      const logoutRes=await fetch(base+'/api/auth/logout',{method:'POST',headers:{origin:base,cookie:allFour,'x-portal':'learn','x-csrf-token':lmsCsrf}});
      assert.equal(logoutRes.status,200);
      await request('student:',{cookie:allFour},null,401);
      assert.equal((await (await fetch(base+'/api/auth/me',{headers:{cookie:allFour}})).json()).user.email,learnerEmail);
      assert.equal((await (await fetch(base+'/api/auth/me',{headers:{cookie:allFour,'x-portal':'admin'}})).json()).user.email,staffEmail);
      assert.equal((await (await fetch(base+'/api/auth/me',{headers:{cookie:allFour,'x-portal':'owner'}})).json()).user.email,OWNER);
    }finally{
      process.env.BASE_URL=prevBase;
    }
  });
});
