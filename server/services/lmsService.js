import {transfer} from './lmsTransfer.js';
import {brochureMeta,programInfo,changeBrochure,downloadBrochure} from './lmsPrograms.js';
import {getTranscript,setTranscript} from './lmsNotebook.js';
import {query,queryAll,queryOne,newId,inTransaction,campus} from '../db.js';
import {ApiError,callLlm} from '../lib/llm.js';
import {check} from './platform.js';
import {assertWorkspaceProductAccess} from './adminService.js';
import {mediaPlan,reserveClip,writePart,publishClip,readParts} from './lmsClips.js';
import {client as workspace} from './platform.js';
import {editModule,optional,matches,format} from './lmsMaterials.js';
import {openBucket} from './lmsBucket.js';
import {createReadStream,createWriteStream} from 'node:fs';
import {open,mkdir,stat,unlink} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';
import {Transform} from 'node:stream';
import path from 'node:path';
import {location,deleteProgram,cleanMedia} from './lmsDelete.js';

import {getAdminProfile,sendLmsInvite} from './campusMail.js';
import {id,str,found,activeBatches,activeBatch,addWeek,weekId,videoFields,curriculum,cover,image,
  recordPayment,money,studentPortal} from './lmsLearning.js';
export {checkEnrolment} from './lmsLearning.js';
export const handleLearning=ctx=>studentPortal(ctx,stream);

const date=x=>{
  check(typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x,'Choose a valid date.');
  return x;
};
const today="(now() AT TIME ZONE 'Asia/Kolkata')::date";
const iso=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
const counts=`WITH content AS (
  SELECT batch, count(*)::int AS required, count(*) FILTER (WHERE kind='video')::int AS videos
  FROM lms_item WHERE published AND kind<>'post' GROUP BY batch
), credits AS (
  SELECT c.member,count(*)::int AS done FROM lms_credit c
  JOIN lms_item i ON i.id=c.item WHERE i.published GROUP BY c.member
), progress AS (
  SELECT m.*,b.program,coalesce(t.required,0) AS required,coalesce(c.done,0) AS done,
   CASE WHEN coalesce(c.done,0)=t.required AND t.required>0 THEN 'complete'
   WHEN coalesce((m.last_seen AT TIME ZONE 'Asia/Kolkata')::date,m.enrolled)<=${today}-7
   AND b.start_date<=${today}-7 THEN 'idle' ELSE 'active' END AS status
  FROM lms_member m JOIN lms_batch b ON m.batch=b.id
  LEFT JOIN content t ON t.batch=m.batch LEFT JOIN credits c ON c.member=m.id WHERE m.batch IN (${activeBatches})
)`;
export async function overview(user,billing){
  const programs=await queryAll(`SELECT p.id,p.name,p.description,p.info,p.art,p.cover_version AS cover,
    ${brochureMeta} AS brochure FROM lms_program p WHERE p.deleted_at IS NULL ORDER BY p.created DESC`);
  const mail=await getAdminProfile(user);
  const fees=await queryOne(`SELECT coalesce(sum(m.fee),0) AS expected,coalesce(sum(r.paid),0) AS collected
    FROM lms_member m LEFT JOIN (SELECT member,sum(amount) AS paid FROM lms_receipt GROUP BY member) r ON m.id=r.member
    WHERE m.batch IN (${activeBatches})`);
  const batches=await queryAll(counts+`, totals AS (
    SELECT batch,count(*)::int AS learners, count(*) FILTER(WHERE status='idle')::int AS idle,
      count(*) FILTER(WHERE status='complete')::int AS complete,
      count(*) FILTER(WHERE status='complete' AND issued IS NULL)::int AS ready,
      count(issued)::int AS issued,
      round(avg(100.0*done/nullif(required,0)))::int AS percent
    FROM progress GROUP BY batch)
    SELECT b.id,b.program,b.name,(SELECT count(*)::int FROM lms_module WHERE batch=b.id) AS modules,b.fee,b.tutor,b.start_date::text AS start,
      coalesce(t.videos,0) AS videos,coalesce(t.required,0) AS required,
      coalesce(s.learners,0) AS learners,coalesce(s.idle,0) AS idle,
      coalesce(s.complete,0) AS complete,coalesce(s.ready,0) AS ready,
      coalesce(s.issued,0) AS issued,coalesce(s.percent,0) AS percent
    FROM lms_batch b LEFT JOIN totals s ON b.id=s.batch LEFT JOIN content t ON b.id=t.batch
    WHERE b.id IN (${activeBatches}) ORDER BY b.start_date DESC,b.created DESC`);
  const history=await queryAll(`SELECT to_char(d,'YYYY-MM-DD') AS day, sum(enrolled)::int AS enrolled,sum(done)::int AS done
    FROM (SELECT enrolled AS d,count(*) AS enrolled,0 AS done FROM lms_member WHERE batch IN (${activeBatches}) AND enrolled>=${today}-89 GROUP BY 1
     UNION ALL SELECT (logged AT TIME ZONE 'Asia/Kolkata')::date,0,count(*) FROM lms_credit c JOIN lms_member m ON m.id=c.member
     WHERE m.batch IN (${activeBatches}) AND logged>now()-interval '91 days' GROUP BY 1) a GROUP BY d ORDER BY d`);
  const {drafts}=await queryOne(`SELECT count(*)::int AS drafts FROM lms_item WHERE batch IN (${activeBatches}) AND kind='video' AND NOT published`);
  return {institute:(await workspace()).name,storage:await mediaPlan(),programs,batches,history,drafts,fees:{expected:Number(fees.expected),collected:Number(fees.collected)},creditPaise:billing.creditPaise,mail:{credits:mail.credits,sender:mail.sender},today:iso(),user:{name:user.name||'Admin',email:user.email},
    purchases:billing.activeProducts,productLinks:billing.productLinks};
}

