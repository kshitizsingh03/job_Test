import path from 'node:path';
import {unlink} from 'node:fs/promises';
import {campus,query,queryAll,queryOne} from '../db.js';
import {check} from './platform.js';
import {id,found} from './lmsLearning.js';
import {openBucket} from './lmsBucket.js';

export function location(key){
  const dir=process.env.LMS_MEDIA_DIR;
  check(dir&&path.isAbsolute(dir)&&!path.resolve(dir).startsWith(process.cwd()+path.sep)&&path.resolve(dir)!==process.cwd(),
    'Configure LMS_MEDIA_DIR on a private persistent volume outside the app first.',503);
  return path.join(dir,campus(),id(key));
}

const batches='SELECT id FROM lms_batch WHERE program=$1';

// Called inside save's transaction. Lock parents before examining their children.
export async function deleteProgram(program,name){
  found(await queryOne(`SELECT id FROM lms_program
    WHERE id=$1 AND name=$2 AND deleted_at IS NULL FOR UPDATE`,[program,name]));
  await query(batches+' ORDER BY id FOR UPDATE',[program]);
  await query(`SELECT id FROM lms_item WHERE batch IN (${batches}) ORDER BY id FOR UPDATE`,[program]);

  // Reuse and clone point directly to an original. Promote a surviving copy
  // without changing its lesson ID, publication state or student progress.
  const shared=await queryAll(`SELECT DISTINCT ON (src.id) src.id, copy.id AS owner
    FROM lms_item src JOIN lms_item copy ON copy.source_id=src.id
    WHERE src.batch IN (${batches}) AND copy.batch NOT IN (${batches})
    ORDER BY src.id, copy.id`,[program]);
  for(const {id:original,owner} of shared){
    found(await queryOne(`UPDATE lms_item dest SET source_id=NULL, mime=src.mime,
      object_key=src.object_key, inline_clip=src.inline_clip, disk_key=coalesce(src.disk_key,src.id)
      FROM lms_item src WHERE src.id=$1 AND dest.id=$2 RETURNING dest.id`,[original,owner]));
    await query('UPDATE lms_clip_part SET item_id=$2 WHERE item_id=$1',[original,owner]);
    await query('UPDATE lms_item SET source_id=$2 WHERE source_id=$1',[original,owner]);
  }

  await query(`INSERT INTO lms_media_cleanup(id,object_key)
    SELECT coalesce(disk_key,id),object_key FROM lms_item
    WHERE batch IN (${batches}) AND source_id IS NULL AND mime IS NOT NULL AND NOT inline_clip
      AND NOT (id=ANY($2::uuid[]))`,[program,shared.map(row=>row.id)]);
  // Signed PUT URLs may still be usable. Sweep after the reservation expires.
  await query(`INSERT INTO lms_media_cleanup(id,object_key,ready_at)
    SELECT id,$2::text || '/' || id::text,expires FROM lms_upload
    WHERE batch IN (${batches}) AND NOT inline_clip`,[program,campus()]);
  // Remove credentials and stale sessions only when the last enrolment is deleted.
  for(const table of ['lms_credential','lms_session']){
    await query(`DELETE FROM ${table} l WHERE ${table==="lms_session"?"google_sub IS NULL AND ":""}lower(l.email) IN
      (SELECT lower(email) FROM lms_member WHERE batch IN (${batches}))
      AND NOT EXISTS (SELECT 1 FROM lms_member m WHERE lower(m.email)=lower(l.email)
      AND m.batch NOT IN (${batches}))`,[program]);
  }
  for(const table of ['lms_upload','lms_item','lms_member','lms_week','lms_module']){
    await query(`DELETE FROM ${table} WHERE batch IN (${batches})`,[program]);
  }
  await query('DELETE FROM lms_batch WHERE program=$1',[program]);
  await query('DELETE FROM lms_program WHERE id=$1',[program]);
  return {id:program};
}

// Only after commit. Both storage operations tolerate repeat delivery.
export async function cleanMedia(getBucket=openBucket,limit=20){
  const jobs=await queryAll(`SELECT id,object_key FROM lms_media_cleanup
    WHERE ready_at<=now() ORDER BY ready_at,id LIMIT $1`,[limit]);
  for(let i=0;i<jobs.length;i+=4){
    await Promise.all(jobs.slice(i,i+4).map(async job=>{
      try{
        if(job.object_key){
          check(job.object_key===campus()+'/'+job.id,'Invalid media key.');
          await (await getBucket()).remove(job.object_key);
        }else{
          await unlink(location(job.id)).catch(error=>{if(error.code!=='ENOENT')throw error});
        }
        await query('DELETE FROM lms_media_cleanup WHERE id=$1',[job.id]);
      }catch{
        await query("UPDATE lms_media_cleanup SET ready_at=now()+interval '5 minutes' WHERE id=$1",[job.id]);
      }
    }));
  }
  return Boolean(await queryOne('SELECT 1 FROM lms_media_cleanup LIMIT 1'));
}
