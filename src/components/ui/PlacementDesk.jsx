import {useSteps} from '../../useSteps.js';
import React, { useEffect, useState } from 'react';
import { ArrowUpRight, BriefcaseBusiness, Copy, Link2, Mail, Megaphone, PencilLine, Plus, ShieldCheck, Trash2, UsersRound } from 'lucide-react';
import { apiFetch } from '../../services/apiClient.js';
import './placement.css';

const request = (path, body, method='POST') => apiFetch('/api/admin/'+path, {
  method, ...(body ? {body:JSON.stringify(body)} : {})
});
const values = form => Object.fromEntries(new FormData(form));
const palette = ['#163d39','#243251','#553881','#843d2d','#0f5676','#252424'];
function useAction() {
  const [state, set] = useState({});
  async function run(fn) {
    if (state.busy) return;
    set({busy:true});
    try { set({ok:await fn()}); }
    catch(err) { set({error:err.message || 'Please try again.'}); }
  }
  return [run, state.busy, state.error ? <p role="alert">{state.error}</p> : state.ok && <p role="status">{state.ok}</p>];
}
function useList(path) {
  const [list,set] = useState([]);
  const [error,fail] = useState('');
  async function load() {
    try {
      const data = await apiFetch('/api/admin/'+path);
      set(data[path] || []); fail('');
    } catch(e) { fail(e.message); }
  }
  useEffect(()=>{load()},[path]);
  return [list,load,error && <p role="alert">{error} <button className="link" onClick={load}>Retry</button></p>];
}

export function PlacementDesk({data, initialBatch, createBatch, students, paid, move, tool, setTool}) {
  const batches = data.batches.filter(b=>b.name.toLowerCase()!=='unassigned');
  const {params,change}=useSteps();
  const choice=params.get('batch')||initialBatch;
  const select=id=>change({batch:id});
  const batch = batches.find(b=>b.id===choice);
  const selector = <label>Batch<select required value={batch?.id || ''} name="batch" onChange={e=>select(e.target.value)}>
    <option value="">Choose a batch</option>
    {batches.map(b=><option value={b.id} key={b.id}>{b.name} · {data.students.filter(s=>s.batchId===b.id).length} students</option>)}
  </select></label>;
  const cards = [
    [UsersRound,'View students',data.students.length+' students · '+batches.length+' batches','students'],
    [Link2,'Onboarding link','Invite one student or move an existing student','invite'],
    [BriefcaseBusiness,'Post a job','Choose the batch for each opening','jobs']
  ];
  return <div className="desk">
    <div className="desk-cards">{cards.map(([Icon,title,hint,id])=>
      <button key={id} className="panel" aria-pressed={tool===id} onClick={()=>id==='students'?students():setTool(id)}>
        <span><Icon size={21}/><ArrowUpRight size={17}/></span>
        <b>{title}</b><small>{hint}</small>
      </button>)}</div>
    <div className="desk-bar">
      <button className="btn" onClick={createBatch}><Plus/>Create batch</button>
      <button className="btn" aria-pressed={tool==='posts'} onClick={()=>setTool('posts')}><Megaphone/>Post an update</button>
      <button className="link" onClick={paid}>Paid onboarding</button>
    </div>
    {tool==='invite' && <Invites {...{batch,selector,data,move}}/>}
    {(tool==='jobs'||tool==='posts') && <Publisher key={tool} jobs={tool==='jobs'} {...{selector,batch,batches,select}}/>}
  </div>;
}