export async function list({kind,batch,program,q,status,offset}){
  const members=kind==='member';
  check(members||['video','assignment','post'].includes(kind),'Unknown list.');
  const args=[],where=[`a.batch IN (${activeBatches})`];
  function param(v){args.push(v);return '$'+args.length}
  if(!members)where.push('a.kind='+param(kind));
  if(batch)where.push('a.batch='+param(id(batch)));
  if(program)where.push('b.program='+param(id(program)));
  if(q){
    const s=param(str(q,100));
    where.push("strpos(lower(a.name"+(members?"||' '||a.email":"")+"),lower("+s+"))>0");
  }
  if(members){
    if(status==='ready')where.push("a.status='complete' AND a.issued IS NULL");
    else if(status==='issued')where.push('a.issued IS NOT NULL');
    else if(status)where.push('a.status='+param(status));
  }else if(status)where.push('a.published='+param(status==='published'));
  const fields=members?`a.id,a.name,a.batch,a.email,a.suspended,
    a.enrolled::text,a.last_seen,a.done,a.required,a.status,a.certificate,a.issued,a.fee,coalesce((SELECT sum(amount) FROM lms_receipt WHERE member=a.id),0)::int AS paid,(SELECT max(sent) FROM lms_mail WHERE member=a.id) AS invited`:
    'a.id,a.name,a.batch,a.kind,a.body,a.due::text,a.published,a.created,a.bytes,a.filename,a.seconds,a.week_id,(SELECT count(*)::int FROM lms_submission s WHERE s.item=a.id) AS submissions';
  const order=members?'a.enrolled DESC,a.created DESC':'a.created DESC';
  const sql=(members?counts:'')+' SELECT '+fields+',count(*) OVER()::int AS total FROM '+
    (members?'progress':'lms_item')+' a JOIN lms_batch b ON b.id=a.batch '+
    (where.length?' WHERE '+where.join(' AND '):'')+' ORDER BY '+order+',a.id LIMIT 20 OFFSET '+param(Math.max(0,Number(offset)|0));
  const rows=await queryAll(sql,args);
  return {rows,total:rows[0]?.total||0};
}
export async function details(member){
  const row=found(await queryOne(`SELECT id,batch,email,name,suspended,enrolled::text,last_seen,certificate,issued,fee,
    (SELECT max(sent) FROM lms_mail WHERE member=$1) AS invited FROM lms_member WHERE id=$1 AND batch IN (${activeBatches})`,[id(member)]));
  const receipts=await queryAll('SELECT id,amount,method,reference,created FROM lms_receipt WHERE member=$1 ORDER BY created DESC',[member]);
  const items=await queryAll(`SELECT i.id,i.kind,i.name,c.logged,s.answer,s.submitted FROM lms_item i
    LEFT JOIN lms_submission s ON s.item=i.id AND s.member=$2
    LEFT JOIN lms_credit c ON c.item=i.id AND c.member=$2
    WHERE i.batch=$1 AND i.published AND i.kind<>'post' ORDER BY i.created`,[row.batch,member]);
  return {receipts,row:{...row,paid:receipts.reduce((sum,r)=>sum+r.amount,0),required:items.length,done:items.filter(i=>i.logged).length},items};
}

