import {queryOne} from '../db.js';
import {check} from './platform.js';
import {found,id,str} from './lmsLearning.js';

const limits={duration:60,language:60,format:60,outcomes:1600,prerequisites:600};

export function programInfo(input){
  if(input===undefined)return null;
  check(input&&typeof input==='object'&&!Array.isArray(input),'Check the program details.');
  const result={};
  for(const [field,max] of Object.entries(limits)){
    if(input[field])result[field]=str(input[field],max);
  }
  return JSON.stringify(result);
}

export const brochureMeta=`(SELECT json_build_object('filename',f.filename,'revision',f.revision,
  'bytes',octet_length(f.pdf),'published',f.published,'updated',f.updated)
  FROM lms_brochure f WHERE f.program=p.id)`;

// The caller holds the transaction. Check the revision to avoid overwriting a newer file.
export async function changeBrochure(program,x){
  found(await queryOne('SELECT id FROM lms_program WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[id(program)]));
  const old=await queryOne('SELECT revision FROM lms_brochure WHERE program=$1',[program]);
  check((x.revision||null)===(old?.revision||null),'Brochure changed. Refresh and try again.',409);
  if(x.action==='remove'){
    return found(await queryOne('DELETE FROM lms_brochure WHERE program=$1 RETURNING program AS id',[program]));
  }
  check(typeof x.published==='boolean','Choose a publication status.');
  if(x.action==='publish'){
    return found(await queryOne(`UPDATE lms_brochure SET published=$2,revision=gen_random_uuid(),updated=now()
      WHERE program=$1 RETURNING program AS id,revision`,[program,x.published]));
  }
  check(x.action==='upload'&&typeof x.data==='string'&&x.data.length<=2796204,'Choose a PDF of up to 2 MB.');
  const name=str(x.filename,180);
  check(/\.pdf$/i.test(name)&&!/[\x00-\x1f\x7f/\\]/.test(name),'Invalid PDF filename.');
  const pdf=Buffer.from(x.data,'base64');
  check(pdf.length<=2097152&&pdf.length>=12&&pdf.toString('base64')===x.data&&
    /^%PDF-\d\.\d/.test(pdf.subarray(0,8).toString('latin1'))&&pdf.subarray(-2048).includes('%%EOF'),
    'Choose a complete PDF of up to 2 MB.');
  return queryOne(`INSERT INTO lms_brochure(program,filename,pdf,published) VALUES($1,$2,$3,$4)
    ON CONFLICT(program) DO UPDATE SET filename=$2,pdf=$3,published=$4,updated=now(),revision=gen_random_uuid()
    RETURNING program AS id,revision`,[program,name,pdf,x.published]);
}

// Admin requests identify the program. Learner requests identify a verified enrolment.
export async function downloadBrochure(res,key,email){
  const row=found(await queryOne(`SELECT f.pdf FROM lms_brochure f JOIN lms_program p ON p.id=f.program
    WHERE p.deleted_at IS NULL AND `+(email===undefined?'p.id=$1':`f.published AND EXISTS(
      SELECT 1 FROM lms_member m JOIN lms_batch b ON b.id=m.batch WHERE m.id=$1 AND b.program=p.id
        AND NOT m.suspended AND lower(m.email)=lower($2))`),email===undefined?[id(key)]:[id(key),str(email,190)]));
  res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="brochure.pdf"',
    'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store','Content-Length':row.pdf.length});
  res.end(Buffer.from(row.pdf));
  return true;
}
