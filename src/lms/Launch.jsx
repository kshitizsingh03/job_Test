import React from 'react';
import {Upload,Plus,Check,ArrowRight,Play,Users,FileText,Award,MessagesSquare,Layers,Copy} from 'lucide-react';
import {total} from './common';

export function storageHint(storage){
  if(!storage)return 'MP4 or WebM · Up to 1 GB';
  if(!storage.max)return 'Storage full · Connect a private bucket to upload more';
  const size=storage.max/1048576;
  return 'MP4 or WebM · '+(size===1024?'1 GB':(Math.floor(size*10)/10)+' MB')+' per file · '+storage.name;
}

export function Launch({ctx}){
  const {d,go,open}=ctx;
  const p=d.programs[0],b=d.batches[0];
  const steps=[
    ['Create program',!!p,()=>open('program')],
    ['Start batch',!!b,()=>open('batch',{program:p?.id})],
    ['Plan module',total(d.batches,'required')>0,()=>go('Programs',b.program,b.id,'Modules')],
    ['Enrol learners',total(d.batches,'learners')>0,()=>open('member',{program:b.program,batch:b.id})]
  ];
  const next=steps.findIndex(s=>!s[1]);
  if(next<0)return null;
  return <section className="panel lm-launch">
    <div className="between lm-wrap"><h2>Set up {d.institute||'your academy'}</h2><small>{steps.filter(s=>s[1]).length} of 4 complete</small></div>
    <div>{steps.map(([title,done,action],i)=><button key={title} disabled={done||i>next} onClick={action}>
      <span>{done?<Check size={15}/>:i+1}</span>{title}{i===next&&<ArrowRight size={15}/>}
    </button>)}</div>
  </section>;
}
export function NextStep({ctx,type,program,batch,filtered,reset}){
  const {d,open,go}=ctx;
  if(filtered)return <div className="lm-empty">No results for these filters.<button className="btn" onClick={reset}>Clear filters</button></div>;
  const selected=d.batches.find(b=>b.id===batch);
  const start=()=>open('member',{program,batch});
  const rows={
    Learners:[Users,'Invite your first learner','Choose their fee and email a link to the student portal.','Enrol learner',start],
    Progress:[Users,'Start tracking progress','Completed lessons and approved assignments will show up here.','Enrol learner',start],
    Payments:[Users,'Start a fee register','Set the agreed fee when you enrol a learner, then record each payment.','Enrol learner',start],
    Assignments:[FileText,'Set your first assignment','Add instructions and a deadline. Learners can submit answers from their classroom.','New assignment',()=>open('assignment',{program,batch})],
    Community:[MessagesSquare,'Welcome your batch','Share a class update or send the first reading list.','New post',()=>open('post',{program,batch})],
    Certificates:[Award,'No certificates ready yet','Approve submitted work and check completion before issuing a certificate.','Review progress',()=>batch?go('Programs',selected.program,batch,'Progress'):go('Progress',program)]
  };
  const missing=!d.batches.some(b=>!program||b.program===program);
  if(!missing&&type==='Video library')return <div className="lm-next"><Play/><h2>No video lessons yet</h2>
    <p>Recordings added to module sections appear here.</p>
    <button className="btn" onClick={()=>selected?go('Programs',selected.program,batch,'Modules'):go('Programs',program)}>View modules</button></div>;
  const [Icon,title,text,button,run]=missing?
    [Layers,d.programs.length?'Create a batch first':'Create your first program','Organise each intake into weeks, lessons and assignments.',
      d.programs.length?'New batch':'New program',()=>d.programs.length?open('batch',{program:program||d.programs[0].id}):open('program')]:rows[type];
  return <div className="lm-next"><span className="lm-glyph"><Icon size={20}/></span>
    <h2>{title}</h2><p>{text}</p><button className="btn primary" onClick={run}><Plus/>{button}</button>
  </div>;
}
export function PortalLink({ctx}){
  const url=ctx.client.portal;
  if(!url)return null;
  return <button className="btn" onClick={async()=>{
    try{await navigator.clipboard.writeText(url);ctx.notify('Student sign-in link copied')}
    catch{window.prompt('Copy student sign-in link',url)}
  }}><Copy/>Student link</button>;
}
