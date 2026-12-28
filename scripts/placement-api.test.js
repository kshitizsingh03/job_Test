import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import {newId,queryOne,setPoolForTests} from '../server/db.js';
import {createSession} from '../server/lib/auth.js';

// Build a small synthetic, text-based PDF. No student record or API key is required.
function pdf(){
  const lines=['Ava Smith','ava@example.test','BSc Computer Science, University 2025','Data analyst with experience in SQL, spreadsheets and reporting.',
    'Designed a SQL dashboard covering one hundred customer orders.',
    'Presented monthly trends and key insights to project team members.'];
  const stream='BT /F1 11 Tf 50 740 Td 14 TL '+lines.map(x=>'('+x+') Tj T*').join(' ')+' ET';
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream'];
  let file='%PDF-1.4\n',xref='xref\n0 6\n0000000000 65535 f \n';
  objects.forEach((s,i)=>{xref+=String(file.length).padStart(10,'0')+' 00000 n \n';file+=(i+1)+' 0 obj\n'+s+'\nendobj\n'});
  return Buffer.from(file+xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+file.length+'\n%%EOF');
}

test('HTTP routes, sessions and resume import with a simulated model',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());setPoolForTests(db);
  Object.assign(process.env,{ADMIN_EMAIL:'owner@example.test',ADMIN_PASSWORD:newId(),LLM_MODEL:'test',
    LLM_API_KEY:'offline-test',LLM_BASE_URL:'https://example.test/v1',LLM_PROVIDER:'openai',DATABASE_URL:'postgres://example.test/test',GOOGLE_CLIENT_ID:'test'});
  const {handleApiRequest,ensureBootstrapReady}=await import('../server/httpHandler.js');
  await ensureBootstrapReady();
  async function session(role) {
    const id=newId(),email=id+'@example.test';
    await queryOne('INSERT INTO users(id,email,name,role) VALUES ($1,$2,$3,$4) RETURNING id',[id,email,'Demo',role]);
    const {sessionToken,csrfToken}=await createSession(id,false,null,role);
    return {email,headers:{'x-csrf-token':csrfToken,cookie:'jr_session_'+role+'_main='+sessionToken+'; jr_csrf_'+role+'_main='+csrfToken}};
  }
  const admin=await session('admin'),student=await session('student');
  let sent;
  Object.assign(process.env,{MAIL_FROM:'team@example.test',RESEND_API_KEY:'test',BASE_URL:'https://example.test'});
  const mail=async(url,options)=>{sent=JSON.parse(options.body);return Response.json({id:'mail-id'})};
  async function api(person,url,body,expected=200){
    let response;
    const res={setHeader(){},end(raw){response=JSON.parse(raw)}};
    await handleApiRequest({url:'/api/'+url,method:body?'POST':'GET',headers:{host:'localhost',origin:'http://localhost',...person.headers},body},res,url==='admin/invites'?{fetch:mail}:{});
    assert.equal(res.statusCode,expected,url+' '+(response?.error||''));
    return response;
  }
  await api(student,'admin/invites',{},401);
  await api(admin,'admin/promote',{},403);
  await api({headers:{cookie:admin.headers.cookie}},'admin/invites',{},403);
  await api(student,'admin/profile',undefined,401);
  await api(student,'admin/gmail/connect',{},401);
  await api(admin,'student/posters/like',{id:newId(),liked:true},401);
  const {poster}=await api(admin,'admin/posters',{headline:'Campus meetup',batch:'all'},201);
  const feedback={id:poster.id,liked:true};
  await api({headers:{cookie:student.headers.cookie}},'student/posters/like',feedback,403);
  assert.equal((await api(student,'student/posters/like',feedback)).likes,1);
  assert.equal((await api(student,'student/posters/like',feedback)).likes,1);
  assert.equal((await api(student,'posters')).posters[0].liked,true);
  assert.equal((await api(admin,'admin/posters')).posters[0].likes,1);
  await api(student,'student/posters/like',{...feedback,liked:false});
  assert.equal((await api(student,'posters')).posters[0].liked,false);
  assert.equal((await api(admin,'admin/posters')).posters[0].likes,0);
  await api(admin,'student/practice/analysis',{},401);
  await api(student,'jobs/search',{},410);
  assert.equal((await api(student,'student/practice/analysis',{})).attempts,0);
  const practiceId=newId();
  await api(student,'student/practice',{id:practiceId,track:'aptitude',seconds:24,answers:{'apt-2':1},timeMs:{'apt-2':18000}});
  await api(student,'student/practice/analysis',{groupId:newId()},404);
  globalThis.fetch=async()=>Response.json({choices:[{message:{content:JSON.stringify({summary:'Review probability.',steps:['Practise dice outcomes.']})}}]});
  const insight=await api(student,'student/practice/analysis',{groupId:practiceId});
  assert.equal(insight.series[0].pace,18);
  assert.equal(insight.topics[0].topic,'Probability');
  assert.equal(insight.advice.summary,'Review probability.');
  const dashboard=await api(admin,'admin/batches',{name:'Engineering'});
  const batch=dashboard.batches.find(b=>b.name==='Engineering').id;
  const invite=await api(admin,'admin/invites',{email:student.email,batch,name:'Ava',phone:'9999999999',college:'MIT',stream:'CS',requestId:newId()});
  assert.equal(invite.token,undefined);
  assert.equal(invite.credits,99);
  assert.deepEqual(sent.to,[student.email]);
  const token=sent.text.split('#join=')[1].slice(0,64);
  await api(student,'student/invites/claim',{token});
  await api(admin,'admin/jobs',{batch,title:'Engineer',company:'Company',description:'Test',applyUrl:'https://example.test/'},201);
  assert.equal((await api(student,'jobs/batches')).adminPicks[0].title,'Engineer');
  const intake={personal:{name:'Ava Smith',email:'ava@example.test'},skills:{technical:['SQL']},summary:'Data analyst with experience in SQL, spreadsheets and reporting.',
    projects:[{title:'Sales dashboard',description:'Designed a SQL dashboard covering one hundred customer orders.'}]};
  globalThis.fetch=async ()=>Response.json({choices:[{message:{content:JSON.stringify(intake)}}],usage:{total_tokens:50}});
  const result=await api(student,'resume/import',{dataBase64:pdf().toString('base64'),fileName:'resume.pdf',mimeType:'application/pdf'});
  assert.ok(Number.isFinite(result.atsReport.score));assert.equal(result.intake.personal.name,'Ava Smith');
  const state=await api(student,'student/dashboard');
  assert.equal(state.profile.atsScore,result.atsReport.score);
  assert.equal(state.user.batch,'Engineering');
  assert.equal(state.profile.aimConfirmed,false);
  globalThis.fetch=async ()=>Response.json({choices:[{message:{content:JSON.stringify({strengths:['SQL'],missingSkills:[{skill:'Python'}],readinessEstimate:60})}}]});
  await api(student,'student/onboarding/complete',{aimRole:'Data Analyst',preferredRoles:['Data Analyst','Developer','Data Scientist'],sourceMode:'resume'});
  const done=await api(student,'student/dashboard');
  assert.equal(done.profile.preferredRoles.length,3);
  assert.equal(done.gapReport.missingSkills[0].skill,'Python');
  await api(student,'student/identity',{name:'Ava',linkedin:'linkedin.com/in/ava'});
  assert.equal((await api(student,'student/dashboard')).user.name,'Ava');
  const generated={summary:'Data analyst experienced in reporting and SQL dashboards.',
    skillsGrouped:[{category:'Technical',items:['SQL']}],
    projects:[{title:'Sales dashboard',bullets:['Designed a SQL dashboard covering one hundred customer orders.']}]};
  globalThis.fetch=async()=>Response.json({choices:[{message:{content:JSON.stringify(generated)}}]});
  const updated={...done.profile.intake,personal:{...done.profile.intake.personal,name:'Ava Smith',phone:'9999990000',city:'Delhi'},
    education:[{degree:'Computer Science',college:'Example University',year:'2025'}]};
  const fresh=await api(student,'resume/generate',{intake:updated,regenerate:true});
  assert.equal(fresh.resume.summary,generated.summary);
  assert.equal((await api(student,'student/dashboard')).profile.atsScore,fresh.atsReport.score);
});
