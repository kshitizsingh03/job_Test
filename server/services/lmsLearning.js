import {downloadBrochure} from './lmsPrograms.js';
import {jobStudentAccess} from './studentAccess.js';
import {query,queryAll,queryOne,inTransaction} from '../db.js';
import {check,client as workspace} from './platform.js';
import {assertWorkspaceProductAccess} from './adminService.js';

export const id=x=>{check(typeof x==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x),'Select a valid record.');return x};
export const str=(x,max=100)=>{check(typeof x==='string'&&x.trim()&&x.length<=max,'Please check the required fields.');return x.trim()};
export const found=r=>{check(r,'This record is no longer available.',404);return r};

export const activeBatches='SELECT b.id FROM lms_batch b JOIN lms_program p ON p.id=b.program WHERE p.deleted_at IS NULL';
export const money=n=>{
  check(Number.isSafeInteger(n)&&n>=0&&n<=1_000_000_000,'Enter a valid fee.');
  return n;
};
export function image(data){
  if(!data)return null;
  check(typeof data==='string'&&data.length<=135000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(data),'Choose a smaller JPG or PNG image.');
  return data;
}
export async function cover(res,program){
  const {cover}=found(await queryOne('SELECT cover FROM lms_program WHERE id=$1 AND deleted_at IS NULL AND cover IS NOT NULL',[id(program)]));
  res.writeHead(200,{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'private,max-age=300'});
  res.end(Buffer.from(cover.split(',')[1],'base64'));
  return true;
}
export async function activeBatch(batch){
  return found(await queryOne(`SELECT fee FROM lms_batch WHERE id=$1 AND id IN (${activeBatches})`,[id(batch)]));
}
export async function addWeek(batch,name,module=batch,description=''){
  await activeBatch(batch);
  await query('SELECT id FROM lms_batch WHERE id=$1 FOR UPDATE',[batch]);
  found(await queryOne('SELECT id FROM lms_module WHERE batch=$1 AND id=$2',[batch,id(module)]));
  return queryOne(`INSERT INTO lms_week(batch,name,position,module_id,description)
    SELECT $1,$2,coalesce(max(position),0)+1,$3,$4 FROM lms_week WHERE batch=$1 RETURNING id`,
    [batch,str(name,80),module,description?str(description,250):'']);
}
export async function weekId(batch,week){
  await activeBatch(batch);
  if(week)return found(await queryOne('SELECT id FROM lms_week WHERE batch=$1 AND id=$2',[batch,id(week)])).id;
  // Old uploads have no week. Create Week 1 once, including for concurrent first uploads.
  const args=[batch];
  await query("INSERT INTO lms_week(batch,name,position,module_id) VALUES($1,'Getting started',1,$1) ON CONFLICT DO NOTHING",args);
  return (await queryOne('SELECT id FROM lms_week WHERE batch=$1 AND position=1',args)).id;
}
export async function videoFields({batch,week,body,seconds}){
  const duration=Number(seconds||0);
  check(Number.isInteger(duration)&&duration>=0&&duration<86400,'Invalid video duration.');
  return [await weekId(batch,week),body?str(body,600):'',duration||null];
}

export async function curriculum(batch,member=null){
  await activeBatch(batch);
  const modules=await queryAll('SELECT id,name FROM lms_module WHERE batch=$1 ORDER BY created,id',[batch]);
  const {outline}=await queryOne('SELECT outline FROM lms_batch WHERE id=$1',[batch]);
  const weeks=await queryAll(`SELECT w.id,w.position,w.name,w.description,w.module_id,m.name AS module_name
    FROM lms_week w JOIN lms_module m ON m.id=w.module_id WHERE w.batch=$1 ORDER BY m.created,m.id,w.position`,[batch]);
  const items=await queryAll(`SELECT i.id,i.name,i.kind,i.batch,i.week_id,i.body,i.url,i.filename,i.seconds,i.due::text,
      i.published,i.bytes,i.created,c.logged,s.answer,s.submitted FROM lms_item i
    LEFT JOIN lms_submission s ON s.item=i.id AND s.member=$2
    LEFT JOIN lms_credit c ON c.item=i.id AND c.member=$2
    WHERE i.batch=$1 AND i.kind<>'post' AND ($2::uuid IS NULL OR i.published)
    ORDER BY i.created,i.id`,[batch,member]);
  const groups=new Map(weeks.map(w=>[w.id,{...w,items:[]}]));
  for(const item of items)groups.get(item.week_id)?.items.push(item);
  return {outline,modules,weeks:[...groups.values()].filter(w=>!member||w.items.length)};
}

