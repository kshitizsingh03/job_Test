import React,{useEffect,useState} from 'react';

export default function TranscriptField({client,item}){
  const [original,set]=useState(item?null:{transcript:''});
  const [text,edit]=useState(''),[error,fail]=useState('');
  useEffect(()=>{
    if(!item)return;
    const ctl=new AbortController();
    client.transcript(item,ctl.signal).then(data=>{
      if(!ctl.signal.aborted){set(data);edit(data.transcript)}
    }).catch(e=>{if(!ctl.signal.aborted)fail(e.message)});
    return ()=>ctl.abort();
  },[client,item]);
  async function read(file){
    if(!file)return;
    try{
      if(file.size>750000||!/[.](txt|srt|vtt)$/i.test(file.name))throw new Error('Choose a UTF-8 TXT, SRT or VTT file up to 750 KB.');
      const value=await file.text();
      if(!value.trim()||value.length>180000||value.includes('\u0000'))throw new Error('Choose a text transcript up to 180,000 characters.');
      edit(value);fail('');
    }catch(e){fail(e.message)}
  }
  const changed=original&&text!==original.transcript;
  return <div className="lm-stack">
    <label>Transcript for AI notes
      <textarea name={changed?'transcript':undefined} value={text} disabled={!original}
        onChange={e=>{edit(e.target.value);fail('')}} rows={4} maxLength={180000} required={!!changed}
        placeholder={original?'Paste spoken text or import captions below…':'Opening transcript…'}/>
    </label>
    <input aria-label="Import transcript" type="file" accept=".txt,.srt,.vtt" disabled={!original} onChange={e=>read(e.target.files[0])}/>
    {changed&&original.revision&&<input type="hidden" name="revision" value={original.revision}/>}
    <small>TXT, SRT or VTT · Optional. Completed lessons use this text for AI notes. Updating it refreshes the summary.</small>
    {error&&<p role="alert">{error}</p>}
  </div>;
}
