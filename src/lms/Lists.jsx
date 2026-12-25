import React,{useEffect,useState} from 'react';
import {Search,Pencil,Users,FileText,ChevronRight,ChevronLeft,Play,Video,Eye,EyeOff,ChevronDown,Plus,MessagesSquare} from 'lucide-react';
import {label,batchName,programName,percent,initials} from './common';
import {Artwork,ProgramCard} from './Visuals';

export function useFetch(get,keys){
  const [result,show]=useState({});
  useEffect(()=>{
    const ctl=new AbortController();
    show({});
    Promise.resolve().then(()=>get(ctl.signal)).then(value=>{if(!ctl.signal.aborted)show({value})})
      .catch(error=>{if(!ctl.signal.aborted)show({error:error.message})});
    return ()=>ctl.abort();
  },keys);
  return result;
}
export function Empty({children}){return <div className="lm-empty">{children}</div>}
export function Meter({n}){
  return <span className="row lm-meter"><span className="meter"><span style={{width:n+'%'}}/></span>{n}%</span>;
}
const types=['Video library','Learners','Progress','Assignments','Certificates','Community'];
export function Programs({ctx}){
  const {d,p,b,go,open,filter}=ctx;
  const [q,search]=useState('');
  const match=name=>name.toLowerCase().includes(q.toLowerCase().trim());
  const rows=p?d.batches.filter(b=>b.program===p.id):d.programs;
  const displayed=rows.filter(r=>match(r.name));
  const [size,limit]=useState(12);
  if(b){
    const type=types.includes(filter)?filter:types[0];
    return <>
      <div className="panel lm-banner"><Artwork art={p.art} mini/><div><b>{p.name}</b><small>Started {label(b.start,true)}</small></div>
        <div><small>Batch progress</small><Meter n={b.percent}/></div>
        <button className="btn" onClick={()=>open('rename',{row:b,kind:'batch'})}><Pencil/>Edit batch</button>
      </div>
      <div className="lm-tabs">{types.map(t=><button aria-pressed={t===type} key={t} onClick={()=>go('Programs',p.id,b.id,t)}>{t==='Video library'?'Videos':t}</button>)}</div>
      <Directory key={type} ctx={ctx} type={type} fixed/>
    </>;
  }
  return <>
    <div className="lm-filters">
      <label className="row search"><Search size={15}/><input aria-label="Filter by name" placeholder={p?'Find a batch':'Find a program'} value={q} onChange={e=>search(e.target.value)}/></label>
      <small>{displayed.length} {p?'batches':'programs'}</small>
      {p&&<button className="btn" onClick={()=>open('rename',{row:p,kind:'program'})}><Pencil/>Edit program</button>}
    </div>
    {p?<section className="panel lm-table">{displayed.slice(0,size).map(row=>
      <div className="lm-batchline" key={row.id}>
        <button className="lm-openbatch" onClick={()=>go('Programs',p.id,row.id)}>
          <Artwork art={p.art} mini/><span><b>{row.name}</b><small>{label(row.start,true)}{row.tutor?' · '+row.tutor:''}</small></span>
          <span className="row"><Users size={15}/>{row.learners} enrolled</span><span className="row"><Video size={15}/>{row.videos} videos</span><Meter n={row.percent}/><ChevronRight size={17}/>
        </button>
        <button className="icon" title={'Edit '+row.name} onClick={()=>open('rename',{row,kind:'batch'})}><Pencil/></button>
      </div>)}</section>:<div className="lm-cards">{displayed.slice(0,size).map(row=><ProgramCard key={row.id} program={row} d={d} go={go}/>)}</div>}
    {!displayed.length&&<Empty>{q?'No results. Try another name.':p?'Create a batch to enrol learners and add videos.':'Create your first program to get started.'}</Empty>}
    {displayed.length>size&&<button className="btn lm-more" onClick={()=>limit(size+12)}>Show more <ChevronDown/></button>}
  </>;
}
export function SelectBatch({d,program,batch,onProgram,onBatch,required=false}){
  return <>
    <select required={required} aria-label="Program" value={program} onChange={e=>{onProgram(e.target.value);onBatch('')}}>
      <option value="">{required?'Select program':'All programs'}</option>
      {d.programs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
    <select required={required} aria-label="Batch" disabled={required&&!program} value={batch} onChange={e=>onBatch(e.target.value)}>
      <option value="">{required?'Select batch':'All batches'}</option>
      {d.batches.filter(b=>!program||b.program===program).map(b=><option value={b.id} key={b.id}>{program?'':programName(d,b.program)+' · '}{b.name}</option>)}
    </select>
  </>;
}
const kinds={'Video library':'video',Community:'post',Assignments:'assignment'};
const options={active:'In progress',idle:'Inactive',complete:'Completed',issued:'Issued',ready:'Ready to certify',published:'Published',draft:'Draft'};
export function Directory({ctx,type,fixed=false}){
  const {d,b,p,client,open,filter}=ctx,kind=kinds[type]||'member',members=kind==='member',cert=type==='Certificates';
  const [program,programSet]=useState(p?.id||''),[batch,batchSet]=useState(b?.id||'');
  const [q,input]=useState(''),[term,query]=useState(''),[offset,skip]=useState(0);
  const [status,change]=useState(fixed||!options[filter]?(cert?'ready':''):filter);
  useEffect(()=>{const t=setTimeout(()=>{query(q.trim());skip(0)},220);return ()=>clearTimeout(t)},[q]);
  const params={program,batch,kind,status,offset,q:term};
  const {value,error}=useFetch(signal=>client.list(params,signal),[d,program,batch,kind,status,offset,term]);
  const action=fixed&&['assignment','post'].includes(kind);
  const list=cert?['ready','issued']:members?['','active','idle','complete']:['','published','draft'];
  return <>
    <div className="lm-filters">
      <label className="row search"><Search size={15}/><input maxLength={100} value={q} aria-label={'Search '+type} placeholder={members?'Name or email':'Search by title'} onChange={e=>input(e.target.value)}/></label>
      {!fixed&&<SelectBatch {...{d,program,batch}} onProgram={v=>{programSet(v);skip(0)}} onBatch={v=>{batchSet(v);skip(0)}}/>}
      <select aria-label="Status" value={status} onChange={e=>{change(e.target.value);skip(0)}}>{list.map(o=><option key={o} value={o}>{options[o]||'All statuses'}</option>)}</select>
      {action&&<button className="btn primary" onClick={()=>open(kind)}><Plus/>New {kind}</button>}
    </div>
    {cert&&<p className="lm-info">A learner qualifies after all published videos and assignments are complete. Open a learner to review their checklist.</p>}
    <section className="panel lm-table">
      {error?<Empty>{error}<button className="btn" onClick={ctx.refresh}>Retry</button></Empty>:!value?<div className="lm-skeleton" aria-label="Loading results" role="status"/>:
      !value.rows.length?<Empty>{offset?<button className="btn" onClick={()=>skip(0)}>Back to first page</button>:'No matching records. '+(cert&&status==='ready'?'Review learning progress or switch to Issued.':'Try another filter or add new content.')}</Empty>:
      <>
        {members?<Members {...{ctx,rows:value.rows,type}}/>:value.rows.map(r=><Content key={r.id} ctx={ctx} row={r} program={program}/>)}
        <div className="between lm-pages"><small>{offset+1}–{offset+value.rows.length} of {value.total}</small><span className="row">
          <button className="icon" aria-label="Previous page" disabled={!offset} onClick={()=>skip(offset-20)}><ChevronLeft/></button>
          <button className="icon" aria-label="Next page" disabled={offset+20>=value.total} onClick={()=>skip(offset+20)}><ChevronRight/></button>
        </span></div>
      </>}
    </section>
  </>;
}
function Members({ctx,rows,type}){
  const {d,open}=ctx,isProgress=type==='Progress',cert=type==='Certificates';
  return <div className="scroll"><table>
    <thead><tr><th>Learner</th><th>Program & batch</th><th>{isProgress?'Last recorded':cert?'Issued on':'Enrolled on'}</th><th>Progress</th><th>{cert?'Certificate':'Status'}</th><th/></tr></thead>
    <tbody>{rows.map(r=>{
      const b=d.batches.find(b=>b.id===r.batch);
      const inspect=()=>open('detail',{id:r.id});
      const status=cert?(r.issued?'issued':'ready'):r.status;
      return <tr key={r.id} onClick={inspect}>
        <td><button className="row lm-person"><span className="avatar">{initials(r.name)}</span><span><b>{r.name}</b><small>{r.email}</small></span></button></td>
        <td><b>{programName(d,b?.program)}</b><small>{b?.name}</small></td>
        <td data-label={isProgress?'Last recorded':cert?'Issued':'Enrolled'}>{label(isProgress?r.last_seen:cert?r.issued:r.enrolled,true)}</td>
        <td><Meter n={percent(r)}/>{isProgress&&<small>{r.done} of {r.required} tasks</small>}</td>
        <td><span className={'lm-tag '+status}>{options[status]}</span></td>
        <td><ChevronRight size={15}/></td>
      </tr>
    })}</tbody>
  </table></div>;
}
function Content({ctx,row:r}){
  const {d,open}=ctx,video=r.kind==='video';
  const I=video?Play:r.kind==='post'?MessagesSquare:FileText;
  return <div className="lm-content">
    <button className="row" onClick={()=>open('read',{row:r})}>
      <span className="lm-glyph"><I size={18}/></span>
      <span><b>{r.name}</b><small>{batchName(d,r.batch)}</small></span>
    </button>
    <small>{r.due?'Due '+label(r.due,true):video?(r.bytes/1048576).toFixed(1)+' MB · '+label(r.created):label(r.created,true)}</small>
    <span className={'lm-tag '+(r.published?'complete':'idle')}>{r.published?'Published':'Draft'}</span>
    <div className="row"><button className="icon" title="Rename" onClick={()=>open('rename',{row:r,kind:r.kind})}><Pencil/></button>
      <button className="icon" title={r.published?'Move to drafts':'Publish'} onClick={()=>open('publish',{row:r})}>{r.published?<EyeOff/>:<Eye/>}</button>
    </div>
  </div>;
}