export async function recordPayment(x,actor){
  const key=id(x.requestId),amount=money(x.amount),method=x.method,ref=x.reference?str(x.reference,70):'';
  check(amount>0&&['Cash','Bank transfer','Card','UPI'].includes(method),'Enter the received amount and payment method.');
  const row=found(await queryOne(`SELECT fee FROM lms_member WHERE id=$1 AND batch IN (${activeBatches}) FOR UPDATE`,[id(x.member)]));
  const old=await queryOne('SELECT * FROM lms_receipt WHERE id=$1',[key]);
  if(old){
    check(old.member===x.member&&old.amount===amount&&old.method===method&&old.reference===ref,'Payment ID already used.',409);
    return {id:key};
  }
  const {paid}=await queryOne('SELECT coalesce(sum(amount),0)::int AS paid FROM lms_receipt WHERE member=$1',[x.member]);
  check(paid+amount<=row.fee,'Payment exceeds the remaining fee.',409);
  await query('INSERT INTO lms_receipt(id,member,amount,method,reference,actor) VALUES($1,$2,$3,$4,$5,$6)',
    [key,x.member,amount,method,ref,actor]);
  return {id:key};
}

const myCourses=` FROM lms_member m JOIN lms_batch b ON b.id=m.batch JOIN lms_program p ON p.id=b.program
  WHERE lower(m.email)=lower($1) AND NOT m.suspended AND p.deleted_at IS NULL`;
