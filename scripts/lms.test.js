import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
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
  let stored;
  const lmsBucket=async()=>({
    put:async(key,mime,bytes)=>{stored={key,mime,bytes,head:Buffer.alloc(12)};return 'https://bucket.invalid/'+key},
    inspect:async key=>{assert.equal(key,stored.key);return stored},
    read:async key=>'https://read.invalid/'+key
  });
  delete process.env.LMS_BUCKET;
  resetBootstrapForTests();
  await runMigrations();await runMigrations();
  const server=createServer((req,res)=>handleApiRequest(req,res,{lmsBucket,callLlm:async input=>{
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
    const r=await fetch(url+suffix,{method:body?'POST':'GET',headers:{origin:base,'content-type':'application/json',...headers},
      body:Buffer.isBuffer(body)?body:body?JSON.stringify(body):undefined});
    const result=await r.json();
    assert.equal(r.status,code,suffix+' '+result.error);
    return result;
  }
  await request('',{},null,401);
  const headers=async(slug,member=false)=>inCampus(slug,async()=>{
    const user=member?await authenticateWithVerifiedGoogleUser({email:'user@test.invalid',name:'Learner',sub:'user'},'student'):
      await queryOne("SELECT * FROM users WHERE role='super_admin' LIMIT 1");
    const session=await createSession(user.id);
    return {'x-campus':slug,cookie:'jr_session_'+slug+'='+session.sessionToken,'x-csrf-token':session.csrfToken};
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
    await request('',await headers('west',true),null,403);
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
  });
});
