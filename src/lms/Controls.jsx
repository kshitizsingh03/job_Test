import React,{useState} from 'react';
import {Mail,Upload,ArrowRight,Trash2} from 'lucide-react';
import {label,price,batchName} from './common';
import {useFetch,Empty} from './Lists';

export function WeekField({client,batch,week}){
  const {value,error}=useFetch(signal=>client.weeks(batch,signal),[batch]);
  if(!value)return <label>{error||'Loading weeks…'}<select aria-label="Loading week" value="" required onChange={()=>{}}><option value="">Select a week</option></select></label>;
  return <label>Curriculum week<select name="week" defaultValue={value.weeks.some(w=>w.id===week)?week:value.weeks.length===1?value.weeks[0].id:''} required={!!value.weeks.length}>
    <option value="">{value.weeks.length?'Select week':'Week 1 · Getting started (create automatically)'}</option>
    {value.weeks.map(w=><option value={w.id} key={w.id}>Week {w.position} · {w.name}</option>)}
  </select></label>;
}

export async function thumbnail(file){
  if(!file||!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>8*1024*1024)
    throw Error('Choose a JPG, WebP or PNG up to 8 MB.');
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();
    img.src=url;
    await img.decode();
    const canvas=document.createElement('canvas');
    canvas.width=800;canvas.height=300;
    const c=canvas.getContext('2d');
    c.fillStyle='#fff';c.fillRect(0,0,800,300);
    const scale=Math.max(800/img.width,300/img.height),w=img.width*scale,h=img.height*scale;
    c.drawImage(img,(800-w)/2,(300-h)/2,w,h);
    for(const quality of [.84,.68,.48,.3]){
      const data=canvas.toDataURL('image/jpeg',quality);
      if(data.length<=135000)return data;
    }
    throw Error('Choose a less detailed cover image.');
  }finally{URL.revokeObjectURL(url)}
}

export function FeeInput({name='fee',label='Fee',value=0,max=1_000_000_000}){
  return <label>{label} (₹)<input type="number" name={name} min={name==='fee'?0:.01}
    step=".01" max={max/100} required defaultValue={value/100}/></label>;
}

export function Payment({ctx,lock,busy}){
  const {modal:{id},d,client,refresh,notify}=ctx;
  const [rev,set]=useState(0),[error,fail]=useState('');
  const [editing,edit]=useState(false);
  const [requestId,change]=useState(()=>crypto.randomUUID());
  const result=useFetch(signal=>client.details(id,signal),[rev,id]);
  if(!result.value)return <Empty>{result.error||'Loading payments…'}</Empty>;
  const {row,receipts}=result.value,due=row.fee-row.paid;
  async function record(e){
    e.preventDefault();
    const x=Object.fromEntries(new FormData(e.currentTarget));
    lock(true);fail('');
    try{
      if(editing)await client.save({op:'fee',member:id,fee:Math.round(Number(x.fee)*100)});
      else await client.save({...x,op:'payment',member:id,requestId,amount:Math.round(Number(x.amount)*100)});
      edit(false);change(crypto.randomUUID());set(v=>v+1);await refresh();notify(editing?'Fee updated':'Payment recorded');
    }catch(e){fail(e.message)}finally{lock(false)}
  }
  return <div className="lm-stack">
    <div><h2>{row.name}</h2><p>{batchName(d,row.batch)}</p></div>
    <div className="lm-fees compact"><div><small>Fee</small><b>{price(row.fee)}</b></div>
      <div><small>Paid</small><b>{price(row.paid)}</b></div><div><small>Due</small><b>{price(due)}</b></div></div>
    <button disabled={busy} className="link" onClick={()=>{edit(!editing);fail('')}}>{editing?'Cancel edit':'Edit agreed fee'}</button>
    {editing?<form key="fee" onSubmit={record}><fieldset disabled={busy}>
      <FeeInput value={row.fee} label="Agreed fee"/>
      {error&&<p className="lm-error" role="alert">{error}</p>}
      <button className="btn primary">Save fee</button>
    </fieldset></form>:due>0&&<form key="receipt" onSubmit={record}><fieldset disabled={busy}>
      <FeeInput name="amount" label="Amount received" value={due} max={due}/>
      <label>Received via<select name="method">{['UPI','Bank transfer','Cash','Card'].map(m=><option key={m}>{m}</option>)}</select></label>
      <label>Reference (optional)<input name="reference" maxLength={70} placeholder="Transaction or receipt number"/></label>
      <p>Record only money already received. This creates a receipt and does not charge the learner.</p>
      {error&&<p className="lm-error" role="alert">{error}</p>}
      <button className="btn primary">{busy?'Saving…':'Record payment'}</button>
    </fieldset></form>}
    <h2>Payment history</h2>
    {!receipts.length&&<p>No receipts yet.</p>}
    {receipts.map(r=><div key={r.id} className="between"><div><b>{r.method}</b> {r.reference}<p>{label(r.created,true)} · {r.id.slice(0,8)}</p></div><b>{price(r.amount)}</b></div>)}
  </div>;
}

