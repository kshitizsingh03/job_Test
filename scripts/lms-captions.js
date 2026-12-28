// Optional, one-campus worker. Process private videos locally, away from HTTP requests.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createWriteStream} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath} from 'node:url';
import {loadServerEnv} from '../server/env.js';
import {queryOne,inCampus,closePool} from '../server/db.js';
import {readParts} from '../server/services/lmsClips.js';
import {location} from '../server/services/lmsDelete.js';
import {openBucket} from '../server/services/lmsBucket.js';
import {activeBatches} from '../server/services/lmsLearning.js';
import {setTranscript} from '../server/services/lmsNotebook.js';
import {assertWorkspaceProductAccess} from '../server/services/adminService.js';

async function recognise(path){
  const script=fileURLToPath(new URL('./lms-speech.py',import.meta.url));
  const {stdout}=await promisify(execFile)(process.env.LMS_PYTHON||'python3',[script,path],{
    timeout:55*60*1000,maxBuffer:1024*1024,env:{
      PATH:process.env.PATH,HOME:process.env.HOME,PYTHONUTF8:'1',LMS_WHISPER_MODEL:process.env.LMS_WHISPER_MODEL
    }
  });
  return stdout.trim();
}

export async function captionNext(transcribe=recognise){
  await assertWorkspaceProductAccess('LMS');
  const job=await queryOne(`WITH candidate AS (
    SELECT i.id FROM lms_item i WHERE i.kind='video' AND i.published
      AND i.batch IN (${activeBatches}) AND (i.caption_retry_at IS NULL OR i.caption_retry_at<now())
      AND NOT EXISTS(SELECT 1 FROM lms_transcript t WHERE t.item=i.id)
      AND EXISTS(SELECT 1 FROM lms_credit c JOIN lms_member m ON m.id=c.member
        WHERE c.item=i.id AND m.batch=i.batch AND NOT m.suspended)
    ORDER BY i.caption_retry_at NULLS FIRST,i.created LIMIT 1 FOR UPDATE SKIP LOCKED
  ) UPDATE lms_item i SET caption_retry_at=now()+interval '1 hour'
    FROM candidate c WHERE i.id=c.id RETURNING i.id,coalesce(i.source_id,i.id) AS source`);
  if(!job)return false;
  const source=await queryOne('SELECT id,disk_key,object_key,inline_clip,bytes FROM lms_item WHERE id=$1',[job.source]);
  if(!source)return true;
  const dir=await mkdtemp(join(tmpdir(),'lms-speech-'));
  try{
    let path=join(dir,'video');
    if(source.object_key||source.inline_clip){
      let stream;
      if(source.inline_clip)stream=readParts(source.id,0,Number(source.bytes)-1);
      else{
        const url=await (await openBucket()).read(source.object_key);
        const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(180000)});
        if(!res.ok)throw new Error('Storage read failed');
        stream=res.body;
      }
      await pipeline(stream,createWriteStream(path,{flags:'wx',mode:0o600}));
    }else path=location(source.disk_key||source.id);
    const text=await transcribe(path);
    // A manual transcript entered while processing must win.
    await setTranscript(job.id,text);
    return true;
  }finally{await rm(dir,{force:true,recursive:true})}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  loadServerEnv();
  const slug=process.argv[2];
  if(!slug||!process.env.LMS_WHISPER_MODEL)throw new Error('Set LMS_WHISPER_MODEL to a local model directory and pass a campus slug.');
  try{
    await inCampus(slug,async()=>{
      let count=0;
      for(let n=0;n<5;n++){
        try{if(!await captionNext())break;count++}
        catch(err){
          if(err.status===409)continue;
          console.error('Caption job failed. Check audio, model and storage. Pending videos retry after the lease expires.');
          process.exitCode=1;break;
        }
      }
      console.log(slug,count,'transcripts created');
    });
  }finally{await closePool()}
}
