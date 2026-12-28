import React,{useState} from 'react';
import {Upload,FileText,Eye,EyeOff,Trash2,ArrowRight} from 'lucide-react';
import {DownloadPDF} from './ProgramInfo';
import {label} from './common';

function size(bytes){return Math.max(1,Math.round(bytes/1024))+' KB'}

export function asBrochure(file,revision,published){
  if(file.size>2097152||file.size<12||!file.name.toLowerCase().endsWith('.pdf')){
    throw Error('Choose a PDF of up to 2 MB.');
  }
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(Error('Could not read the selected PDF.'));
    reader.onload=()=>resolve({action:'upload',revision,published,filename:file.name,data:reader.result.split(',')[1]});
    reader.readAsDataURL(file);
  });
}

export function PdfInput({onFile,file,existing}){
  return <label className="lm-drop">
    <Upload size={19}/><b>{file?file.name:existing?'Choose replacement PDF':'Upload program brochure'}</b>
    <small>{file?size(file.size):'PDF · Up to 2 MB'}</small>
    <input type="file" aria-label="Program brochure" accept=".pdf,application/pdf" onChange={e=>onFile(e.target.files[0])}/>
  </label>;
}

export function BrochurePanel({ctx}){
  const {p,client,notify,refresh}=ctx;
  const current=p.brochure;
  const [file,pick]=useState(),[busy,lock]=useState(false),[error,fail]=useState('');
  async function apply(action,published=false){
    if(busy)return;
    if(action==='remove'&&!window.confirm('Remove this PDF for all batches of '+p.name+'?'))return;
    lock(true);fail('');
    try{
      const revision=current?.revision;
      const edit=action==='upload'?await asBrochure(file,revision,published):{action,revision,published};
      await client.save({op:'brochure',id:p.id,...edit});
      pick();await refresh();
      notify(action==='remove'?'Brochure removed':published?'Brochure published to all enrolled batches':'Brochure saved as draft');
    }catch(e){fail(e.message)}finally{lock(false)}
  }
  return <section className="panel lm-handout">
    <div className="lm-stack">
      <h2>Program brochure</h2>
      <p>One PDF for all batches of {p.name}. Only enrolled learners can download a published brochure.</p>
      {current&&<>
        <div className="lm-pdf-card">
          <FileText size={24}/><div><b>{current.filename}</b><small>{size(current.bytes)} · Updated {label(current.updated,true)}</small></div>
          <span className={'lm-tag '+(current.published?'complete':'idle')}>{current.published?'Published':'Draft'}</span>
        </div>
        <div className="row lm-wrap">
          <DownloadPDF api={client} record={p}/>
          <button className="btn" disabled={busy||!!file} onClick={()=>apply('publish',!current.published)}>
            {current.published?<><EyeOff/>Unpublish</>:<><Eye/>Publish brochure</>}</button>
          <button className="btn lm-danger" disabled={busy||!!file} onClick={()=>apply('remove')}><Trash2/>Remove</button>
        </div>
      </>}
      <div className="lm-handout-help"><b>Sharing with a single batch?</b>
        <p>Add a PDF inside that batch’s module to keep it private to those learners.</p>
        <button className="link" onClick={()=>ctx.go('Programs',p.id,'','Modules')}>View modules <ArrowRight size={15}/></button>
      </div>
    </div>
    <div className="lm-stack">
      <fieldset disabled={busy}><PdfInput key={file?.name||'pick'} {...{file,existing:current}} onFile={f=>{pick(f);fail('')}}/></fieldset>
      {file&&<>
        {current&&<small>Saving replaces the current PDF. A draft hides it from students.</small>}
        <div className="row lm-wrap">
          <button className="btn primary" disabled={busy} onClick={()=>apply('upload',true)}>Publish PDF</button>
          <button className="btn" disabled={busy} onClick={()=>apply('upload')}>Save draft</button>
          <button className="link" disabled={busy} onClick={()=>{pick();fail('')}}>Cancel</button>
        </div>
      </>}
      {error&&<p className="lm-error" role="alert">{error}</p>}
    </div>
  </section>;
}