export function Invite({ctx,row,busy,lock,onSent}){
  const [requestId,reset]=useState(()=>crypto.randomUUID());
  const [error,fail]=useState(ctx.modal.mailError||'');
  async function send(){
    lock(true);fail('');
    try{
      const result=await ctx.client.invite(row.id,requestId);
      reset(crypto.randomUUID());onSent();await ctx.refresh();
      ctx.notify(result.demo?'Preview only · No email sent':'Invitation sent');
    }catch(e){fail(e.message)}finally{lock(false)}
  }
  return <div>
    <div className="row lm-wrap">
      <button className="btn" disabled={busy} onClick={send}><Mail/>{row.invited?'Resend invite':'Email invite'}</button>
      <button className="btn" disabled={busy} onClick={()=>ctx.open('payment',{id:row.id})}>Fees · {price(row.fee-row.paid)} due</button>
      {ctx.preview&&<button className="btn" onClick={()=>ctx.preview(row.id)}>Student view</button>}
    </div>
    {error&&<p className="lm-error" role="alert">{error}</p>}
  </div>;
}

export function Manage({ctx,lock,busy}){
  const {d,modal:{type,row},go,open,client,close,notify,profile}=ctx;
  const [error,fail]=useState(''),[name,confirm]=useState('');
  async function save(op,p){
    lock(true);
    try{
      await client.save({op,id:p.id,name:p.name});
      await ctx.refresh();close();go('Programs');
      notify(op==='trash'?'Moved to Trash':'Program restored');
    }catch(e){fail(e.message)}finally{lock(false)}
  }
  return <div className="lm-stack">
    {type==='mail'?<>
      <h2>{d.mail.credits} workspace emails available</h2>
      <p>{ctx.preview?'Preview mode simulates invitations.':d.mail.sender==='gmail'?'Invitations use your connected Gmail account.':'Sending an invitation uses one platform email credit.'}</p>
      <p>Invite a new learner during enrolment. For existing learners, open their profile and choose Email invite.</p>
      <button className="btn primary" onClick={()=>open('member')}><Mail/>Enrol & invite</button>
      <button className="btn" onClick={()=>go('Learners')}>Open learners <ArrowRight/></button>
      {profile&&<button className="link" onClick={profile}>Sender settings</button>}
    </>:type==='bin'?d.trash.map(p=><div key={p.id} className="between"><b>{p.name}</b>
      <button className="btn" disabled={busy} onClick={()=>save('restore',p)}>Restore</button></div>):<>
      <p>All batches, sessions and enrolments will be hidden. Learners lose access immediately. Restore the program from Trash to recover access and payment history.</p>
      <label>Type <b>{row.name}</b> to confirm<input value={name} onChange={e=>confirm(e.target.value)}/></label>
      <button className="btn lm-danger" disabled={busy||name!==row.name} onClick={()=>save('trash',row)}><Trash2/>Move to Trash</button>
    </>}
    {error&&<p role="alert" className="lm-error">{error}</p>}
  </div>;
}