function Invites({batch,selector,data,move}) {
  const [list,load,problem] = useList('invites');
  const [run,busy,feedback] = useAction();
  const [issued,setIssued] = useState();
  const [id,choose] = useState('');
  const student = data.students.find(s=>s.id===id && s.batchId!==batch?.id);
  async function issue(email) {
    const {token,id} = await request('invites',{email,batch:batch.id});
    setIssued({email,id,url:location.origin+'/#join='+token,batch:batch.name});
    await load();
    return 'Link created. Share it with the student below.';
  }
  return <>
    <section className="panel">
      <h2>Add a student</h2><small>Choose a batch first. New links replace any pending invitation for this email.</small>
      {selector}
      <div className="desk-grid">
        <form onSubmit={e=>{e.preventDefault(); const {email}=values(e.currentTarget); run(()=>issue(email.trim()))}}>
          <label>Student email<input type="email" name="email" placeholder="student@college.edu" required/></label>
          <button className="btn primary" disabled={busy||!batch}><Link2/>Create link</button>
        </form>
        <form onSubmit={e=>{e.preventDefault(); if (confirm('Move '+student.email+' to '+batch.name+'?')) run(async()=>{
          await move(id,batch.id); choose(''); return 'Student added to '+batch.name;
        })}}>
          <label>Existing student<select disabled={!batch} value={student?.id||''} onChange={e=>choose(e.target.value)} required>
            <option value="">Choose a student</option>
            {data.students.filter(s=>s.batchId!==batch?.id).map(s=><option key={s.id} value={s.id}>{s.name} · {s.email}</option>)}
          </select></label>
          <button disabled={busy||!student||!batch} className="btn">Assign to batch</button>
        </form>
      </div>
      {feedback}
      {issued && <div className="desk-share">
        <b>{issued.email} · {issued.batch}</b>
        <small>One use · Valid for 7 days · The student must sign in with this email.</small>
        <input readOnly aria-label="Invitation link" value={issued.url} onFocus={e=>e.target.select()}/>
        <div className="desk-bar">
          <button className="btn" onClick={()=>run(async()=>{await navigator.clipboard.writeText(issued.url);return 'Link copied.'})}><Copy/>Copy link</button>
          <a className="btn" href={'mailto:'+encodeURIComponent(issued.email)+'?subject='+encodeURIComponent('Join '+issued.batch+' on Job Ready')+'&body='+encodeURIComponent('Open this link and sign in with '+issued.email+' within 7 days to join '+issued.batch+'.\n\n'+issued.url)}><Mail/>Open email draft</a>
        </div>
      </div>}
    </section>
    <section className="panel"><h2>Recent invitations</h2>{problem}
      {list.filter(i=>!batch||i.batch_id===batch.id).map(i=><div className="desk-item" key={i.id}>
        <span>{i.email}<small>{i.name}</small></span><span>{i.status}</span>
        {i.status==='Pending' && <button className="link" disabled={busy} onClick={()=>run(async()=>{
          await request('invites/revoke',{id:i.id});if(i.id===issued?.id)setIssued(null);await load();return 'Link revoked.';
        })}>Revoke</button>}
      </div>)}
      {!list.length && <small>No invitations yet.</small>}
    </section>
  </>;
}