export async function checkEnrolment(email){
  await assertWorkspaceProductAccess('LMS');
  check(await queryOne('SELECT 1'+myCourses+' LIMIT 1',[email]),'No active enrolment for this email. Contact your instructor.',403);
}
export async function studentPortal({req,res,url,parsedUrl,user,googleSub,done,readJsonBody,deps},stream){
  res.setHeader('Cache-Control','private, no-store');
  await assertWorkspaceProductAccess('LMS');
  const params=parsedUrl.searchParams,path=url.slice('/api/student/lms'.length);
  if(path==='/brochure'&&req.method==='GET'){
    check(user.email,'Sign in with your enrolled Google account.',401);
    return downloadBrochure(res,params.get('id'),user.email);
  }
  if(path==='/media'&&['GET','HEAD'].includes(req.method)){
    return stream(req,res,params.get('id'),deps.lmsBucket,user.email);
  }
  if(path==='/cover'&&req.method==='GET'){
    const m=found(await queryOne('SELECT p.id'+myCourses+' AND m.id=$2',[user.email,id(params.get('id'))]));
    return cover(res,m.id);
  }
  if(path==='/study'&&req.method==='POST'){
    const x=await readJsonBody(req);
    const m=found(await queryOne('SELECT m.id,m.batch'+myCourses+' AND m.id=$2',[user.email,id(x.member)]));
    const {studyAction}=await import('./lmsStudy.js');
    return done(await studyAction(req,m,x,deps.callLlm));
  }
  if(!path&&req.method==='GET'){
    const courses=await queryAll(`SELECT m.id,m.name AS learner,m.batch,m.fee,m.issued,m.certificate,
      m.enrolled::text,m.study_goal,b.name AS intake,b.start_date::text AS start,b.tutor,p.name,p.art,p.cover_version AS cover,p.description,p.info,
      (SELECT json_build_object('filename',f.filename,'bytes',octet_length(f.pdf))
        FROM lms_brochure f WHERE f.program=p.id AND f.published) AS brochure,
      coalesce((SELECT sum(amount) FROM lms_receipt WHERE member=m.id),0)::int AS paid,
      (SELECT count(*)::int FROM lms_item WHERE batch=b.id AND published AND kind<>'post') AS required,
      (SELECT count(*)::int FROM lms_credit c JOIN lms_item i ON i.id=c.item
        WHERE c.member=m.id AND i.published AND i.kind<>'post') AS done,
      (SELECT count(DISTINCT i.week_id)::int FROM lms_item i JOIN lms_credit c ON c.item=i.id
        WHERE c.member=m.id AND i.published AND i.kind='video' AND i.batch=m.batch) AS notes,
      (SELECT count(*)::int FROM lms_module WHERE batch=b.id) AS modules
      ${myCourses} ORDER BY m.created DESC`,[user.email]);
    const activity=await queryAll(`SELECT m.id AS member,i.id,i.name,i.kind,i.due::text,i.created,
      CASE WHEN i.kind='post' THEN i.body END AS body,
      EXISTS(SELECT 1 FROM lms_credit c WHERE c.member=m.id AND c.item=i.id) AS completed,
      EXISTS(SELECT 1 FROM lms_submission s WHERE s.member=m.id AND s.item=i.id) AS submitted
      FROM lms_member m JOIN lms_batch b ON b.id=m.batch JOIN lms_program p ON p.id=b.program
      JOIN lms_item i ON i.batch=m.batch
      WHERE lower(m.email)=lower($1) AND NOT m.suspended AND p.deleted_at IS NULL AND i.published
      AND i.kind IN ('assignment','post') ORDER BY i.created DESC LIMIT 200`,[user.email]);
    const {name,logo}=await workspace();
    const institute=/^job\s*ready(?:\s+lms)?$/i.test(name)?'Student portal':name;
    const jobTier=courses.length?(await jobStudentAccess(user.email,googleSub))?.tier||null:null;
    return done({institute,logo,courses,activity,jobReady:!!jobTier,jobTier,user:{name:courses[0]?.learner||'Learner',email:user.email}});
  }
  if(path==='/course'&&req.method==='GET'){
    const m=found(await queryOne('SELECT m.id,m.batch'+myCourses+' AND m.id=$2',[user.email,id(params.get('id'))]));
    const {weeks,outline}=await curriculum(m.batch,m.id);
    const posts=await queryAll("SELECT id,name,body,created FROM lms_item WHERE batch=$1 AND kind='post' AND published ORDER BY created DESC LIMIT 10",[m.batch]);
    return done({weeks,posts,outline});
  }
  if(path==='/submit'&&req.method==='POST'){
    const {member,item,answer}=await readJsonBody(req);
    await inTransaction(async()=>{
      found(await queryOne(`SELECT m.id ${myCourses} AND m.id=$2 AND EXISTS (
        SELECT 1 FROM lms_item WHERE id=$3 AND batch=m.batch AND published AND kind='assignment') FOR UPDATE OF m`,
        [user.email,id(member),id(item)]));
      check(!await queryOne('SELECT 1 FROM lms_credit WHERE member=$1 AND item=$2',[member,item]),'Already approved.',409);
      await query(`INSERT INTO lms_submission(member,item,answer) VALUES($1,$2,$3)
        ON CONFLICT(member,item) DO UPDATE SET answer=excluded.answer,submitted=now()`,[member,item,str(answer,4000)]);
      await query('UPDATE lms_member SET last_seen=now() WHERE id=$1',[member]);
    });
    return done({submitted:true});
  }
  check(path==='/complete'&&req.method==='POST','Unknown lesson action.',405);
  const {member,item}=await readJsonBody(req);
  await inTransaction(async()=>{
    const row=found(await queryOne(`SELECT m.id ${myCourses} AND m.id=$2 AND EXISTS (
      SELECT 1 FROM lms_item WHERE id=$3 AND batch=m.batch AND published AND kind NOT IN ('assignment','post')) FOR UPDATE OF m`,
      [user.email,id(member),id(item)]));
    await query('INSERT INTO lms_credit(member,item,actor) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[row.id,item,user.id]);
    await query('UPDATE lms_member SET last_seen=now() WHERE id=$1',[row.id]);
  });
  return done({completed:true});
}
