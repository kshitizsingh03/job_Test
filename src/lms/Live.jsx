import React from 'react';
import {useSteps} from '../useSteps.js';
import {apiSource} from '../components/ui/dashboard-data';
import {client} from './client';
import AdminProfile,{useMailProfile} from '../pages/admin/AdminProfile';
import {ClientPayments} from '../commerce/Panels';
import {apiFetch} from '../services/apiClient';
import Dashboard from './Dashboard';
import LmsLoader from './LmsLoader';
import {switchTo} from './ProductSwitch';

const Student=React.lazy(()=>import('./Student'));
function batchPreview(program,batch){
  const course={id:batch.id,name:program.name,intake:batch.name,tutor:batch.tutor,fee:batch.fee,
    description:program.description,info:program.info,brochure:program.brochure?.published?program.brochure:null};
  return {
    demo:true,readOnly:true,
    load:async()=>({courses:[course],user:{name:'Student preview'}}),
    media:client.media,brochure:()=>client.brochure(program.id),
    async course(id,signal){
      const [{weeks,outline},{rows}]=await Promise.all([
        client.curriculum(id,signal),client.list({kind:'post',batch:id,status:'published'},signal)
      ]);
      return {outline,posts:rows.slice(0,10),weeks:weeks.map(w=>({...w,items:w.items.filter(i=>i.published)})).filter(w=>w.items.length)};
    }
  };
}

function Profile({signOut}){
  const mail=useMailProfile();
  return <AdminProfile mail={mail} onSignOut={signOut}/>;
}

function Wallet(){
  const [data,set]=React.useState(null),[error,fail]=React.useState('');
  const refresh=React.useCallback(async()=>{
    const {billing}=await apiFetch('/api/admin/billing');
    set({commerce:billing,batches:[]});
  },[]);
  React.useEffect(()=>{refresh().catch(e=>fail(e.message))},[refresh]);
  if(!data)return <p>{error||'Opening wallet…'}</p>;
  return <ClientPayments data={data} refresh={refresh} walletOnly/>;
}

export default function Live({signOut,account}){
  const {location,visit}=useSteps();
  const [preview,show]=React.useState(null);
  if(account==='profile'||account==='payments')return <div className="jr"><div className="shell light lm">
    <main className="lm-stack" style={{maxWidth:1080,margin:'auto'}}>
      <button className="link" onClick={()=>visit('/admin/lms')}>← Back to LMS</button>
      {account==='profile'?<Profile signOut={signOut}/>:<Wallet/>}
    </main>
  </div></div>;
  if(preview)return <React.Suspense fallback={<LmsLoader label="Opening student preview"/>}>
    <Student api={preview} leave={()=>show(null)}/>
  </React.Suspense>;
  return <Dashboard previewBatch={(program,batch)=>show(batchPreview(program,batch))} client={client} search={location.search} move={q=>visit('/admin/lms'+q)}
    wallet={()=>visit('/admin/payments')} signOut={signOut} profile={()=>visit('/admin/profile')}
    contact={(product,message)=>apiSource().contact(product,message)}
    leave={()=>switchTo('Job Ready',()=>visit('/admin/job-ready'))}
    membership={()=>visit('/admin/membership')}/>;
}
