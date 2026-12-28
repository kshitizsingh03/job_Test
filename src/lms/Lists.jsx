import React,{useEffect,useState} from 'react';
import {Trash2,Clock3,Search,Pencil,Users,FileText,ChevronRight,ChevronLeft,Play,Video,Eye,EyeOff,ChevronDown,Plus,MessagesSquare} from 'lucide-react';
import {duration,price,total,label,batchName,programName,percent,initials} from './common';
import {Overview} from './ProgramInfo';
import {BrochurePanel} from './Brochure';
import {ModulePanel} from './Builder';
import {NextStep} from './Launch';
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
function Curriculum({ctx}){
  const {client,d,b,open}=ctx;
  const {value,error}=useFetch(signal=>client.curriculum(b.id,signal),[b.id,d]);
  if(!value)return error?<Empty>{error}<button className="btn" onClick={ctx.refresh}>Retry</button></Empty>:<div className="lm-skeleton"/>;
  if(ctx.filter==='Curriculum')return <section className="panel lm-outline">
    <div className="between"><h2>Curriculum</h2><button className="btn" onClick={()=>open('builder',{step:'outline',body:value.outline})}><Pencil/>Edit outline</button></div>
    <div className="lm-text">{value.outline||'Add the topics, learning goals and weekly plan your learners should see.'}</div>
  </section>;
  return <ModulePanel ctx={ctx} data={value} Content={Content}/>;
}
const types=['Learners','Modules','Curriculum','Video library','Progress','Assignments','Certificates','Community'];
function ProgramModules({ctx}){
  const {client,p,d,go}=ctx;
  const {value,error}=useFetch(signal=>client.programModules(p.id,signal),[d,p.id]);
  const [q,search]=useState('');
  if(!value)return error?<Empty>{error}<button className="btn" onClick={ctx.refresh}>Retry</button></Empty>:<div className="lm-skeleton"/>;
  const rows=value.modules.filter(m=>(m.name+' '+m.intake).toLowerCase().includes(q.trim().toLowerCase()));
  return <>
    <div className="lm-filters"><label className="row search"><Search size={15}/>
      <input aria-label="Search modules" placeholder="Find a module or batch" value={q} onChange={e=>search(e.target.value)}/></label>
      <small>{rows.length} {rows.length===1?'module':'modules'}</small></div>
    <section className="panel lm-table">
      {rows.map(m=><div className="lm-batchline" key={m.id}>
        <button className="lm-openbatch" onClick={()=>go('Programs',p.id,m.batch,'Modules.'+m.id)}>
          <Artwork cover={p.cover} art={p.art} mini/><span><b>{m.name}</b><small>{m.intake}</small></span>
          <span>{m.sections} {m.sections===1?'section':'sections'}</span><span>{m.materials} {m.materials===1?'item':'items'}</span>
          <span>{m.published} published</span><ChevronRight size={17}/>
        </button>
      </div>)}
      {!rows.length&&<Empty>{q?'No matching modules.':'Create a batch to start building modules.'}</Empty>}
    </section>
  </>;
}

