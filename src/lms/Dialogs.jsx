import React,{useEffect,useRef,useState} from 'react';
import {Upload,X,ArrowUp,FileCheck2,ArrowRight,Search,Printer,PlayCircle,ClipboardList,Award,ChevronRight} from 'lucide-react';
import {AIOrbAvatar} from '../components/ui/ai-orb-avatar';
import {label,percent,guide,programName,batchName} from './common';
import {Artwork} from './Visuals';
import {SelectBatch,useFetch,Meter,Empty} from './Lists';

import {storageHint} from './Launch';
import {Invite,Manage,Payment,FeeInput,WeekField,thumbnail} from './Controls';

const titles={answers:'Assignment submissions',week:'Add week',mail:'Email invitations',payment:'Learner payments',trash:'Delete program?',bin:'Trash',program:'New program',batch:'New batch',video:'Upload video',member:'Enrol learner',assignment:'New assignment',post:'New post',detail:'Learner progress',search:'Search LMS',certificate:'Certificate',service:'Membership'};
const submit={week:'Add week',program:'Create program',batch:'Create batch',member:'Enrol learner',assignment:'Publish assignment',post:'Publish post',video:'Upload video',rename:'Save changes',service:'Contact us'};
export function Overlay({ctx}){
  const {modal:m,close,d,go}=ctx,{type,row,kind}=m;
  const ref=useRef(),[busy,lock]=useState(false);
  useEffect(()=>{
    const el=ref.current;el.showModal();
    return ()=>el.close();
  },[]);
  const title=type==='video'&&m.week?'Add session':type==='read'?row.name:type==='rename'?(['batch','program','video','assignment'].includes(kind)?'Edit '+kind:'Rename '+kind):type==='publish'?(row.published?'Move to drafts?':'Publish now?'):titles[type];
  return <dialog className={'lm-dialog lm-modal-'+type} aria-label={title} ref={ref}
    onClick={e=>{if(e.target===ref.current&&!busy)close()}}
    onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <section>
      <div className="lm-dialoghead between"><h2>{title}</h2><button className="icon" disabled={busy} onClick={close} aria-label="Close"><X/></button></div>
      <div className="lm-inner">
        {['trash','bin','mail'].includes(type)?<Manage ctx={ctx} busy={busy} lock={lock}/>:
          type==='answers'?<Answers ctx={ctx}/>:type==='payment'?<Payment ctx={ctx} busy={busy} lock={lock}/>:
          type==='read'?<Read ctx={ctx}/>:type==='search'?<Finder ctx={ctx}/>:type==='detail'?<Detail ctx={ctx} lock={lock} busy={busy}/>:type==='certificate'?<Certificate ctx={ctx}/>:
          !d.batches.length&&['assignment','video','member','post'].includes(type)?
          <Empty>Set up a program and batch first.<button className="btn primary" onClick={()=>go('Programs')}>Go to programs</button></Empty>:
          <Edit ctx={ctx} busy={busy} lock={lock}/>}
      </div>
    </section>
  </dialog>;
}
function Edit({ctx,busy,lock}){
  const {modal:m,close,d,go,client,refresh,notify,contact}=ctx,{type,row,kind}=m;
  const [program,pick]=useState(m.program||''),[batch,setBatch]=useState(m.batch||'');
  const [art,choose]=useState(d.programs.length%6),[error,fail]=useState('');
  const [file,attach]=useState(null),[progress,meter]=useState(0),[title,name]=useState(row?.name||'');
  const [cover,setCover]=useState(),[seconds,length]=useState(0),[processing,work]=useState(false);
  const [published,release]=useState(true),ctl=useRef(null);
  useEffect(()=>()=>ctl.current?.abort(),[]);
  useEffect(()=>{if(m.file)accept(m.file)},[m.file]);
  async function pickCover(file){
    if(!file)return;
    fail('');work(true);
    try{setCover(await thumbnail(file))}catch(e){fail(e.message)}finally{work(false)}
  }
  async function accept(f){
    if(!f)return;
    if(d.storage&&f.size>d.storage.max){fail(storageHint(d.storage));return}
    if(!/\.(mp4|webm)$/i.test(f.name)||!f.size||f.size>1073741824){fail('Select a non-empty MP4 or WebM file up to 1 GB.');return}
    fail('');attach(null);work(true);
    const url=URL.createObjectURL(f);
    try{
      const video=document.createElement('video');
      video.preload='metadata';
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Unable to read video. Try H.264 MP4.')),12000);
        video.onloadedmetadata=()=>{clearTimeout(timer);resolve()};
        video.onerror=()=>{clearTimeout(timer);reject(Error('Use a playable MP4 or WebM video.'))};
        video.src=url;
      });
      length(Number.isFinite(video.duration)?Math.round(video.duration):0);attach(f);
    }catch(e){fail(e.message);return}finally{URL.revokeObjectURL(url);work(false)}
    if(!title)name(f.name.replace(/\.[^.]+$/,'').slice(0,100));
  }
  const isBatch=type==='batch'||kind==='batch',needsBatch=['assignment','video','member','post'].includes(type);
  async function send(e){
    e.preventDefault();if(busy)return;
    fail('');
    if(type==='video'&&!file){fail('Choose a video before uploading.');return}
    const fields=Object.fromEntries(new FormData(e.currentTarget));
    const x={...fields,op:type,program,batch,art,name:title.trim(),id:row?.id,type:kind,published:type==='publish'?!row.published:published};
    if(fields.fee!==undefined)x.fee=Math.round(Number(fields.fee)*100);
    if(cover!==undefined)x.cover=cover;
    if(type==='video')x.seconds=seconds;
    if(type!=='service'&&!x.name){fail('Enter a name or title.');return}
    lock(true);meter(0);ctl.current=new AbortController();
    try{
      if(type==='service'){await contact(m.name,fields.body);notify('Enquiry sent');close();return}
      const r=await client.save(x,file,meter,ctl.current.signal);
      let mail='';
      if(type==='member'&&fields.invite){
        try{
          const sent=await client.invite(r.id,crypto.randomUUID());
          mail=sent.demo?' · Preview only, no email sent':' · Invite sent';
        }catch(e){
          await refresh();ctx.open('detail',{id:r.id,mailError:e.message});
          notify('Learner enrolled · Email failed');return;
        }
      }
      await refresh();
      close();
      if(type==='program')go('Programs',r.id);
      else if(type==='batch')go('Programs',program,r.id);
      else if(type==='week')go('Programs',program,batch,'Curriculum');
      else if(needsBatch){
        const section={assignment:'Assignments',video:'Video library',member:'Learners',post:'Community'}[type];
        if(ctx.page==='Programs'&&ctx.b)go('Programs',program,batch,['assignment','video'].includes(type)&&(!ctx.filter||ctx.filter==='Curriculum')?'Curriculum':section);
        else go(section,program,batch,type==='video'&&!published?'draft':'');
      }
      notify(({week:'Week added',video:published?'Video published':'Video saved as draft',member:'Learner enrolled'+mail,assignment:'Assignment published',post:'Post published',program:'Program created',batch:'Batch created'})[type]||'Changes saved');
    }catch(e){fail(e.message)}
    finally{lock(false)}
  }
  return <form onSubmit={send}>
    <fieldset disabled={busy||processing}>
      {needsBatch&&<div className="lm-fields"><span>Program and batch</span>
        <SelectBatch d={d} program={program} batch={batch} onProgram={pick} onBatch={setBatch} required/>
        {program&&!d.batches.some(b=>b.program===program)&&<button className="link" type="button" onClick={()=>ctx.open('batch',{program})}>Create the first batch <ArrowRight/></button>}
      </div>}
      {batch&&['video','assignment'].includes(type)&&<WeekField key={batch} client={client} batch={batch} week={m.week}/>}
      {type==='rename'&&['video','assignment'].includes(kind)&&<>
        <WeekField client={client} batch={row.batch} week={row.week_id}/>
        <label>{kind==='video'?'Session overview':'Instructions'}<textarea name="body" rows={3} required={kind==='assignment'} defaultValue={row.body} maxLength={kind==='video'?600:3000}/></label>
      </>}
      {type==='batch'&&<p>{programName(d,program)}</p>}
      {type==='video'&&<label className="lm-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy&&!processing)accept(e.dataTransfer.files[0])}}>
        <Upload size={24}/><b>{file?file.name:'Drop your video here or browse'}</b><small>{file?(file.size/1048576).toFixed(1)+' MB · Click to replace':storageHint(d.storage)}</small>
        <input type="file" accept=".mp4,.webm" aria-label="Video file" onChange={e=>accept(e.target.files[0])}/>
      </label>}
      {type==='service'?<p>Ask about {m.name} access for your workspace.</p>:type==='publish'?
        <p>“{title}” {row.published?'will be hidden from this batch. Existing progress is retained.':'will be visible to this batch.'}</p>:
        <label>{type==='week'||kind==='week'?'Week title':isBatch?'Batch name':type==='member'?'Full name':type==='program'?'Program name':'Title'}<input required value={title} onChange={e=>name(e.target.value)} maxLength={isBatch?55:type==='member'?70:type==='program'||kind==='program'?65:100} placeholder={type==='week'?'Foundations of AI':isBatch?'December batch':type==='program'?'Artificial Intelligence':'Enter a '+(type==='member'?'name':'title')}/></label>}
      {(type==='program'||kind==='program')&&<>
        <label className="lm-drop">
          {(cover===undefined?row?.cover:cover)&&<img className="lm-cover" alt="Program cover" src={cover||row.cover}/>}
          <Upload size={18}/>{processing?'Preparing image…':'Upload program cover'}<small>JPG, PNG or WebP · Up to 8 MB</small>
          <input type="file" aria-label="Program cover" accept="image/jpeg,image/webp,image/png" onChange={e=>pickCover(e.target.files[0])}/>
        </label>
        {(cover||row?.cover)&&<button className="link" type="button" onClick={()=>setCover(null)}>Use default artwork</button>}
      </>}
      {type==='program'&&!cover&&<div className="lm-fields"><span>Or choose artwork</span>
        {Array.from({length:6},(_,i)=><button type="button" aria-label={'Cover '+(i+1)} aria-pressed={art===i} key={i} onClick={()=>choose(i)}><Artwork art={i}/></button>)}</div>}
      {isBatch&&<><label>Start date<input name="start" type="date" required defaultValue={row?.start||d.today}/></label><label>Instructor (optional)<input name="tutor" defaultValue={row?.tutor} maxLength={60}/></label></>}
      {isBatch&&<><FeeInput label="Default fee per learner" value={row?.fee}/><small>Applies to new enrolments only.</small></>}
      {type==='member'&&<><label>Email address<input type="email" name="email" maxLength={190} required/></label><label>Enrolment date<input name="enrolled" type="date" max={d.today} defaultValue={d.today} required/></label><FeeInput key={batch} label="Agreed fee" value={d.batches.find(b=>b.id===batch)?.fee}/>
        <label className="row"><input type="checkbox" name="invite" defaultChecked={false}/>Email a student portal invitation</label>
        <small>{ctx.preview?'Simulated in this preview.':d.mail.sender==='gmail'?'Sent via Gmail.':'Uses one mail credit.'} Sign in with the enrolled Google email.</small></>}
      {['assignment','post','service'].includes(type)&&<label>{type==='assignment'?'Instructions':'Message'}<textarea name="body" rows={4} required maxLength={type==='service'?500:3000}/></label>}
      {type==='assignment'&&<label>Due date<input type="date" name="due" required/></label>}
      {type==='video'&&<label>Session overview<textarea name="body" rows={2} maxLength={600} placeholder="What will learners practise in this session?"/></label>}
      {type==='video'&&<label className="row"><input type="checkbox" checked={published} onChange={e=>release(e.target.checked)}/>Publish to this batch after upload</label>}
    </fieldset>
    {busy&&file&&<div role="status">Uploading… {progress}%<progress value={progress} max="100"/></div>}
    {error&&<p className="lm-error" role="alert">{error}</p>}
    <div className="lm-actions">
      <button type="button" className="btn" disabled={busy&&!file} onClick={()=>busy?ctl.current.abort():close()}>Cancel</button>
      <button className="btn primary" disabled={busy||processing}>{processing?'Reading file…':busy?'Saving…':type==='publish'?(row.published?'Move to drafts':'Publish'):submit[type]}</button>
    </div>
  </form>;
}
function Read({ctx}){
  const {client,d,modal:{row:r}}=ctx;
  const [src,set]=useState(''),[error,fail]=useState('');
  useEffect(()=>{
    if(r.kind!=='video')return;
    let active=true,url;
    Promise.resolve(client.media(r.id)).then(u=>{
      if(!active){if(u.startsWith('blob:'))URL.revokeObjectURL(u);return}
      url=u;set(u);
    }).catch(e=>fail(e.message));
    return ()=>{active=false;if(url?.startsWith('blob:'))URL.revokeObjectURL(url)};
  },[r.id]);
  return <div className="lm-stack"><p>{batchName(d,r.batch)}{r.due?' · Due '+label(r.due,true):''}</p>
    {src&&<video controls autoPlay playsInline src={src} onError={()=>fail('Could not play this file. Try H.264 MP4, or check media access.')}/>}
    {error&&<p role="alert">{error}</p>}
    {r.body&&<div className="lm-text">{r.body}</div>}
  </div>;
}
function Answers({ctx}){
  const {row}=ctx.modal;
  const {value,error}=useFetch(signal=>ctx.client.answers(row.id,signal),[row.id]);
  if(!value)return <Empty>{error||'Loading submissions…'}</Empty>;
  return <div className="lm-stack"><h2>{row.name}</h2>
    {!value.answers.length&&<p>Submitted answers will appear here for review.</p>}
    {value.answers.map(r=><button className="between lm-check" key={r.id} onClick={()=>ctx.open('detail',{id:r.id})}>
      <b>{r.name}</b><small>{r.logged?'Approved':'Review'} · {label(r.submitted)}</small><ChevronRight size={15}/>
    </button>)}
  </div>;
}
function Detail({ctx,lock,busy}){
  const {client,modal:{id},d,notify,refresh,open}=ctx;
  const [rev,update]=useState(0),[msg,fail]=useState('');
  const {value,error}=useFetch(signal=>client.details(id,signal),[rev,id]);
  if(!value)return <Empty>{error||'Loading progress…'}</Empty>;
  const {row,items}=value;
  async function record(item,checked){
    lock(true);fail('');
    try{
      const res=await client.save(item?{op:'credit',member:id,item,checked}:{op:'issue',member:id});
      update(n=>n+1);
      await refresh();
      if(!item){notify('Certificate issued');open('certificate',{row:{...row,certificate:res.id,issued:new Date().toISOString()}})}
    }catch(e){fail(e.message)}finally{lock(false)}
  }
  return <div className="lm-stack">
    <div><h2>{row.name}</h2><p>{row.email}</p></div>
    <div>{batchName(d,row.batch)}<p>Enrolled {label(row.enrolled,true)} · Last recorded {label(row.last_seen,true)}</p></div>
    <Invite ctx={ctx} row={row} lock={lock} busy={busy} onSent={()=>update(n=>n+1)}/>
    <div className="between"><b>{row.done} of {row.required} complete</b><Meter n={percent(row)}/></div>
    <p>Tick a lesson after verifying completion or an assignment after approving the work. Each change is saved immediately.</p>
    {!items.length&&<Empty>No published tasks in this batch yet.</Empty>}
    <div>{items.map(item=><label className="lm-check row" key={item.id}>
      <input type="checkbox" checked={!!item.logged} disabled={busy||!!(row.issued&&item.logged)} onChange={e=>record(item.id,e.target.checked)}/>
      {item.kind==='video'?<PlayCircle size={16}/>:<ClipboardList size={16}/>}<span>{item.name}{item.answer&&<span className="lm-response">{item.answer}</span>}</span><small>{item.logged&&label(item.logged)}</small>
    </label>)}</div>
    {msg&&<p className="lm-error">{msg}</p>}
    {row.issued?<button className="btn" onClick={()=>open('certificate',{row})}><Award/>View certificate</button>:
      <button className="btn primary" disabled={busy||!row.required||row.done!==row.required} onClick={()=>record()}><FileCheck2/>Issue certificate</button>}
  </div>;
}
function Certificate({ctx:{modal:{row},d}}){
  return <div className="lm-stack">
    <div className="lm-paper"><Award size={40}/><small>Certificate of completion</small>
    <h1>{row.name}</h1><p>has successfully completed</p><b>{batchName(d,row.batch)}</b>
    <small>{label(row.issued,true)}</small><small>{row.certificate}</small></div>
    <button className="btn primary" onClick={()=>window.print()}><Printer/>Print / Save PDF</button>
  </div>;
}
function Finder({ctx:{client,d,go,open}}){
  const [q,search]=useState(''),[term,filter]=useState('');
  useEffect(()=>{const t=setTimeout(()=>filter(q.trim()),190);return ()=>clearTimeout(t)},[q]);
  const {value,error}=useFetch(signal=>term?client.list({kind:'member',q:term},signal):{rows:[]},[term]);
  const results=[...d.programs.map(p=>[p.name,()=>go('Programs',p.id)]),...d.batches.map(b=>[batchName(d,b.id),()=>go('Programs',b.program,b.id)])].filter(([n])=>n.toLowerCase().includes(q.trim().toLowerCase())).slice(0,6);
  return <div className="lm-stack"><label className="row search"><Search size={16}/><input maxLength={100} autoFocus placeholder="Programs, batches or learners…" value={q} onChange={e=>search(e.target.value)}/></label>
    {results.map(([n,run],i)=><button className="between" key={i} onClick={run}>{n}<ChevronRight size={16}/></button>)}
    {error&&<p>{error}</p>}{value&&!value.rows.length&&!results.length&&<p>No matches</p>}
    {value?.rows.slice(0,6).map(m=><button key={m.id} className="between" onClick={()=>open('detail',{id:m.id})}>{m.name} · {batchName(d,m.batch)}<ChevronRight size={16}/></button>)}
  </div>;
}
export function Assistant({ctx:{d,go,client},close}){
  const [text,set]=useState(''),[messages,add]=useState([]),[busy,wait]=useState(false);
  const scroll=useRef();
  useEffect(()=>{scroll.current.scrollTop=scroll.current.scrollHeight},[messages,busy]);
  async function ask(raw){
    const q=raw.trim();if(!q||busy)return;
    set('');wait(true);add(prev=>prev.concat({q}));
    const [fallback,target,status]=guide(q,d);
    let answer=fallback,local=true;
    if(client.ask&&target){
      try{const result=await client.ask(q);if(result.answer){answer=result.answer;local=false}}catch{}
    }
    add(prev=>prev.concat({answer,target,status,local}));wait(false);
  }
  return <section className="panel lm-chat" aria-label="LMS AI">
    <div className="between"><h2><AIOrbAvatar size="sm" thinking={busy}/> LMS AI</h2><button className="icon" aria-label="Close assistant" onClick={close}><X/></button></div>
    <div ref={scroll} aria-live="polite">
      {!messages.length&&<><h1>How can I help?</h1><p>Ask about this LMS workspace. Keep personal details out of your questions.</p>
        {['Which learners need attention?','How do I upload a video?','How many certificates are ready?'].map(q=><button className="between" key={q} onClick={()=>ask(q)}>{q}<ArrowRight size={15}/></button>)}</>}
      {messages.map((m,i)=>m.q?<div className="lm-question" key={i}>{m.q}</div>:<div key={i} className="lm-answer"><small>{m.local?'Workspace guide':'LMS AI'}</small>{m.answer}{m.target&&<button className="link" onClick={()=>go(m.target,'','',m.status)}>Open {m.target}<ArrowRight/></button>}</div>)}
      {busy&&<p>Checking your LMS…</p>}
    </div>
    <form className="row" onSubmit={e=>{e.preventDefault();ask(text)}}><input aria-label="Your LMS question" placeholder="Ask about your LMS…" maxLength={400} value={text} onChange={e=>set(e.target.value)}/><button aria-label="Send" className="btn primary" disabled={!text.trim()||busy}><ArrowUp/></button></form>
  </section>;
}
