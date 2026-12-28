import React,{useState} from 'react';
import {Clock3,Globe,Monitor,Download,FileText,Check,ChevronDown} from 'lucide-react';
import './programs.css';

export function programFields(fields){
  return Object.fromEntries(['duration','language','format','outcomes','prerequisites'].map(k=>[k,fields[k]?.trim()||'']));
}
export function ProgramFields({info={}}){
  return <>
    <div className="lm-profile-fields">
      <label>Duration<input name="duration" defaultValue={info.duration} maxLength={60} placeholder="12 weeks"/></label>
      <label>Language<input name="language" defaultValue={info.language} maxLength={60} placeholder="Hindi & English"/></label>
    </div>
    <label>Learning format<input name="format" defaultValue={info.format} maxLength={60} placeholder="Recorded lessons and live labs"/></label>
    <label>What students will learn<textarea name="outcomes" rows={3} defaultValue={info.outcomes} maxLength={1600} placeholder="One outcome per line"/></label>
    <label>Prerequisites<textarea name="prerequisites" rows={2} defaultValue={info.prerequisites} maxLength={600} placeholder="Skills or software students need"/></label>
  </>;
}

export function Overview({program}){
  const {info={},description}=program;
  const items=info.outcomes?.split('\n').map(s=>s.trim()).filter(Boolean)||[];
  return <div className="lm-overview-copy">
    <div className="lm-program-tags">
      {[[Clock3,info.duration],[Globe,info.language],[Monitor,info.format]].map(([Icon,value],i)=>
        value&&<span key={i}><Icon size={15}/>{value}</span>)}
    </div>
    {description&&<p>{description}</p>}
    {!!items.length&&<section><h3>What you’ll learn</h3>{items.map((text,i)=>
      <div key={i}><Check size={16}/>{text}</div>)}</section>}
    {info.prerequisites&&<section><h3>Before you start</h3><p>{info.prerequisites}</p></section>}
  </div>;
}

export function DownloadPDF({api,record}){
  const [busy,set]=useState(false),[error,fail]=useState('');
  async function download(){
    set(true);fail('');
    try{
      const file=await api.brochure(record.id);
      const url=URL.createObjectURL(file),a=document.createElement('a');
      a.href=url;a.download=record.brochure.filename;a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    }catch(e){fail(e.message)}finally{set(false)}
  }
  return <div>
    <button type="button" className="btn" disabled={busy} onClick={download}><Download size={16}/>{busy?'Downloading…':'Download brochure'}</button>
    {error&&<p className="lm-error" role="alert">{error}</p>}
  </div>;
}

export function CourseInfo({course,api}){
  const hasDetails=!!(course.description||Object.values(course.info||{}).some(Boolean));
  if(!hasDetails&&!course.brochure)return null;
  return <section className="panel lm-course-intro">
    <div className="between lm-wrap">
      <span className="row"><FileText size={18}/><b>Course details</b></span>
      {course.brochure&&<DownloadPDF api={api} record={course}/>}
    </div>
    {hasDetails&&<details><summary>Overview and learning outcomes <ChevronDown size={15}/></summary>
      <Overview program={course}/>
    </details>}
  </section>;
}
