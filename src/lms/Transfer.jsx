import React,{useEffect,useState} from 'react';
import {ArrowRight,Copy} from 'lucide-react';
import {batchName} from './common';

export default function Transfer({ctx,busy,lock}){
  const {d,b,modal,client}=ctx;
  const inbound=modal.step==='importCourse';
  const [program,setProgram]=useState(''),[batch,setBatch]=useState('');
  const [module,setModule]=useState(''),[data,setData]=useState(null);
  const [selected,pick]=useState(new Set()),[publish,match]=useState(true),[error,fail]=useState('');
  useEffect(()=>{
    if(!batch)return;
    const controller=new AbortController();
    client.curriculum(batch,controller.signal).then(value=>{
      if(controller.signal.aborted)return;
      setData(value);setModule(value.modules[0]?.id||'');
    }).catch(e=>{if(!controller.signal.aborted)fail(e.message)});
    return ()=>controller.abort();
  },[batch,client]);
  function reset(next){
    setBatch(next);setModule('');setData(null);pick(new Set());fail('');
  }
  const weeks=inbound?(data?.weeks||[]).filter(w=>w.module_id===module):modal.weeks;
  const items=weeks.flatMap(w=>w.items);
  const to=inbound?b.id:batch;
  const destination=inbound?modal.module.id:module;
  const count=items.filter(i=>selected.has(i.id)&&i.published).length;
  function toggle(rows,checked){
    const next=new Set(selected);
    for(const item of rows)checked?next.add(item.id):next.delete(item.id);
    pick(next);
  }
  function check(rows,text){
    const n=rows.filter(i=>selected.has(i.id)).length;
    return <label className="row"><input type="checkbox" checked={!!n&&n===rows.length} disabled={!rows.length}
      ref={el=>{if(el)el.indeterminate=!!n&&n<rows.length}} onChange={e=>toggle(rows,e.target.checked)}/>{text}</label>;
  }
  async function submit(e){
    e.preventDefault();
    if(!selected.size||!destination||busy)return;
    lock(true);fail('');
    const targetProgram=inbound?b.program:program;
    try{
      const result=await client.save({op:'transfer',batch:to,program:targetProgram,module:destination,
        sourceBatch:inbound?batch:b.id,sourceModule:inbound?module:modal.module.id,items:[...selected],matchPublished:publish});
      await ctx.refresh();
      ctx.go('Programs',targetProgram,to,'Modules.'+destination);
      ctx.notify(result.copied+' copied · '+result.published+' published · '+result.skipped+' already here');
    }catch(e){fail(e.message)}finally{lock(false)}
  }
  return <form className="lm-transfer" onSubmit={submit}>
    <fieldset className="lm-stack" disabled={busy}>
      <div className="lm-transfer-info"><small>{inbound?'Copy into':'Copy from'}</small>
        <b>{batchName(d,b.id)} · {modal.module.name}</b></div>
      <label>{inbound?'Source':'Destination'} program<select value={program} required onChange={e=>{setProgram(e.target.value);reset('')}}>
        <option value="">Choose program</option>{d.programs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Batch<select required disabled={!program} value={batch} onChange={e=>reset(e.target.value)}>
        <option value="">Choose another batch</option>
        {d.batches.filter(v=>v.program===program&&v.id!==b.id).map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
      {program&&!d.batches.some(v=>v.program===program&&v.id!==b.id)&&<p>Create a different batch in this program first.</p>}
      {batch&&!data&&!error&&<p role="status">Loading modules…</p>}
      {data&&<>
        <label>Module<select value={module} required onChange={e=>{setModule(e.target.value);pick(new Set())}}>
          {data.modules.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        {!items.length?<p>This module has no sessions yet.</p>:<>
          {check(items,<b>Select all · {items.length} items</b>)}
          <div className="lm-transfer-list">{weeks.filter(w=>w.items.length).map(w=><section key={w.id}>
            {check(w.items,<b>{w.name}</b>)}
            {w.items.map(i=><div key={i.id}>{check([i],<span>{i.name}<small>{i.kind} · {i.published?'Published':'Draft'}{i.due?' · Due '+i.due:''}</small></span>)}</div>)}
          </section>)}</div>
          <label className="row"><input type="checkbox" checked={publish} onChange={e=>match(e.target.checked)}/>Keep published sessions visible to learners</label>
          <small>Matching weeks receive new items. Other weeks are added in order. Existing copies stay unchanged. Due dates carry over. Progress and future edits stay separate.</small>
          <div className="lm-transfer-info">{selected.size} selected <ArrowRight size={14}/>{batchName(d,to)}
            <small>{publish?count:0} selected for publishing · others stay drafts</small></div>
        </>}
      </>}
      {error&&<p role="alert">{error}</p>}
      <button className="btn primary" disabled={!module||!selected.size||selected.size>1000}><Copy/>{busy?'Copying…':'Copy selected'}</button>
      {selected.size>1000&&<small>Select up to 1,000 sessions at once.</small>}
    </fieldset>
  </form>;
}
