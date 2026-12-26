import {inTransaction,queryOne,query} from '../db.js';
import {check} from './platform.js';
import {found,id,weekId} from './lmsLearning.js';

import {matches} from './lmsMaterials.js';

const PART=1024*1024;
const MAX_CLIP=32*PART;
const limit=()=>Math.max(0,Math.min(1024,Number(process.env.LMS_STARTER_MB??64)||0))*PART;

export async function mediaPlan(){
  if(process.env.LMS_BUCKET)return {name:'Private bucket',max:1024*PART};
  if(process.env.LMS_MEDIA_DIR)return {name:'Private disk',max:1024*PART};
  const {used}=await queryOne(`SELECT
    coalesce((SELECT sum(bytes) FROM lms_item WHERE inline_clip),0)+
    coalesce((SELECT sum(bytes) FROM lms_upload WHERE inline_clip AND expires>now()),0) AS used`);
  const available=Math.max(0,limit()-Number(used));
  return {name:'Starter storage',available,max:Math.min(available,MAX_CLIP)};
}

export async function reserveClip(args,kind,filename){
  return inTransaction(async()=>{
    // Serialize reservations within this campus, never across campuses.
    await query('LOCK TABLE lms_upload IN SHARE ROW EXCLUSIVE MODE');
    await query('DELETE FROM lms_upload WHERE expires<=now()');
    const plan=await mediaPlan();
    check(args[6]<=plan.max,'Starter storage limit reached. Connect private storage for more capacity.',413);
    await query(`INSERT INTO lms_upload(id,batch,actor,name,published,mime,bytes,week_id,body,seconds,inline_clip,kind,filename)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,$11,$12)`,[...args,kind,filename]);
    return {id:args[0],partSize:PART};
  });
}
async function reservation(key,user){
  return found(await queryOne(`SELECT * FROM lms_upload WHERE id=$1 AND actor=$2
    AND inline_clip AND expires>now() FOR UPDATE`,[id(key),user.id]));
}
export async function writePart(req,params,user){
  const index=Number(params.get('part')),key=params.get('id');
  check(Number.isInteger(index)&&index>=0&&index<MAX_CLIP/PART,'Invalid part.');
  const buffers=[];
  let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    check(size<=PART,'Video part too large.',413);
    buffers.push(chunk);
  }
  const data=Buffer.concat(buffers);
  return inTransaction(async()=>{
    const row=await reservation(key,user);
    check(size>0&&size===Math.min(PART,Number(row.bytes)-index*PART),'Incomplete video part.');
    if(index===0)check(matches(row.mime,data),'Invalid material file header.');
    await query(`INSERT INTO lms_clip_part(upload_id,part,payload) VALUES($1,$2,$3)
      ON CONFLICT(upload_id,part) DO UPDATE SET payload=excluded.payload`,[key,index,data]);
    return {part:index};
  });
}
export async function publishClip(key,user){
  return inTransaction(async()=>{
    const row=await reservation(key,user);
    const {n}=await queryOne('SELECT count(*)::int AS n FROM lms_clip_part WHERE upload_id=$1',[key]);
    check(n===Math.ceil(Number(row.bytes)/PART),'Some video parts are missing.',409);
    const week=await weekId(row.batch,row.week_id);
    await query(`INSERT INTO lms_item(id,batch,name,kind,published,mime,bytes,week_id,body,seconds,inline_clip,filename)
      VALUES($1,$2,$3,$10,$4,$5,$6,$7,$8,$9,true,$11)`,
      [key,row.batch,row.name,row.published,row.mime,row.bytes,week,row.body,row.seconds,row.kind,row.filename]);
    await query('UPDATE lms_clip_part SET upload_id=NULL,item_id=$1 WHERE upload_id=$1',[key]);
    await query('DELETE FROM lms_upload WHERE id=$1',[key]);
    return {id:key};
  });
}
export async function* readParts(key,start,end){
  for(let i=Math.floor(start/PART);i<=Math.floor(end/PART);i++){
    const row=found(await queryOne('SELECT payload FROM lms_clip_part WHERE item_id=$1 AND part=$2',[key,i]));
    yield row.payload.subarray(Math.max(0,start-i*PART),end-i*PART+1);
  }
}