export function Programs({ctx}){
  const {d,p,b,go,open,filter}=ctx;
  const [q,search]=useState('');
  const match=name=>name.toLowerCase().includes(q.toLowerCase().trim());
  const rows=p?d.batches.filter(b=>b.program===p.id):d.programs;
  const displayed=rows.filter(r=>match(r.name));
  const [size,limit]=useState(12),[cards,layout]=useState(false);
  if(b){
    const type=filter.startsWith('Modules.')?'Modules':types.includes(filter)?filter:types[0];
    return <>
      <div className="panel lm-banner"><Artwork cover={p.cover} art={p.art} mini/><div><b>{p.name}</b><small>Starts {label(b.start,true)} · {price(b.fee)} per learner</small></div>
        <div><small>Batch progress</small><Meter n={b.percent}/></div>
        <button className="btn" onClick={()=>open('builder',{step:'links'})}>{b.modules||1} linked · View modules<ChevronRight/></button>
        {ctx.previewBatch&&<button className="btn" onClick={()=>ctx.previewBatch(p,b)}><Eye/>Student view</button>}
        <button className="btn" onClick={()=>open('rename',{row:b,kind:'batch'})}><Pencil/>Edit batch</button>
      </div>
      <div className="lm-tabs">{types.map(t=><button aria-pressed={t===type} key={t} onClick={()=>go('Programs',p.id,b.id,t)}>{t==='Video library'?'Videos':t}</button>)}</div>
      {['Modules','Curriculum'].includes(type)?<Curriculum ctx={ctx}/>:<Directory key={type} ctx={ctx} type={type} fixed/>}
    </>;
  }
  return <>
    {p&&<div className="lm-tabs">{['Details','Batches','Modules','Learners','Brochure'].map(t=><button key={t} aria-pressed={t===(filter||'Details')} onClick={()=>go('Programs',p.id,'',t)}>{t}</button>)}</div>}
    {p&&filter==='Brochure'?<BrochurePanel key={p.brochure?.revision||p.id} ctx={ctx}/>:
    p&&filter==='Learners'?<Directory ctx={ctx} type="Learners" fixed/>:
    p&&filter==='Modules'?<ProgramModules ctx={ctx}/>:
    p&&(!filter||filter==='Details')?<div className="panel lm-details lm-program-info">
      <div className="lm-program-cover">
        <Artwork art={p.art} cover={p.cover}/>
        <button className="btn" onClick={()=>go('Programs',p.id,'','Brochure')}><FileText/>
          {p.brochure?'Brochure · '+(p.brochure.published?'Published':'Draft'):'Upload brochure'}<ChevronRight/></button>
      </div>
      <div className="lm-stack"><h2>{p.name}</h2>
        <Overview program={p}/>
        {!p.description&&!Object.values(p.info||{}).some(Boolean)&&<p>Add a description, duration, language and learning outcomes in Edit program.</p>}
        <div className="row lm-wrap">
          <button className="btn primary" onClick={()=>go('Programs',p.id,'','Batches')}>View batches ({rows.length})<ChevronRight/></button>
          <button className="btn" onClick={()=>open('rename',{row:p,kind:'program'})}><Pencil/>Edit program</button>
          <button className="btn lm-danger" onClick={()=>open('deleteProgram',{row:p})}><Trash2/>Delete program</button>
        </div>
      </div>
    </div>:<>
    <div className="lm-filters">
      <label className="row search"><Search size={15}/><input aria-label="Filter by name" placeholder={p?'Find a batch':'Find a program'} value={q} onChange={e=>search(e.target.value)}/></label>
      <small>{displayed.length} {p?(displayed.length===1?'batch':'batches'):(displayed.length===1?'program':'programs')}</small>
      {!p&&<button className="btn" onClick={()=>layout(!cards)}>{cards?'List view':'Card view'}</button>}
      {p&&<button className="btn" onClick={()=>open('rename',{row:p,kind:'program'})}><Pencil/>Edit program</button>}
      {p&&<button className="btn lm-danger" onClick={()=>open('deleteProgram',{row:p})}><Trash2/>Delete program</button>}
    </div>
    {p?<section className="panel lm-table">{displayed.slice(0,size).map(row=>
      <div className="lm-batchline" key={row.id}>
        <button className="lm-openbatch" onClick={()=>go('Programs',p.id,row.id,'Learners')}>
          <Artwork cover={p.cover} art={p.art} mini/><span><b>{row.name}</b><small>{label(row.start,true)}{row.tutor?' · '+row.tutor:''}</small></span>
          <span className="row"><Users size={15}/>{row.learners} enrolled</span><span className="row"><Video size={15}/>{row.videos+' videos'}</span><Meter n={row.percent}/><ChevronRight size={17}/>
        </button>
        <button className="icon" title={'Edit '+row.name} onClick={()=>open('rename',{row,kind:'batch'})}><Pencil/></button>
      </div>)}</section>:!cards?<section className="panel lm-catalog">
      <div className="lm-catalog-row"><span>Program</span><span>Status</span><span>Batches</span><span>Enrolments</span><span/></div>
      {displayed.slice(0,size).map(row=>{
        const groups=d.batches.filter(b=>b.program===row.id);
        const live=total(groups,'required')>0;
        return <button key={row.id} className="lm-catalog-row" onClick={()=>go('Programs',row.id)}>
          <span className="row"><Artwork cover={row.cover} art={row.art} mini/><b>{row.name}</b></span>
          <span><span className={'lm-tag '+(live?'complete':'idle')}>{live?'Published':'In setup'}</span></span>
          <span>{groups.length}</span><span>{total(groups,'learners')}</span><ChevronRight size={15}/>
        </button>;
      })}
    </section>:<div className="lm-cards">{displayed.slice(0,size).map(row=><ProgramCard key={row.id} program={row} d={d} go={go}/>)}</div>}
    {!displayed.length&&<Empty>{q?'No results. Try another name.':p?'Create a batch to enrol learners and add videos.':'Create your first program to get started.'}
      {!q&&<button className="btn" onClick={()=>open(p?'batch':'program')}><Plus/>{p?'New batch':'New program'}</button>}</Empty>}
    {displayed.length>size&&<button className="btn lm-more" onClick={()=>limit(size+12)}>Show more <ChevronDown/></button>}</>}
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
  const payments=type==='Payments';
  const reset=()=>{input('');query('');skip(0);change(cert?'ready':'');if(!fixed){programSet('');batchSet('')}};
  const list=cert?['ready','issued']:members?['','active','idle','complete']:['','published','draft'];
  return <>
    {payments&&<div className="lm-fees panel">
      <div><small>Total fees</small><b>{price(d.fees.expected)}</b></div>
      <div><small>Collected</small><b>{price(d.fees.collected)}</b></div>
      <div><small>Outstanding</small><b>{price(d.fees.expected-d.fees.collected)}</b></div>
      <div><small>Workspace wallet</small><b>{price(d.creditPaise)}</b>{ctx.wallet&&<button className="link" onClick={ctx.wallet}>Manage wallet</button>}</div>
    </div>}
    <div className="lm-filters">
      <label className="row search"><Search size={15}/><input maxLength={100} value={q} aria-label={'Search '+type} placeholder={members?'Name or email':'Search by title'} onChange={e=>input(e.target.value)}/></label>
      {!fixed&&<SelectBatch {...{d,program,batch}} onProgram={v=>{programSet(v);skip(0)}} onBatch={v=>{batchSet(v);skip(0)}}/>}
      {!payments&&<select aria-label="Status" value={status} onChange={e=>{change(e.target.value);skip(0)}}>{list.map(o=><option key={o} value={o}>{options[o]||'All statuses'}</option>)}</select>}
      {kind==='video'&&<button className="btn" onClick={()=>open('builder',{step:'select',kind:'video',program,batch})}><Plus/>Add video</button>}
    </div>
    {cert&&<p className="lm-info">A learner qualifies after all published videos and assignments are complete. Open a learner to review their checklist.</p>}
    <section className="panel lm-table">
      {error?<Empty>{error}<button className="btn" onClick={ctx.refresh}>Retry</button></Empty>:!value?<div className="lm-skeleton" aria-label="Loading results" role="status"/>:
      !value.rows.length?<NextStep {...{ctx,type,program,batch,reset}} filtered={!!(term||offset||status&&(!cert||status!=='ready'))}/>:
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
    <thead><tr><th>Learner</th><th>Program & batch</th><th>{isProgress?'Last recorded':cert?'Issued on':'Enrolled on'}</th><th>{type==='Payments'?'Collected / fee':'Progress'}</th><th>{type==='Payments'?'Balance':cert?'Certificate':'Status'}</th><th/></tr></thead>
    <tbody>{rows.map(r=>{
      const b=d.batches.find(b=>b.id===r.batch);
      const pay=type==='Payments';
      const inspect=()=>open(pay?'payment':'detail',{id:r.id});
      const status=cert?(r.issued?'issued':'ready'):r.status;
      return <tr key={r.id} onClick={inspect}>
        <td><button className="row lm-person"><span className="avatar">{initials(r.name)}</span><span><b>{r.name}</b><small>{r.email}</small>
          {r.suspended&&<small>Access paused</small>}</span></button></td>
        <td><b>{programName(d,b?.program)}</b><small>{b?.name}</small></td>
        <td data-label={isProgress?'Last recorded':cert?'Issued':'Enrolled'}>{label(isProgress?r.last_seen:cert?r.issued:r.enrolled,true)}</td>
        {pay?<><td>{price(r.paid)} / {price(r.fee)}</td><td><span className={'lm-tag '+(r.paid<r.fee?'idle':'complete')}>{r.paid<r.fee?price(r.fee-r.paid):r.fee?'Paid':'Free'}</span></td></>:<><td><Meter n={percent(r)}/>{isProgress&&<small>{r.done} of {r.required} tasks</small>}</td>
        <td><span className={'lm-tag '+status}>{options[status]}</span>{type==='Learners'&&r.invited&&<small>Invite sent</small>}</td></>}
        <td><ChevronRight size={15}/></td>
      </tr>
    })}</tbody>
  </table></div>;
}
function Content({ctx,row:r,order}){
  const {d,open}=ctx,video=r.kind==='video';
  const I=video?Play:r.kind==='post'?MessagesSquare:FileText;
  return <div className="lm-content">
    <button className="row" onClick={()=>open('read',{row:r})}>
      <span className="lm-glyph"><I size={18}/></span>
      <span><b>{order?String(order).padStart(2,'0')+'  ·  ':''}{r.name}</b><small>{order?r.filename||r.url||r.body||(video?'Video session':r.kind):batchName(d,r.batch)}</small></span>
    </button>
    <small>{video&&r.seconds&&<><Clock3 size={12}/> {duration(r.seconds)} · </>}{r.due?'Due '+label(r.due,true):video?(r.bytes/1048576).toFixed(1)+' MB · '+label(r.created):label(r.created,true)}</small>
    {r.kind==='assignment'&&<button className="btn" onClick={()=>open('answers',{row:r})}>Submissions ({r.submissions||0})</button>}
    <span className={'lm-tag '+(r.published?'complete':'idle')}>{r.published?'Published':'Draft'}</span>
    <div className="row"><button className="icon" title="Edit" onClick={()=>open('rename',{row:r,kind:r.kind})}><Pencil/></button>
      <button className="icon" title={r.published?'Move to drafts':'Publish'} onClick={()=>open('publish',{row:r})}>{r.published?<EyeOff/>:<Eye/>}</button>
    </div>
  </div>;
}
