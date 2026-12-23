import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { newId,queryOne,query,runMigrations,setPoolForTests } from '../server/db.js';
import {createAdminBatch,createAdminJob,updateAdminJob,deleteAdminJob,updateStudentBatch,
  createPoster,listPosters,addAdminByEmail,removeAdminById,getJobReadyAdminSnapshot} from '../server/services/adminService.js';
import {inviteStudent,claimInvite,revokeInvite,editIdentity,promoteAdmin,recentInvites} from '../server/services/placementService.js';
import {listBatchJobsForStudent,applyToJobForStudent} from '../server/services/jobsService.js';
import {listNotifications,saveStudentProfile,buildDraftResumeForAts,generateAimGapReport,getStudentDashboardState} from '../server/services/studentService.js';

test('Job Ready campus workflow', async t=>{
  const db=new PGlite();
  setPoolForTests(db);
  t.after(()=>db.close());
  globalThis.fetch=async()=>{throw Error('Offline test')};
  delete process.env.LLM_API_KEY;
  await runMigrations();
  assert.equal((await runMigrations()).applied.length,0);
  async function account(role){
    const id=newId();
    return queryOne('INSERT INTO users(id,email,name,role) VALUES ($1,$2,$3,$4) RETURNING *',[id,id+'@example.test','Demo User',role]);
  }
  const admin=await account('admin'),owner=await account('super_admin'),a=await account('student'),b=await account('student');
  const batch=await createAdminBatch(admin,'Placement 2027');
  const next=await createAdminBatch(admin,'Design');
  await t.test('Only matching students can claim, and only once',async()=>{
    assert.equal(a.batch,'Unassigned');
    const make=()=>inviteStudent(admin,{batch:batch.id,email:a.email.toUpperCase()});
    const first=await make();
    await revokeInvite(admin,first.id);
    await assert.rejects(claimInvite(a,first.token));
    const expired=await make();
    await query("UPDATE batch_invitations SET expires_at=now()-interval '1 day' WHERE id=$1",[expired.id]);
    await assert.rejects(claimInvite(a,expired.token));
    const old=await make(), current=await make();
    await assert.rejects(claimInvite(a,old.token));
    await assert.rejects(claimInvite(b,current.token));
    assert.equal((await claimInvite(a,current.token)).batch,batch.name);
    await assert.rejects(claimInvite(a,current.token));
    assert.ok((await recentInvites()).some(i=>i.id===current.id&&i.status==='Joined'));
    const superseded=await inviteStudent(admin,{batch:batch.id,email:b.email});
    await updateStudentBatch(admin,b.id,next.id);
    await assert.rejects(claimInvite(b,superseded.token));
  });
  await t.test('Jobs, applications and notifications respect the audience',async()=>{
    const values={batch:batch.id,title:'Analyst',company:'Studio',description:'SQL and analytics',applyUrl:'https://example.test/apply'};
    await assert.rejects(createAdminJob(admin,{...values,batch:'unknown'}));
    await assert.rejects(createAdminJob(admin,{...values,applyUrl:'javascript:void(0)'}));
    const job=await createAdminJob(admin,values);
    const jobs=async u=>(await listBatchJobsForStudent(u.id)).adminPicks;
    assert.equal((await jobs(a))[0].id,job.id);
    assert.equal((await jobs(b)).length,0);
    const notified=await queryOne("SELECT count(*) AS count FROM notifications WHERE kind='new_job'");
    assert.equal(Number(notified.count),1);
    assert.ok((await listNotifications(a.id)).some(n=>n.kind==='new_job'));
    await updateStudentBatch(admin,a.id,next.id);
    assert.ok(!(await listNotifications(a.id)).some(n=>n.kind==='new_job'));
    await updateStudentBatch(admin,a.id,batch.id);
    const payload={jobId:job.id,jobTitle:'Incorrect',company:'Incorrect',source:'real'};
    await assert.rejects(applyToJobForStudent(b.id,payload),/batch/);
    assert.equal((await applyToJobForStudent(a.id,payload)).job_title,job.title);
    await updateAdminJob(admin,job.id,{batch:next.id});
    assert.equal((await jobs(a)).length,0);
    assert.equal((await jobs(b)).length,1);
    await deleteAdminJob(admin,job.id);
    assert.equal((await jobs(b)).length,0);
  });
  await t.test('All-batch updates and campus snapshot',async()=>{
    const post=await createPoster(admin,{headline:'Campus day',caption:'Friday',batch:'all',bgFrom:'#123456'});
    for(const user of [a,b])assert.ok((await listPosters(user.id)).some(p=>p.id===post.id && p.bgFrom==='#123456'));
    const snap=await getJobReadyAdminSnapshot(admin);
    assert.equal(snap.students.find(s=>s.id===a.id).batchId,batch.id);
  });
  await t.test('ATS, role selection, offline fallback and profile edit',async()=>{
    const intake={personal:{name:'Ava Demo',email:a.email},summary:'Data analyst with SQL projects',skills:{technical:['SQL']},
      projects:[{title:'Dashboard',description:'Analysed 100 orders with SQL'}],education:[{degree:'BSc',college:'College'}]};
    await saveStudentProfile(a.id,{intake,resume:buildDraftResumeForAts(intake)});
    const values={aimRole:'Data Analyst',sourceMode:'resume',preferredRoles:['Data Analyst','BI Developer']};
    await assert.rejects(generateAimGapReport(a.id,{...values,preferredRoles:['Data Analyst','Data analyst']}));
    await generateAimGapReport(a.id,values);
    await assert.rejects(editIdentity(a,{name:'Test',github:'https://example.org/'}));
    await editIdentity(a,{name:'Ava',github:'github.com/ava',linkedin:'https://www.linkedin.com/in/ava'});
    const state=await getStudentDashboardState(a.id);
    assert.equal(state.user.name,'Ava');
    assert.equal(state.profile.intake.personal.github,'https://github.com/ava');
    assert.ok(Number.isFinite(state.profile.atsScore));
    assert.deepEqual(state.profile.preferredRoles,values.preferredRoles);
    assert.equal(state.gapReport.aimRole,'Data Analyst');
  });
  await t.test('Only a super admin can grant full access',async()=>{
    const helper=await addAdminByEmail(owner,'helper@example.test');
    const secondAdmin=await addAdminByEmail(owner,'second@example.test');
    await assert.rejects(addAdminByEmail(admin,'unauth@example.test'));
    await assert.rejects(removeAdminById(admin,secondAdmin.id));
    await assert.rejects(removeAdminById(admin,helper.id));
    await assert.rejects(promoteAdmin(admin,helper.id));
    await assert.rejects(promoteAdmin(owner,b.id));
    await promoteAdmin(owner,helper.id);
    assert.equal((await queryOne('SELECT role FROM users WHERE id=$1',[helper.id])).role,'super_admin');
    await assert.rejects(removeAdminById(owner,helper.id));
    await removeAdminById(owner,secondAdmin.id);
    assert.equal((await queryOne('SELECT role FROM users WHERE id=$1',[secondAdmin.id])).role,'student');
  });
});