// An optional program context comes from the admin picker. The batch remains authoritative.
async function verifyDestination(batch,program){
  if(program)found(await queryOne(
    'SELECT id FROM lms_batch WHERE id=$1 AND program=$2 AND id IN ('+activeBatches+')',
    [id(batch),id(program)]));
}
export async function save(x,actor){
  const key=newId();
  try{
    return await inTransaction(async()=>{
      if(x.program&&x.batch&&['assignment','post','member','text','link','youtube','reuse','week','module','outline','clone','transfer'].includes(x.op)){
        await verifyDestination(x.batch,x.program);
      }
      switch(x.op){
        case 'program':
          check(Number.isInteger(x.art)&&x.art>=0&&x.art<6,'Choose a cover.');
          await query('INSERT INTO lms_program(id,name,art,cover,description,info) VALUES($1,$2,$3,$4,$5,$6)',
            [key,str(x.name,65),x.art,image(x.cover),optional(x.description,2000),programInfo(x.info)||'{}']);
          if(x.brochure)await changeBrochure(key,x.brochure);
          break;
        case 'brochure':return changeBrochure(x.id,x);
        case 'transfer':return transfer(x);
        case 'deleteProgram':return deleteProgram(id(x.id),str(x.name,65));
        case 'module':case 'outline':case 'move':case 'clone':case 'reuse':
        case 'text':case 'youtube':case 'link':return editModule(x);
        case 'week':return addWeek(x.batch,x.name,x.module,optional(x.description,250));
        case 'payment':return recordPayment(x,actor);
        case 'fee':{
          const member=id(x.member),fee=money(x.fee);
          found(await queryOne(`SELECT id FROM lms_member WHERE id=$1 AND batch IN (${activeBatches}) FOR UPDATE`,[member]));
          const {paid}=await queryOne('SELECT coalesce(sum(amount),0)::int AS paid FROM lms_receipt WHERE member=$1',[member]);
          check(fee>=paid,'The fee cannot be lower than payments received.',409);
          await query('UPDATE lms_member SET fee=$2 WHERE id=$1',[member,fee]);
          return {id:member};
        }
        case 'batch':
          await query('INSERT INTO lms_batch(id,program,name,start_date,tutor,fee) VALUES($1,$2,$3,$4,$5,$6)',
            [key,id(x.program),str(x.name,55),date(x.start),x.tutor?str(x.tutor,60):'',money(x.fee??0)]);
          await query('INSERT INTO lms_module(id,batch,name) VALUES($1,$1,$2)',[key,str(x.moduleName||x.name,80)]);break;
        case 'access':{
          check(typeof x.suspended==='boolean','Choose the new access status.');
          const row=found(await queryOne(`UPDATE lms_member SET suspended=$2 WHERE id=$1 AND batch IN (${activeBatches}) RETURNING email`,
            [id(x.member),x.suspended]));
          if(x.suspended)await query(`DELETE FROM lms_session WHERE lower(email)=lower($1)
            AND NOT EXISTS (SELECT 1 FROM lms_member WHERE lower(email)=lower($1) AND NOT suspended AND batch IN (${activeBatches}))`,[row.email]);
          return {suspended:x.suspended};
        }
        case 'member':{
          const email=str(x.email,190).toLowerCase();
          check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Check the email address.');
          check(date(x.enrolled)<=iso(),'Enrolment date cannot be in the future.');
          const b=await activeBatch(x.batch);
          await query('INSERT INTO lms_member(id,batch,name,email,enrolled,fee) VALUES($1,$2,$3,$4,$5,$6)',
            [key,x.batch,str(x.name,70),email,x.enrolled,money(x.fee??b.fee)]);break;
        }
        case 'post':case 'assignment':
          await query('INSERT INTO lms_item(id,batch,kind,name,body,due,week_id,published) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
            [key,id(x.batch),x.op,str(x.name),str(x.body,3000),x.op==='assignment'?date(x.due):null,x.op==='assignment'?await weekId(x.batch,x.week):null,x.published!==false]);break;
        case 'rename':
          if(x.type==='program'){
            found(await queryOne(`UPDATE lms_program SET name=$1,description=coalesce($5,description),
              info=coalesce($6::jsonb,info),cover=CASE WHEN $3 THEN $4 ELSE cover END
              WHERE id=$2 AND deleted_at IS NULL RETURNING id`,
              [str(x.name,65),id(x.id),x.cover!==undefined,image(x.cover),x.description===undefined?null:optional(x.description,2000),programInfo(x.info)]));
            if(x.brochure)await changeBrochure(x.id,x.brochure);
          }
          else if(x.type==='week')found(await queryOne('UPDATE lms_week SET name=$1,description=$3 WHERE id=$2 RETURNING id',[str(x.name,80),id(x.id),optional(x.description,250)]));
          else if(x.type==='batch')found(await queryOne('UPDATE lms_batch SET name=$1,tutor=$2,start_date=$3,fee=coalesce($5,fee) WHERE id=$4 RETURNING id',[str(x.name,55),x.tutor?str(x.tutor,60):'',date(x.start),id(x.id),x.fee==null?null:money(x.fee)]));
          else if(['video','assignment'].includes(x.type)&&x.week){
            const item=found(await queryOne('SELECT batch FROM lms_item WHERE id=$1 AND kind=$2',[id(x.id),x.type]));
            const body=x.type==='video'?(x.body?str(x.body,600):''):str(x.body,3000);
            await query('UPDATE lms_item SET name=$1,week_id=$2,body=$3 WHERE id=$4',
              [str(x.name),await weekId(item.batch,x.week),body,x.id]);
            if(x.type==='video'&&x.transcript!==undefined)await setTranscript(x.id,x.transcript,x.revision);
          }
          else found(await queryOne('UPDATE lms_item SET name=$1 WHERE id=$2 RETURNING id',[str(x.name),id(x.id)]));
          break;
        case 'publish':
          found(await queryOne('UPDATE lms_item SET published=$1 WHERE id=$2 RETURNING id',[x.published===true,id(x.id)]));break;
        case 'credit':{
          const member=id(x.member),item=id(x.item);
          const record=found(await queryOne(`SELECT m.issued FROM lms_member m JOIN lms_item i ON m.batch=i.batch
            WHERE m.id=$1 AND i.id=$2 AND i.published AND i.kind<>'post' FOR UPDATE OF m`,[member,item]));
          if(x.checked===true)await query('INSERT INTO lms_credit(member,item,actor) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[member,item,actor]);
          else {
            check(!record.issued,'Previously certified progress cannot be removed.',409);
            await query('DELETE FROM lms_credit WHERE member=$1 AND item=$2',[member,item]);
          }
          await query('UPDATE lms_member SET last_seen=now() WHERE id=$1',[member]);break;
        }
        case 'issue':{
          const row=found(await queryOne('SELECT issued FROM lms_member WHERE id=$1 FOR UPDATE',[id(x.member)]));
          check(!row.issued,'Certificate already issued.',409);
          const {items}=await details(x.member);
          check(items.length&&items.every(i=>i.logged),'Complete all published lessons and assignments first.',409);
          await query('UPDATE lms_member SET issued=now(),certificate=$1 WHERE id=$2',[key,x.member]);break;
        }
        default:throw new ApiError(400,'Unknown LMS action.');
      }
      return {id:key};
    });
  }catch(e){
    if(e.code==='23505'&&x.op==='payment')throw new ApiError(409,'Payment reference already recorded.');
    if(e.code==='23505')throw new ApiError(409,'That name or enrolment already exists here.');
    if(e.code==='23503')throw new ApiError(409,'Please select a valid program and batch.');
    throw e;
  }
}

export async function upload(req,params){
  const mime=req.headers['content-type']?.split(';')[0];
  const bytes=Number(req.headers['content-length']);
  check(format(mime),'Choose a supported file.');
  check(bytes>0&&bytes<=1073741824,'Video must be between 1 byte and 1 GB.',413);
  const name=str(params.get('name')),batch=id(params.get('batch'));
  await verifyDestination(batch,params.get('program'));
  const fields=await videoFields(Object.fromEntries(params));
  const key=newId(),file=location(key);
  await mkdir(path.dirname(file),{recursive:true,mode:0o700});
  let received=0;
  const meter=new Transform({transform(chunk,enc,next){
    received+=chunk.length;
    next(received>bytes?new ApiError(413,'Upload exceeds declared size.'):null,chunk);
  }});
  try{
    await pipeline(req,meter,createWriteStream(file,{flags:'wx',mode:0o600}));
    check(received===bytes,'Incomplete upload.');
    const f=await open(file,'r'),buf=Buffer.alloc(12);
    try{await f.read(buf,0,12,0)}finally{await f.close()}
    check(matches(mime,buf),'Invalid file header.');
    await query(`INSERT INTO lms_item(id,batch,name,kind,published,mime,bytes,week_id,body,seconds,filename) VALUES($1,$2,$3,$10,$4,$5,$6,$7,$8,$9,$11)`,
      [key,batch,name,params.get('published')==='true',mime,bytes,...fields,format(mime),optional(params.get('filename'),250)]);
    return {id:key};
  }catch(e){await unlink(file).catch(()=>{});throw e}
}
export async function prepareUpload(x,user,getBucket=openBucket){
  const bytes=x.bytes,mime=x.mime,name=str(x.name),batch=id(x.batch);
  const kind=format(mime),filename=optional(x.filename,250);
  await verifyDestination(batch,x.program);
  check(kind&&Number.isSafeInteger(bytes)&&bytes>=12&&bytes<=1073741824,'Invalid video type or size.');
  await activeBatch(batch);
  if(!process.env.LMS_BUCKET&&!process.env.LMS_MEDIA_DIR){
    const fields=await videoFields(x);
    return reserveClip([newId(),batch,user.id,name,x.published===true,mime,bytes,...fields],kind,filename);
  }
  if(!process.env.LMS_BUCKET){location(newId());return {direct:false}}
  const key=newId(),bucket=await getBucket();
  const url=await bucket.put(campus()+'/'+key,mime,bytes);
  await query('DELETE FROM lms_upload WHERE expires<now()');
  const fields=await videoFields(x);
  await query('INSERT INTO lms_upload(id,batch,actor,name,published,mime,bytes,week_id,body,seconds,kind,filename) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',
    [key,batch,user.id,name,x.published===true,mime,bytes,...fields,kind,filename]);
  return {direct:true,id:key,url};
}
export async function finishUpload(x,user,getBucket=openBucket){
  const args=[id(x.id),user.id];
  const row=found(await queryOne('SELECT * FROM lms_upload WHERE id=$1 AND actor=$2 AND expires>now()',args));
  if(row.inline_clip)return publishClip(row.id,user);
  const object=campus()+'/'+row.id;
  const {head,mime,bytes}=await (await getBucket()).inspect(object);
  check(bytes===Number(row.bytes)&&mime===row.mime&&head.length===12&&
    matches(mime,head),'Stored video did not match the upload.');
  return inTransaction(async()=>{
    found(await queryOne('DELETE FROM lms_upload WHERE id=$1 AND actor=$2 AND expires>now() RETURNING id',args));
    await query("INSERT INTO lms_item(id,batch,name,kind,published,mime,bytes,object_key,week_id,body,seconds,filename) VALUES($1,$2,$3,$11,$4,$5,$6,$7,$8,$9,$10,$12)",
      [row.id,row.batch,row.name,row.published,mime,bytes,object,await weekId(row.batch,row.week_id),row.body,row.seconds,row.kind,row.filename]);
    return {id:row.id};
  });
}
export async function stream(req,res,key,getBucket=openBucket,studentEmail=null){
  const video=found(await queryOne(`SELECT src.id,src.disk_key,src.mime,src.object_key,src.inline_clip,src.bytes FROM lms_item i
    JOIN lms_item src ON src.id=coalesce(i.source_id,i.id)
    WHERE i.id=$1 AND i.kind IN ('video','audio','pdf','image')
    AND i.batch IN (${activeBatches}) AND ($2::text IS NULL OR (i.published AND EXISTS
      (SELECT 1 FROM lms_member WHERE batch=i.batch AND NOT suspended AND lower(email)=lower($2))))`,[id(key),studentEmail]));
  key=video.id;
  if(video.object_key){
    const url=await (await getBucket()).read(video.object_key);
    res.writeHead(302,{Location:url,'Referrer-Policy':'no-referrer'});res.end();return true;
  }
  const file=video.inline_clip?null:location(video.disk_key||key);
  const size=video.inline_clip?Number(video.bytes):found(await stat(file).catch(()=>null)).size;
  const range=req.headers.range;
  let start=0,end=size-1;
  if(range){
    const m=range.match(/^bytes=(\d*)-(\d*)$/);
    if(m){
      start=m[1]?Number(m[1]):Math.max(size-Number(m[2]),0);
      if(m[1]&&m[2])end=Math.min(end,Number(m[2]));
    }
    if(!m||(!m[1]&&!m[2])||start>end){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return true}
    res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`);
  }
  res.writeHead(range?206:200,{'Content-Type':video.mime,'Accept-Ranges':'bytes','Content-Length':end-start+1,
    'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'});
  if(req.method==='HEAD')res.end();
  else {
    const source=video.inline_clip?readParts(key,start,end):createReadStream(file,{start,end});
    await pipeline(source,res).catch(()=>res.destroy());
  }
  return true;
}

export async function ask(question,user,run=callLlm){
  const q=str(question,400);
  if(/resume|placement|wallet|billing|job ready|payment/i.test(q)||!/lms|batch|program|enrol|learner|student|progress|upload|video|lesson|course|assign|certif|inactive|track|publish|draft|community|class|completion|completed|bache|bachche|padhai/i.test(q))
    return {answer:'I can help with LMS programs, batches, learner progress, lessons and certificates.'};
  const totals=await queryOne(counts+` SELECT count(*)::int AS enrolments,count(*) FILTER (WHERE status='idle')::int AS inactive,
    count(*) FILTER (WHERE status='complete' AND issued IS NULL)::int AS ready,
    (SELECT count(*) FROM lms_batch WHERE id IN (${activeBatches}))::int AS batches,(SELECT count(*) FROM lms_program WHERE deleted_at IS NULL)::int AS programs,
    (SELECT count(*) FROM lms_item WHERE batch IN (${activeBatches}) AND kind='video' AND published)::int AS videos FROM progress`);
  const result=await run({
    systemPrompt:'You are the LMS-only admin assistant. Answer only LMS questions, in the language of the question. Use only the supplied aggregate totals. Inactive means no recorded progress in seven days. Programs contain batches with weeks, video sessions and assignments. Open Programs, select a batch and use View modules. Add a section then choose Add material. Curriculum holds the text outline. Video library > Upload video requires a program and a batch. Progress opens individual checklists. Certificates are issued manually after all published work. Never give job or billing advice, personal data, credentials or instructions unrelated to learning. Never claim to change data. Keep answers below 90 words.',
    userPrompt:JSON.stringify({question:q,totals}),route:'/api/admin/lms/ask',tier:'cheap',maxTokens:220,jsonMode:false,userId:user.id
  });
  return {answer:str(result.text,4000)};
}
export async function handleLms({req,res,url,parsedUrl,user,done,readJsonBody,deps,checkAuthRateLimit}){
  res.setHeader('Cache-Control','private, no-store');
  const billing=await assertWorkspaceProductAccess('LMS');
  const params=parsedUrl.searchParams,route=url.slice('/api/admin/lms'.length);
  if(route==='/media'&&['GET','HEAD'].includes(req.method))return stream(req,res,params.get('id'),deps.lmsBucket);
  if(req.method==='GET'){
    if(!route)return done(await overview(user,billing));
    if(route==='/program-modules'){
      const modules=await queryAll(`SELECT mo.id,mo.batch,mo.name,b.name AS intake,
        count(DISTINCT w.id)::int AS sections,count(i.id)::int AS materials,
        count(i.id) FILTER(WHERE i.published)::int AS published
        FROM lms_module mo JOIN lms_batch b ON b.id=mo.batch
        LEFT JOIN lms_week w ON w.module_id=mo.id AND w.batch=b.id
        LEFT JOIN lms_item i ON i.week_id=w.id AND i.batch=b.id
        WHERE b.program=$1 AND b.id IN (${activeBatches})
        GROUP BY mo.id,b.id ORDER BY b.start_date DESC,mo.created,mo.id`,[id(params.get('id'))]);
      return done({modules});
    }
    if(route==='/brochure')return downloadBrochure(res,id(params.get('id')));
    if(route==='/transcript')return done(await getTranscript(params.get('id')));
    if(route==='/cover')return cover(res,params.get('id'));
    if(route==='/weeks'){
      const batch=params.get('batch');
      await activeBatch(batch);
      return done({weeks:await queryAll(`SELECT w.id,m.name||' / '||w.name AS name,w.position FROM lms_week w JOIN lms_module m ON w.module_id=m.id WHERE w.batch=$1 ORDER BY w.position`,[batch])});
    }
    if(route==='/curriculum')return done(await curriculum(params.get('batch')));
    if(route==='/list')return done(await list(Object.fromEntries(params)));
    if(route==='/answers'){
      const answers=await queryAll(`SELECT m.id,m.name,s.submitted,c.logged FROM lms_submission s
        JOIN lms_member m ON m.id=s.member LEFT JOIN lms_credit c ON c.item=s.item AND c.member=m.id
        WHERE s.item=$1 AND m.batch IN (${activeBatches}) ORDER BY c.logged NULLS FIRST,s.submitted`,[id(params.get('id'))]);
      return done({answers});
    }
    if(route==='/member')return done(await details(params.get('id')));
  }
  check(req.method==='POST','Unsupported LMS method.',405);
  if(route==='/part')return done(await writePart(req,params,user));
  if(route==='/upload'){
    check(!process.env.LMS_BUCKET,'Use a signed upload.',409);
    return done(await upload(req,params));
  }
  const data=await readJsonBody(req);
  if(route==='/transcript')return done(await setTranscript(data.id,data.text,data.revision));
  if(route==='/cancel'){
    await query('DELETE FROM lms_upload WHERE id=$1 AND actor=$2 AND inline_clip',[id(data.id),user.id]);
    return done({});
  }
  if(route==='/invite'){
    checkAuthRateLimit(req,'lms-invite:'+campus()+':'+user.id);
    return done(await sendLmsInvite(user,id(data.member),id(data.requestId),deps.lmsMail));
  }
  if(route==='/prepare')return done(await prepareUpload(data,user,deps.lmsBucket));
  if(route==='/finish')return done(await finishUpload(data,user,deps.lmsBucket));
  if(route==='/ask'){
    checkAuthRateLimit(req,'lms-ai:'+campus()+':'+user.id);
    return done(await ask(data.question,user,deps.callLlm));
  }
  check(route==='/save'&&data&&typeof data==='object','Unknown LMS operation.');
  const result=await save(data,user.id);
  if(data.op==='deleteProgram'){
    // A storage outage must not turn a committed deletion into a failed request.
    result.cleanupPending=await cleanMedia(deps.lmsBucket).catch(()=>true);
  }
  return done(result);
}
