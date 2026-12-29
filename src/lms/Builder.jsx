import Transfer from './Transfer';
import TranscriptField from './TranscriptField';
import React,{useState,useEffect,useRef} from 'react';
import {ArrowUp,ArrowDown,ArrowRight,ChevronDown,ChevronRight,Check,ClipboardList,Copy,FileText,Headphones,Image,Layers,Library,Link2,Pencil,Play,Plus,Type,Upload,Video} from 'lucide-react';
import {batchName} from './common';
import {storageHint} from './Launch';

const kinds=[
  ['video','Video',Video,'.mp4,.webm'],['audio','Audio',Headphones,'.mp3'],['pdf','PDF',FileText,'.pdf'],
  ['youtube','YouTube',Play],['image','Image',Image,'.png,.jpg,.jpeg'],['text','Text',Type],
  ['link','Web link',Link2],['assignment','Assignment',ClipboardList],['reuse','Library',Library]
];
export const drawerTitles={importCourse:'Import from course',copyCourse:'Copy to course',links:'Linked modules',module:'Module details',week:'Add section',section:'Edit section',
  clone:'Clone section',material:'Add material',select:'Choose section',outline:'Edit curriculum'};
const openModule=(ctx,id)=>ctx.go('Programs',ctx.p.id,ctx.b.id,'Modules.'+id);
function runtime(items){
  const t=items.reduce((a,i)=>a+Number(i.seconds||0),0);
  const pad=n=>String(n).padStart(2,'0');
  return [Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(pad).join(':');
}
export function ModulePanel({ctx,data,Content}){
  const {b,filter,open}=ctx;
  const [moving,toggle]=useState(false),[busy,lock]=useState(false);
  const module=data.modules.find(m=>m.id===filter.split('.')[1])||data.modules[0];
  if(!module)return <button className="btn primary" onClick={()=>open('builder',{step:'module'})}>New module</button>;
  const weeks=data.weeks.filter(w=>w.module_id===module.id);
  const items=weeks.flatMap(w=>w.items);
  const edit=(step,w)=>open('builder',{step,module,row:w});
  async function move(w,target){
    lock(true);
    try{await ctx.client.save({op:'move',batch:b.id,week:w.id,with:target.id});await ctx.refresh()}
    catch(e){ctx.notify(e.message)}finally{lock(false)}
  }
  return <section className="lm-plan">
    <div className="between lm-wrap lm-builderbar">
      <div>
        <div className="row"><button className="row lm-module-title" onClick={()=>edit('links')}><Layers size={19}/>{module.name}<ChevronDown size={16}/></button>
          <button className="icon" title="Rename module" onClick={()=>edit('module')}><Pencil/></button></div>
        <small>{weeks.length} sections · {items.length} materials · {runtime(items)}</small>
      </div>
      <div className="row lm-wrap">
        <button className="btn" onClick={()=>open('builder',{step:'importCourse',module})}><Library/>Import from course</button>
        {!!items.length&&<button className="btn" onClick={()=>open('builder',{step:'copyCourse',module,weeks})}><Copy/>Copy to course</button>}
        {weeks.length>1&&<button className="btn" onClick={()=>toggle(!moving)}>{moving?'Done':'Rearrange sections'}</button>}
        <button className="btn primary" onClick={()=>edit('week')}><Plus/>Add section</button>
      </div>
    </div>
    {!weeks.length&&<div className="lm-next panel"><span className="lm-glyph"><Layers/></span><h2>Plan your first section</h2>
      <p>Give it a name like Week 1 or Foundations. Then add the lessons and resources your class needs.</p>
      <button className="btn" onClick={()=>edit('week')}><Plus/>Create first section</button></div>}
    {weeks.map((w,i)=><div className="lm-unit" key={w.id}>
      <div className="between lm-wrap">
        <div className="row"><span className="lm-index">{String(i+1).padStart(2,'0')}</span><div><h2>{w.name}</h2>
          <small>{w.items.length} materials · {runtime(w.items)}</small></div></div>
        {moving?<div className="row">
          <button className="btn" disabled={busy||!i} onClick={()=>move(w,weeks[i-1])}><ArrowUp/>Up</button>
          <button className="btn" disabled={busy||i===weeks.length-1} onClick={()=>move(w,weeks[i+1])}><ArrowDown/>Down</button>
        </div>:<div className="row">
          <button className="icon" title="Edit section" onClick={()=>edit('section',w)}><Pencil/></button>
          <button className="icon" title="Clone section" onClick={()=>edit('clone',w)}><Copy/></button>
          <button className="btn lm-material-btn" onClick={()=>edit('material',w)}><Plus/>Add material</button>
        </div>}
      </div>
      {!moving&&<>
        {w.description&&<p>{w.description}</p>}
        <div className="lm-tracks">
          {w.items.map((r,j)=><Content key={r.id} row={r} ctx={ctx} order={j+1}/>)}
          {!w.items.length&&<button className="lm-blank" onClick={()=>edit('material',w)}>No materials yet · Choose a material type <ArrowRight size={14}/></button>}
        </div>
      </>}
    </div>)}
  </section>;
}

export function Builder({ctx,busy,lock}){
  const {modal:m,client,d,close,open,notify}=ctx;
  const {step,row,module}=m;
  const [name,title]=useState(step==='module'?module?.name||'':step==='clone'?row.name.slice(0,72)+' copy':step==='section'?row.name:'');
  const [kind,select]=useState(m.kind||'video'),[form,advance]=useState(false);
  const [error,fail]=useState(''),[file,setFile]=useState(null),[progress,meter]=useState(0),ctl=useRef();
  const [source,choose]=useState(''),[data,setData]=useState(null);
  const [batch,pick]=useState(m.batch||'');
  const [q,search]=useState(''),[offset,page]=useState(0);
  const [library,results]=useState(null);
  const [,label,Icon,accept]=kinds.find(k=>k[0]===kind);
  useEffect(()=>()=>ctl.current?.abort(),[]);
  useEffect(()=>{
    if(!batch||!['links','select'].includes(step))return;
    const c=new AbortController();
    setData(null);fail('');
    client.curriculum(batch,c.signal).then(r=>{if(!c.signal.aborted)setData(r)}).catch(e=>{if(!c.signal.aborted)fail(e.message)});
    return ()=>c.abort();
  },[batch,step]);
  useEffect(()=>{
    if(!form||kind!=='reuse')return;
    const c=new AbortController();
    const t=setTimeout(()=>client.list({kind:'video',q,offset},c.signal).then(r=>{if(!c.signal.aborted)results(r)})
      .catch(e=>{if(!c.signal.aborted)fail(e.message)}),180);
    return ()=>{c.abort();clearTimeout(t)};
  },[kind,form,q,offset]);
  function attach(f){
    if(!f)return;
    fail('');setFile(null);
    const suffix='.'+f.name.split('.').pop().toLowerCase();
    if(!accept.split(',').includes(suffix)||f.size<12)return fail('Choose a valid '+accept+' file.');
    if(f.size>(d.storage?.max??1073741824))return fail('File exceeds your available storage.');
    setFile(f);
  }
  async function save(e){
    e.preventDefault();
    if(busy)return;
    fail('');
    if(step==='material'&&!form){advance(true);return}
    const {transcript,...values}=Object.fromEntries(new FormData(e.currentTarget));
    const x={...values,batch,program:m.program||d.batches.find(b=>b.id===batch)?.program,op:step,name:name.trim()};
    if(step==='week')x.module=module.id;
    if(step==='module')x.id=module?.id;
    if(step==='section')Object.assign(x,{op:'rename',type:'week',id:row.id});
    if(step==='clone')x.week=row.id;
    if(step==='material'){
      if(accept&&!file)return fail('Select a file to continue.');
      if(kind==='reuse'&&!source)return fail('Choose a video.');
      if(values.url){
        let url;
        try{url=new URL(values.url)}catch{return fail('Use a valid HTTPS link.')}
        if(url.protocol!=='https:'||url.username||url.password)return fail('Use a valid HTTPS link.');
        if(kind==='youtube'&&!['www.youtube.com','youtube.com','m.youtube.com','youtu.be'].includes(url.hostname))return fail('Use a YouTube link.');
      }
      Object.assign(x,{op:kind,week:row.id,published:values.publish==='on',source});
    }
    lock(true);meter(0);ctl.current=new AbortController();
    try{
      if(file&&['video','audio'].includes(kind))x.seconds=await inspect(file,kind,ctl.current.signal);
      const r=await client.save(x,file,meter,ctl.current.signal);
      if(kind==='video'&&transcript?.trim()){
        try{await client.setTranscript(r.id,transcript)}catch(e){
          await ctx.refresh();close();
          notify('Video saved. Add the transcript in Edit video. '+e.message);return;
        }
      }
      await ctx.refresh();close();
      if(step==='module')openModule(ctx,r.id);
      else if(step==='material'&&module&&ctx.b)openModule(ctx,module.id);
      notify(step==='clone'?'Section copied as drafts':kind==='reuse'?'Library video added as draft':'Changes saved');
    }catch(e){fail(e.message)}finally{lock(false)}
  }
  if(['importCourse','copyCourse'].includes(step))return <Transfer {...{ctx,busy,lock}}/>;
  if(step==='links'||step==='select'){
    const links=step==='links',b=d.batches.find(b=>b.id===batch);
    return <div className="lm-stack">
      {!links&&<label>Batch<select value={batch} disabled={!!ctx.b} onChange={e=>{setData(null);pick(e.target.value)}}><option value="">Select a batch</option>
        {d.batches.filter(b=>!m.program||b.program===m.program).map(b=><option key={b.id} value={b.id}>{batchName(d,b.id)}</option>)}</select></label>}
      {error&&<p role="alert">{error}</p>}
      {data?.modules.map(mod=><div key={mod.id} className="lm-stack">
        <button className="between lm-pickrow" onClick={()=>ctx.go('Programs',b.program,b.id,'Modules.'+mod.id)}>
          <Layers size={17}/><b>{mod.name}</b><small>View</small><ChevronRight size={16}/></button>
        {!links&&data.weeks.filter(w=>w.module_id===mod.id).map(w=><button key={w.id} className="between lm-pickrow"
          onClick={()=>open('builder',{step:'material',batch,program:b.program,kind:m.kind,module:mod,row:w,id:w.id})}>{w.name}<Plus size={16}/></button>)}
      </div>)}
      {!links&&data&&!data.weeks.length&&<p>Open the module above to create your first section.</p>}
      {links&&<button className="btn primary" onClick={()=>open('builder',{step:'module',id:'new'})}><Plus/>New module</button>}
      {!d.batches.length&&<button className="btn" onClick={()=>ctx.go('Programs')}>Set up a batch</button>}
    </div>;
  }
  const material=step==='material';
  return <form onSubmit={save}>
    <fieldset disabled={busy}>
      <p className="lm-path">{[batchName(d,batch),module?.name,material&&row.name].filter(Boolean).join('  /  ')}</p>
      {material&&!form?<><h2>Choose a material type</h2><div className="lm-kindgrid">
        {kinds.map(([id,text,I])=><button key={id} type="button" aria-pressed={kind===id} onClick={()=>select(id)}>
          <I size={21}/>{text}{kind===id&&<Check size={13}/>}</button>)}
      </div></>:<>
        {material&&<div className="between"><span className="row"><Icon size={18}/>{label}</span><button type="button" className="link" onClick={()=>{advance(false);fail('');setFile(null);choose('')}}>Change type</button></div>}
        {step==='outline'?<label>What will learners study?<textarea name="body" defaultValue={m.body} rows={15} maxLength={10000} placeholder={'Week 1 — Foundations\nWeek 2 — Hands-on project'}/></label>:
        <label>{material?'Material name':step==='module'?'Module name':'Section name'}
          <input required value={name} onChange={e=>title(e.target.value)} maxLength={material?100:80} placeholder={material?'Session 5':step==='module'?'AI Foundations':'Week 2'}/></label>}
        {['week','section'].includes(step)&&<label>Short description<textarea name="description" rows={3} maxLength={250} defaultValue={row?.description}/></label>}
        {step==='clone'&&<p>The new section will have draft copies of the materials. Learner progress stays in the original section.</p>}
        {material&&kind!=='reuse'&&<label>{kind==='text'?'Lesson text':kind==='assignment'?'Instructions':'Description (optional)'}
          <textarea rows={kind==='text'?9:3} name="body" required={['text','assignment'].includes(kind)} maxLength={kind==='text'?10000:kind==='assignment'?3000:600}/></label>}
        {material&&accept&&<>
          <label className="lm-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy)attach(e.dataTransfer.files[0])}}>
            <Upload/><b>{file?file.name:'Choose file or drop here'}</b><small>{file?(file.size/1048576).toFixed(2)+' MB':accept.replaceAll(',',' · ')}</small>
            <input type="file" accept={accept} onChange={e=>attach(e.target.files[0])}/></label>
          <small>{storageHint(d.storage).replace('MP4 or WebM · ','')}</small>
          {kind==='video'&&client.sample&&<button type="button" className="btn" onClick={()=>attach(client.sample())}>Use 2-minute sample</button>}
          {kind==='video'&&<button className="link" type="button" onClick={()=>{setFile(null);select('reuse')}}><Library/>Choose from library</button>}
        </>}
        {material&&kind==='video'&&<TranscriptField client={client}/>}
        {material&&kind==='reuse'&&<>
          <input placeholder="Find a library video" value={q} maxLength={100} onChange={e=>{search(e.target.value);page(0)}}/>
          {library?.rows.map(v=><button type="button" className="between lm-pickrow" key={v.id} aria-pressed={source===v.id} onClick={()=>{choose(v.id);if(!name)title(v.name)}}>
            {v.name}<small>{batchName(d,v.batch)}</small></button>)}
          {library&&!library.total&&<p>No matching videos.</p>}
          <div className="between"><button type="button" disabled={!offset} onClick={()=>page(offset-20)}>Previous</button><button type="button" disabled={!library||offset+20>=library.total} onClick={()=>page(offset+20)}>Next</button></div>
          <small>Saved as a draft so you can review it before publishing.</small>
        </>}
        {material&&['link','youtube'].includes(kind)&&<label>HTTPS link<input name="url" type="url" required maxLength={1500} placeholder="https://"/></label>}
        {material&&kind==='assignment'&&<label>Due date<input type="date" required name="due"/></label>}
        {material&&kind!=='reuse'&&<label className="row"><input type="checkbox" name="publish" defaultChecked/>Publish to this batch</label>}
      </>}
    </fieldset>
    {busy&&file&&<progress value={progress} max="100"/>}
    {error&&<p role="alert" className="lm-error">{error}</p>}
    <div className="lm-actions">
      <button className="btn" type="button" disabled={busy&&!file} onClick={()=>busy?ctl.current.abort():close()}>Cancel</button>
      <button className="btn primary" disabled={busy}>{busy?'Saving…':material?form?'Add material':'Continue':step==='week'?'Add section':'Save changes'}<ArrowRight/></button>
    </div>
  </form>;
}

function inspect(file,kind,signal){
  return new Promise((resolve,reject)=>{
    const player=document.createElement(kind),url=URL.createObjectURL(file);
    const timeout=setTimeout(()=>done(false),15000);
    const abort=()=>done(false);
    function done(ok){
      clearTimeout(timeout);signal.removeEventListener('abort',abort);URL.revokeObjectURL(url);
      if(ok)resolve(Number.isFinite(player.duration)?Math.round(player.duration):0);
      else reject(Error(signal.aborted?'Upload cancelled.':'Cannot play this file. Check its format.'));
    }
    signal.addEventListener('abort',abort,{once:true});
    player.preload='metadata';player.onloadedmetadata=()=>done(true);player.onerror=abort;player.src=url;
  });
}
