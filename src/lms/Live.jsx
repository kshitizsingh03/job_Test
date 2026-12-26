import React from 'react';
import {useSteps} from '../useSteps.js';
import {apiSource} from '../components/ui/dashboard-data';
import {client} from './client';
import Dashboard from './Dashboard';
import {switchTo} from './ProductSwitch';

const Student=React.lazy(()=>import('./Student'));
function batchPreview(program,batch){
  const course={id:batch.id,name:program.name,intake:batch.name,tutor:batch.tutor,fee:batch.fee};
  return {
    demo:true,readOnly:true,
    load:async()=>({courses:[course],user:{name:'Student preview'}}),
    media:client.media,
    async course(id,signal){
      const [{weeks,outline},{rows}]=await Promise.all([
        client.curriculum(id,signal),client.list({kind:'post',batch:id,status:'published'},signal)
      ]);
      return {outline,posts:rows.slice(0,10),weeks:weeks.map(w=>({...w,items:w.items.filter(i=>i.published)})).filter(w=>w.items.length)};
    }
  };
}

export default function Live({signOut}){
  const {location,visit}=useSteps();
  const [preview,show]=React.useState(null);
  if(preview)return <React.Suspense fallback={<div role="status">Opening student preview…</div>}>
    <Student api={preview} leave={()=>show(null)}/>
  </React.Suspense>;
  return <Dashboard previewBatch={(program,batch)=>show(batchPreview(program,batch))} client={client} search={location.search} move={q=>visit('/admin/lms'+q)}
    wallet={()=>visit('/admin/payments')} signOut={signOut} profile={()=>visit('/admin/profile')}
    contact={(product,message)=>apiSource().contact(product,message)}
    leave={()=>switchTo('Job Ready',()=>visit('/admin/job-ready'))}
    membership={()=>visit('/admin/membership')}/>;
}
