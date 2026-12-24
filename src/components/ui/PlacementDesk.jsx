import {Manual} from '../../commerce/Panels.jsx';
import {useConfirm} from './ConfirmAction.jsx';
import {useSteps} from '../../useSteps.js';
import React, { useEffect, useState } from 'react';
import { ArrowUpRight, BriefcaseBusiness, Heart, RefreshCw, Link2, Mail, Megaphone, PencilLine, Plus, ShieldCheck, Trash2, UsersRound } from 'lucide-react';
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

export function PlacementDesk({refresh,mail,openProfile,data, initialBatch, createBatch, students, paid, move, tool, setTool}) {
  const batches = data.batches.filter(b=>b.name.toLowerCase()!=='unassigned');
  const {params,change}=useSteps();
  const choice=params.get('batch')||initialBatch;
  const select=id=>change({batch:id});
  const batch = batches.find(b=>b.id===choice);
  const selector = <label>Batch<select required value={batch?.id || ''} name="batch" onChange={e=>select(e.target.value)}>
    <option value="">Choose a batch</option>
    {batches.map(b=><option value={b.id} key={b.id}>{b.name} · {data.students.filter(s=>s.batchId===b.id).length} enrolled</option>)}
  </select></label>;
  const cards = [
    [UsersRound,'View students',data.students.length+' student'+(data.students.length===1?'':'s')+' · '+batches.length+' batch'+(batches.length===1?'':'es'),'students'],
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
      {(tool==='jobs'||tool==='posts')&&<>
        <button className="btn" aria-pressed={tool==='jobs'} onClick={()=>setTool('jobs')}><BriefcaseBusiness/>Job openings</button>
        <button className="btn" aria-pressed={tool==='posts'} onClick={()=>setTool('posts')}><Megaphone/>Post an update</button>
      </>}
      <button className="link" onClick={paid}>Payments</button>
    </div>
    {tool==='invite'&&data.commerce&&<Manual data={data} batch={batch} refresh={refresh} selector={selector}/>}
    {tool==='invite' && <Invites {...{batch,selector,data,move,mail,openProfile}}/>}
    {(tool==='jobs'||tool==='posts') && <Publisher key={tool} jobs={tool==='jobs'} {...{selector,batch,batches,select}}/>}
  </div>;
}

function Invites({batch,selector,data,move,mail,openProfile}){
  const [list,load,problem]=useList('invites');
  const [run,busy,feedback]=useAction();
  const [id,choose]=useState('');
  const [attempt,setAttempt]=useState(null);
  const ask=useConfirm();
  const student=data.students.find(s=>s.id===id&&s.batchId!==batch?.id);
  const p=mail?.profile;
  const own=p?.sender==='gmail';
  const available=own?p?.gmail&&p.gmailReady:p?.platformReady&&p.credits>0;
  const rows=list.filter(i=>!batch||i.batch_id===batch.id);
  async function issue(form){
    const body={...values(form),batch:batch.id};
    const signature=JSON.stringify(body);
    const requestId=attempt?.signature===signature?attempt.requestId:crypto.randomUUID();
    setAttempt({signature,requestId});
    const sent=await request('invites',{...body,requestId});
    mail.setProfile({...p,credits:sent.credits});
    setAttempt(null);
    form.reset();
    await load();
    return 'Invitation sent to '+body.email+'. They join '+batch.name+' after signing in with that address.';
  }
  return <>
    <section className="panel">
      <h2 id="send-invitation" tabIndex={-1}>Email invitation or batch transfer</h2>
      <small>Choose a batch. Each invitation is valid for seven days and replaces any previous link for that address.</small>
      {selector}
      <div className="desk-grid invite-grid">
        <form onSubmit={e=>{e.preventDefault();const form=e.currentTarget;run(()=>issue(form))}}>
          <h2>New student</h2>
          <fieldset disabled={busy}>
            <label>Full name<input name="name" maxLength={100} required autoComplete="off" placeholder="Student name"/></label>
            <label>Email address<input type="email" name="email" required autoComplete="off" placeholder="student@college.edu"/></label>
            <label>Phone number<input type="tel" name="phone" maxLength={22} required placeholder="+91" autoComplete="off"/></label>
            <label>College<input name="college" maxLength={150} required placeholder="College or university"/></label>
            <label>Stream<input name="stream" maxLength={110} required placeholder="Degree or specialisation"/></label>
          </fieldset>
          <button className="btn primary" disabled={busy||!batch||!available}><Mail/>Send to email</button>
          {p&&<small>From {own?p.gmail:'Job Ready'} · {own?'No credits used':p.credits+' of 100 credits left'}</small>}
          {!available&&<small>{mail?.error||(!p?'Checking your sender…':!own&&!p.credits?'No free emails left. Connect Gmail to continue.':'Finish sender setup before sending.')}</small>}
          <button className="link" type="button" onClick={openProfile}>Manage sender <ArrowUpRight size={14}/></button>
        </form>
        <form onSubmit={async e=>{
          e.preventDefault();
          if(!student||!batch)return;
          if(await ask('Move '+student.name+' ('+student.email+') to '+batch.name+'? This changes the openings they can see.','Assign to batch'))
            run(async()=>{await move(id,batch.id);choose('');await load();return 'Student added to '+batch.name+'.'});
        }}>
          <h2>Existing student</h2>
          <label>Student<select disabled={busy||!batch} value={student?.id||''} onChange={e=>choose(e.target.value)} required>
            <option value="">Choose a student</option>
            {data.students.filter(s=>s.batchId!==batch?.id).map(s=><option key={s.id} value={s.id}>{s.name} · {s.planName||'Free'} · {s.email}</option>)}
          </select></label>
          <button disabled={busy||!student||!batch} className="btn">Assign to batch</button>
          <small>Move a registered student directly without using an email credit.</small>
        </form>
      </div>
      {feedback}
    </section>
    <section className="panel"><h2>Recent invitations </h2>{problem}
      {rows.map(i=><div className="desk-item" key={i.id}>
        <span><b>{i.student_name||i.email}</b><small>{[i.student_name&&i.email,i.phone].filter(Boolean).join(' · ')}</small>
          <small>{[i.name,i.college,i.stream].filter(Boolean).join(' · ')}</small></span>
        <span>{i.sent&&i.status==='Pending'?'Sent · Awaiting student':i.status}</span>
        {i.status==='Pending'&&<button className="link" disabled={busy} onClick={async()=>{
          if(await ask('The link sent to '+i.email+' will stop working.','Revoke invitation',true))
            run(async()=>{await request('invites/revoke',{id:i.id});await load();return 'Link revoked.'});
        }}>Revoke</button>}
      </div>)}
      {!rows.length&&!problem&&<small>No invitations yet.</small>}
    </section>
  </>;
}

function Publisher({jobs,selector,batch,batches}) {
  const ask=useConfirm();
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
      <div className="between">
        <h2>{jobs?'Manage jobs':'Published updates'}</h2>
        {!jobs&&<button className="link" type="button" disabled={busy}
          onClick={()=>run(async()=>{await load();return ''})}><RefreshCw size={15}/>Refresh likes</button>}
      </div>{problem}
      {!visible.length && <small>Nothing published yet.</small>}
      {visible.map(r=><div className="desk-item" key={r.id}>
        <span><b>{r.title||r.headline}</b><small>{jobs?r.company+' · '+(batches.find(b=>b.id===r.batch)?.name||'Unknown batch'):'All batches'} · {new Date(r.createdAt).toLocaleDateString('en-IN')}</small></span>
        {!jobs&&<span className="jr-update-likes" aria-live="polite">
          <Heart size={15} aria-hidden="true" fill={r.likes?'currentColor':'none'}/>
          {r.likes||0} {r.likes===1?'like':'likes'}
        </span>}
        <button className="btn" disabled={busy} onClick={()=>change(r)}><PencilLine/>Edit</button>
        <button className="btn" disabled={busy} aria-label={'Delete '+(r.title||r.headline)} onClick={async()=>{if(await ask('Remove this listing permanently?','Delete post',true))run(async()=>{
          await request(path+'/'+r.id,null,'DELETE');if(editing?.id===r.id)change();await load();return 'Removed.';
        })}}><Trash2/></button>
      </div>)}
    </section>
  </>;
}

export function TeamAccess() {
  const ask=useConfirm();
  const [list,load,problem]=useList('admins');
  const [run,busy,feedback]=useAction();
  return <div className="desk"><section className="panel">
    <h2>Admin permissions</h2><small>Super admins can manage access for everyone. New admins sign in with Google.</small>
    <form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const {email}=values(form);
      if (await ask('Give '+email+' administrator access?','Add admin'))run(async()=>{await request('admins',{email});form.reset();await load();return 'Admin added.'})}}>
      <label>Google account<input type="email" name="email" required placeholder="admin@college.edu"/></label>
      <button disabled={busy} className="btn">Add admin</button>
    </form>
    {problem}{feedback}
    {list.filter(a=>a.active).map(a=><div key={a.id} className="desk-item">
      <span>{a.email}<small>{a.role==='super_admin'?'Super admin':'Admin'}</small></span>
      {a.role==='admin' && <button className="btn" disabled={busy} onClick={async()=>{
        if(await ask('Give '+a.email+' full super admin access? This account will be signed out and protected from removal.','Make super admin'))run(async()=>{
          await request('promote',{id:a.id});await load();return 'Super admin access granted.';
        });
      }}><ShieldCheck/>Make super admin</button>}
    </div>)}
  </section></div>;
}
