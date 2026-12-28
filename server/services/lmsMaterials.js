import {query,queryOne,newId} from '../db.js';
import {check} from './platform.js';
import {id,str,activeBatch,activeBatches,weekId,addWeek,found} from './lmsLearning.js';

const formats=new Map([
  ['video/mp4',['video',b=>b.toString('ascii',4,8)==='ftyp']],
  ['video/webm',['video',b=>b.readUInt32BE(0)===0x1a45dfa3]],
  ['application/pdf',['pdf',b=>b.toString('ascii',0,5)==='%PDF-']],
  ['image/jpeg',['image',b=>b.readUIntBE(0,3)===0xffd8ff]],
  ['image/png',['image',b=>b.subarray(0,8).toString('hex')==='89504e470d0a1a0a']],
  ['audio/mpeg',['audio',b=>b.toString('ascii',0,3)==='ID3'||(b.readUInt16BE(0)&0xffe0)===0xffe0]]
]);
export const format=mime=>formats.get(mime)?.[0];
export const matches=(mime,b)=>b.length>=12&&formats.get(mime)?.[1](b);
export const optional=(value,max)=>value?.trim()?str(value,max):'';

function resourceURL(x){
  if(x.op==='text')return null;
  let url;
  try{url=new URL(str(x.url,1500))}catch{}
  check(url?.protocol==='https:'&&!url.username&&!url.password,'Use a valid HTTPS link.');
  if(x.op==='youtube')check(/^(www\.|m\.)?youtube\.com$|^youtu\.be$/.test(url.hostname),'Use a YouTube link.');
  return url.href;
}

// Copies contain independent publication state and progress. Private media stays in one place.
async function reuse(source,batch,section,name){
  const row=found(await queryOne(`SELECT * FROM lms_item WHERE id=$1 AND kind<>'post'
    AND batch IN (${activeBatches})`,[id(source)]));
  const copy=await queryOne(`INSERT INTO lms_item(id,batch,week_id,name,kind,body,due,published,seconds,bytes,url,filename,source_id,created)
    VALUES($1,$2,$3,$4,$5,$6,$7,false,$8,$9,$10,$11,$12,clock_timestamp()) RETURNING id`,
    [newId(),batch,section,name?str(name):row.name,row.kind,row.body,row.due,row.seconds,row.bytes,row.url,row.filename,row.source_id||source]);
  if(row.kind==='video')await query(`INSERT INTO lms_transcript(item,transcript,summary)
    SELECT $1,transcript,summary FROM lms_transcript WHERE item=$2`,[copy.id,source]);
  return copy;
}
export async function editModule(x){
  const batch=id(x.batch);
  await activeBatch(batch);
  await query('SELECT id FROM lms_batch WHERE id=$1 FOR UPDATE',[batch]);
  if(x.op==='outline'){
    await query('UPDATE lms_batch SET outline=$2 WHERE id=$1',[batch,optional(x.body,10000)]);
    return {id:batch};
  }
  if(x.op==='module'){
    if(x.id)return found(await queryOne('UPDATE lms_module SET name=$1 WHERE batch=$2 AND id=$3 RETURNING id',[str(x.name,80),batch,id(x.id)]));
    return queryOne('INSERT INTO lms_module(id,batch,name) VALUES($1,$2,$3) RETURNING id',[newId(),batch,str(x.name,80)]);
  }
  const section=await weekId(batch,id(x.week));
  if(x.op==='reuse')return reuse(x.source,batch,section,x.name);
  if(['link','youtube','text'].includes(x.op)){
    const body=x.op==='text'?str(x.body,10000):optional(x.body,600);
    return queryOne(`INSERT INTO lms_item(id,batch,week_id,name,kind,body,url,published)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,[newId(),batch,section,str(x.name),x.op,body,resourceURL(x),x.published===true]);
  }
  const w=await queryOne('SELECT * FROM lms_week WHERE id=$1',[section]);
  if(x.op==='clone'){
    const clone=await addWeek(batch,x.name,w.module_id,w.description);
    const rows=await query('SELECT id FROM lms_item WHERE week_id=$1 ORDER BY created,id',[section]);
    for(const item of rows.rows)await reuse(item.id,batch,clone.id);
    return clone;
  }
  const neighbour=found(await queryOne('SELECT id,position FROM lms_week WHERE batch=$1 AND module_id=$2 AND id=$3',
    [batch,w.module_id,id(x.with)]));
  await query('UPDATE lms_week SET position=(SELECT max(position)+1 FROM lms_week WHERE batch=$1) WHERE id=$2',[batch,w.id]);
  await query('UPDATE lms_week SET position=$1 WHERE id=$2',[w.position,neighbour.id]);
  await query('UPDATE lms_week SET position=$1 WHERE id=$2',[neighbour.position,w.id]);
  return {id:w.id};
}
