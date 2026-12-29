import {query,queryAll,queryOne} from '../db.js';
import {check} from './platform.js';
import {activeBatches,id,found} from './lmsLearning.js';

// Called within save's transaction. Lock both batches in a stable order for reciprocal imports.
export async function transfer(x){
  const batch=id(x.batch),source=id(x.sourceBatch);
  check(source!==batch,'Select a different batch.');
  const locks=await queryAll(`SELECT id FROM lms_batch WHERE id IN ($1,$2)
    AND id IN (${activeBatches}) ORDER BY id FOR UPDATE`,[batch,source]);
  check(locks.length===2,'One of the batches is unavailable.',404);
  const mod=id(x.module);
  found(await queryOne('SELECT id FROM lms_module WHERE id=$1 AND batch=$2',[mod,batch]));
  check(Array.isArray(x.items)&&x.items.length>0&&x.items.length<=1000,'Choose 1 to 1,000 sessions.');
  const items=[...new Set(x.items.map(id))];
  const selected=await queryAll(`SELECT w.id,w.position,w.name,w.description
    FROM lms_week w WHERE w.batch=$1 AND w.module_id=$2 AND EXISTS (
      SELECT 1 FROM lms_item i WHERE i.week_id=w.id AND i.batch=w.batch AND i.kind<>'post' AND i.id=ANY($3::uuid[]))
    ORDER BY w.position FOR SHARE`,[source,id(x.sourceModule),items]);
  const rows=await queryAll(`SELECT id FROM lms_item WHERE batch=$1 AND week_id=ANY($2::uuid[])
    AND kind<>'post' AND id=ANY($3::uuid[]) ORDER BY id FOR SHARE`,[source,selected.map(w=>w.id),items]);
  check(rows.length===items.length,'The source changed. Reopen the module and select sessions again.',409);
  let copied=0,published=0,created=0;
  for(const w of selected){
    // Prefer a previously linked week, then a unique, unlinked matching title.
    const candidates=await queryAll(`SELECT id,imported_week FROM lms_week WHERE module_id=$1
      AND (imported_week=$2 OR (imported_week IS NULL AND lower(trim(name))=lower(trim($3))))
      ORDER BY imported_week NULLS LAST`,[mod,w.id,w.name]);
    let target=candidates[0];
    if(target&&!target.imported_week){
      check(candidates.length===1,'Multiple sections named '+w.name+'. Rename the duplicate before copying.',409);
      await query('UPDATE lms_week SET imported_week=$1 WHERE id=$2',[w.id,target.id]);
    }
    if(!target){
      target=await queryOne(`INSERT INTO lms_week(batch,module_id,name,description,position,imported_week)
        SELECT $1,$2,$3,$4,coalesce(max(position),0)+1,$5 FROM lms_week WHERE batch=$1 RETURNING id`,
        [batch,mod,w.name,w.description,w.id]);
      created++;
    }
    const result=await queryAll(`WITH inserted AS (
      INSERT INTO lms_item(id,batch,week_id,name,kind,body,due,published,seconds,bytes,url,filename,source_id,imported_item,created)
      SELECT gen_random_uuid(),$1,$2,s.name,s.kind,s.body,s.due,s.published AND $3::boolean,
        s.seconds,s.bytes,s.url,s.filename,coalesce(s.source_id,s.id),s.id,
        statement_timestamp()+row_number() OVER(ORDER BY s.created,s.id)*interval '1 microsecond'
      FROM lms_item s WHERE s.week_id=$4 AND s.id=ANY($5::uuid[])
      ON CONFLICT (week_id,imported_item) WHERE imported_item IS NOT NULL DO NOTHING
      RETURNING id,imported_item,published
    ), captions AS (
      INSERT INTO lms_transcript(item,transcript,summary)
      SELECT n.id,t.transcript,t.summary FROM inserted n JOIN lms_transcript t ON t.item=n.imported_item
    ) SELECT published FROM inserted`,[batch,target.id,x.matchPublished===true,w.id,items]);
    copied+=result.length;
    published+=result.filter(i=>i.published).length;
  }
  return {id:mod,copied,published,created,skipped:items.length-copied};
}