function Publisher({jobs,selector,batch,batches}) {
  const path=jobs?'jobs':'posters';
  const [rows,load,problem]=useList(path);
  const [run,busy,feedback]=useAction();
  const steps=useSteps();
  const editId=steps.params.get('edit');
  const editing=editId?rows.find(row=>row.id===editId&&(jobs?row.source==='admin':row.batch==='all')):null;
  const [colour,paint]=useState(palette[0]);
  const [preview,show]=useState({});
  const [rev,reset]=useState(0);
  useEffect(()=>{
    show(editing||{});paint(editing?.bgFrom||palette[0]);
    if(editing){
      const frame=requestAnimationFrame(()=>document.getElementById('desk-editor')?.scrollIntoView({block:'center',behavior:'smooth'}));
      return ()=>cancelAnimationFrame(frame);
    }
  },[editing?.id]);
  function change(row=null) {
    if(row){
      steps.change({edit:row.id,...(jobs?{batch:row.batch}:{})},false,'edit');
    } else if(editId) steps.close('edit');
    else {reset(v=>v+1); show({}); paint(palette[0])}
  }
  async function publish(body) {
    if (!jobs) Object.assign(body,{batch:'all',tag:'Campus update',category:'Skills',subhead:body.caption,bgFrom:colour,bgTo:colour});
    await request(path+(editing?'/'+editing.id:''),body,editing?'PUT':'POST');
    change(); await load();
    return jobs?'Job published to '+batch.name+'.':'Update published to all batches.';
  }
  const field=(key,title,required=true,type='text',hint='')=><label>{title}
    <input name={key} required={required} type={type} defaultValue={editing?.[key]||''} placeholder={hint} maxLength={600}/>
  </label>;
  const visible = rows.filter(r=>jobs?r.source==='admin':r.batch==='all');
  return <>
    <section className="panel" id="desk-editor">
      <h2>{editing?'Edit ': 'New '}{jobs?'job opening':'campus update'}</h2>
      <small>{jobs?'Only students in the selected batch will see this job.':'Visible on every student’s home page.'}</small>
      {editId&&!editing&&<p role="status">The selected post isn’t available yet. <button className="link" onClick={()=>change()}>Return to list</button></p>}
      <form hidden={!!editId&&!editing} key={editing?.id||rev} onSubmit={e=>{e.preventDefault(); const body=values(e.currentTarget);run(()=>publish(body))}}
        onChange={e=>{if(!jobs) show(values(e.currentTarget))}}>
        {jobs?<><div className="desk-grid">
          {selector}{field('title','Job title')}{field('company','Company')}{field('location','Location')}
          {field('jobType','Employment type',false,'text','Full-time')}{field('salary','Compensation',false,'text','₹6–8 LPA')}
          {field('requiredSkills','Skills',false,'text','React, SQL')}{field('applyUrl','Application link',true,'url','https://')}
        </div><label>Job description<textarea name="description" defaultValue={editing?.description} required rows={5}/></label></>:
        <div className="desk-grid">
          <div>{field('headline','Headline')}<label>Message<textarea name="caption" defaultValue={editing?.caption} required rows={4}/></label>
            <div className="desk-bar">{palette.map(c=><button type="button" key={c} aria-label={'Use '+c} className="swatch" aria-pressed={colour===c} style={{background:c}} onClick={()=>paint(c)}/>)}
              <input type="color" aria-label="Custom background" value={colour} onChange={e=>paint(e.target.value)}/>
            </div>
          </div>
          <div className="desk-preview" style={{background:'linear-gradient(#0005,#0009),'+colour}}>
            <Megaphone/><strong>{preview.headline||'Your announcement'}</strong><span>{preview.caption||'Write a message to see it here.'}</span>
          </div>
        </div>}
        <div className="desk-bar"><button className="btn primary" disabled={busy|| (!!editId&&!editing)|| (jobs&&!batch)}>{busy?'Saving…':editing?'Save changes':jobs?'Publish job':'Post to all batches'}</button>
          {editing && <button type="button" className="btn" onClick={()=>change()}>Cancel edit</button>}
        </div>{feedback}
      </form>
    </section>
    <section className="panel">
      <h2>{jobs?'Manage jobs':'Published updates'}</h2>{problem}
      {!visible.length && <small>Nothing published yet.</small>}
      {visible.map(r=><div className="desk-item" key={r.id}>
        <span><b>{r.title||r.headline}</b><small>{jobs?r.company+' · '+(batches.find(b=>b.id===r.batch)?.name||'Unknown batch'):'All batches'} · {new Date(r.createdAt).toLocaleDateString('en-IN')}</small></span>
        <button className="btn" disabled={busy} onClick={()=>change(r)}><PencilLine/>Edit</button>
        <button className="btn" disabled={busy} aria-label={'Delete '+(r.title||r.headline)} onClick={()=>{if(confirm('Remove this listing permanently?'))run(async()=>{
          await request(path+'/'+r.id,null,'DELETE');if(editing?.id===r.id)change();await load();return 'Removed.';
        })}}><Trash2/></button>
      </div>)}
    </section>
  </>;
}

export function TeamAccess() {
  const [list,load,problem]=useList('admins');
  const [run,busy,feedback]=useAction();
  return <div className="desk"><section className="panel">
    <h2>Admin permissions</h2><small>Super admins can manage access for everyone. New admins sign in with Google.</small>
    <form onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const {email}=values(form);
      if (confirm('Give '+email+' administrator access?'))run(async()=>{await request('admins',{email});form.reset();await load();return 'Admin added.'})}}>
      <label>Google account<input type="email" name="email" required placeholder="admin@college.edu"/></label>
      <button disabled={busy} className="btn">Add admin</button>
    </form>
    {problem}{feedback}
    {list.filter(a=>a.active).map(a=><div key={a.id} className="desk-item">
      <span>{a.email}<small>{a.role==='super_admin'?'Super admin':'Admin'}</small></span>
      {a.role==='admin' ? (
        <div className="desk-bar">
          <button className="btn" disabled={busy} onClick={()=>{
            if(confirm('Give '+a.email+' full super admin access? This account will be signed out and protected from removal.'))run(async()=>{
              await request('promote',{id:a.id});await load();return 'Super admin access granted.';
            });
          }}><ShieldCheck/>Make super admin</button>
          <button className="btn" disabled={busy} aria-label={'Remove '+a.email} onClick={()=>{
            if(confirm('Remove admin access for '+a.email+'?'))run(async()=>{
              await request('admins/'+encodeURIComponent(a.id),null,'DELETE');await load();return 'Admin access removed.';
            });
          }}><Trash2/>Remove</button>
        </div>
      ) : (
        <small>Protected</small>
      )}
    </div>)}
  </section></div>;
}
