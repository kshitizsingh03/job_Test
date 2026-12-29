// Upgrade already provisioned campus schemas. Run after npm run db:migrate.
import {loadServerEnv} from '../server/env.js';
import {queryAll,queryOne,inCampus,inTransaction,closePool} from '../server/db.js';
import {readFileSync} from 'node:fs';
loadServerEnv();
const steps = ['014_lms.sql', '015_lms_learning.sql', '016_lms_classroom.sql','017_lms_modules.sql','018_lms_delete.sql','019_lms_portal.sql','020_lms_notebook.sql','021_lms_programs.sql','022_lms_interviews.sql','023_lms_transfer_login.sql'].map(name => ({
  name, sql:readFileSync(new URL('../supabase/migrations/'+name, import.meta.url),'utf8')
}));
try {
  for(const {slug} of await queryAll("SELECT slug FROM jr_control.clients WHERE slug <> 'main'")){
    await inCampus(slug,()=>inTransaction(async db=>{
      const row=await queryOne("SELECT current_schema() AS s");
      if(row.s!=='jr_'+slug)throw Error('Missing schema for '+slug);
      await db.query('LOCK TABLE schema_migrations IN EXCLUSIVE MODE');
      for (const {name,sql} of steps) {
        if(await queryOne('SELECT 1 FROM schema_migrations WHERE filename=$1',[name]))continue;
        await db.query(sql);
        await db.query('INSERT INTO schema_migrations(filename) VALUES($1)',[name]);
        console.log(name,'installed for',slug);
      }
    }));
  }
}finally{await closePool()}
