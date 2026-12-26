// Run periodically to retry failed storage deletes and expire pending uploads.
import {loadServerEnv} from '../server/env.js';
import {queryAll,queryOne,inCampus,closePool} from '../server/db.js';
import {cleanMedia} from '../server/services/lmsDelete.js';
loadServerEnv();
try{
  const campuses=await queryAll("SELECT 'main' AS slug UNION SELECT slug FROM jr_control.clients");
  for(const {slug} of campuses){
    await inCampus(slug,async()=>{
      while(await queryOne('SELECT 1 FROM lms_media_cleanup WHERE ready_at<=now() LIMIT 1')){
        await cleanMedia(undefined,100);
      }
      const {pending}=await queryOne('SELECT count(*) AS pending FROM lms_media_cleanup');
      console.log(slug,pending,'file deletions pending');
    });
  }
}finally{await closePool()}
