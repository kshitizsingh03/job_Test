import {apiHeaders,campus} from '../services/campus.js';
import {getCsrfToken} from '../services/apiClient.js';

const root='/api/admin/lms';
const headers=()=>({...apiHeaders,'X-CSRF-Token':getCsrfToken()||''});
async function request(path,params={},body,signal,base=root){
  const res=await fetch(base+path+'?'+new URLSearchParams(params),{
    method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal,
    headers:{...headers(),...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined
  });
  const text=await res.text();
  let data={};
  try{data=text?JSON.parse(text):{}}catch{if(res.ok)data={error:'Server unavailable. Please try again.'}}
  if(res.ok&&data.error)throw new Error(data.error);
  if(!res.ok)throw Object.assign(new Error(data.error||`Request failed (HTTP ${res.status}).`),{status:res.status});
  return data;
}
async function uploadParts(plan,file,progress,signal){
  const {id,partSize}=plan;
  try{
    for(let offset=0;offset<file.size;offset+=partSize){
      const params=new URLSearchParams({id,part:offset/partSize});
      const part=file.slice(offset,offset+partSize,'application/octet-stream');
      const res=await fetch(root+'/part?'+params,{method:'POST',headers:headers(),body:part,signal});
      if(!res.ok)throw new Error((await res.json()).error||'Part upload failed.');
      progress(Math.floor(99*(offset+part.size)/file.size));
    }
    return await request('/finish',{},{id},signal);
  }catch(error){
    await request('/cancel',{},{id}).catch(()=>{});
    throw error;
  }
}
async function brochure(base,id){
  const res=await fetch(base+'/brochure?'+new URLSearchParams({id}),{
    credentials:'same-origin',cache:'no-store',headers:apiHeaders
  });
  if(!res.ok||!res.headers.get('content-type')?.startsWith('application/pdf')){
    throw Error('Brochure unavailable. Refresh your courses and try again.');
  }
  return res.blob();
}
export const client={
  brochure:id=>brochure(root,id),
  programModules:(id,signal)=>request('/program-modules',{id},null,signal),
  portal:location.origin+(campus==='main'?'':'/c/'+campus)+'/learn',
  answers:(id,signal)=>request('/answers',{id},null,signal),
  load:async signal=>{
    const d=await request('',{},null,signal);
    for(const p of d.programs)if(p.cover)p.cover=root+'/cover?'+new URLSearchParams({campus,id:p.id,v:p.cover});
    return d;
  },
  weeks:(batch,signal)=>request('/weeks',{batch},null,signal),
  curriculum:(batch,signal)=>request('/curriculum',{batch},null,signal),
  transcript:(id,signal)=>request('/transcript',{id},null,signal),
  setTranscript:(id,text)=>request('/transcript',{},{id,text}),
  invite:(member,requestId)=>request('/invite',{},{member,requestId}),
  list:(params,signal)=>request('/list',params,null,signal),
  details:(id,signal)=>request('/member',{id},null,signal),
  media:id=>root+'/media?'+new URLSearchParams({id,campus}),
  ask:question=>request('/ask',{},{question}),
  save:async(x,file,progress,signal)=>{
    if(!file)return request('/save',{},x);
    const filename=file.name.slice(-250);
    const mime={mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png'}[filename.split('.').pop().toLowerCase()];
    const prepared=await request('/prepare',{},{...x,filename,bytes:file.size,mime},signal);
    if(prepared.partSize)return uploadParts(prepared,file,progress,signal);
    const result=await new Promise((resolve,reject)=>{
      if(signal.aborted)return reject(new Error('Upload cancelled.'));
      const req=new XMLHttpRequest();
      if(prepared.direct){
        req.open('PUT',prepared.url);
        req.setRequestHeader('If-None-Match','*');
      }else{
        req.open('POST',root+'/upload?'+new URLSearchParams({name:x.name,filename,batch:x.batch,program:x.program||'',published:x.published,
          week:x.week||'',body:x.body||'',seconds:x.seconds||0}));
        Object.entries(headers()).forEach(([k,v])=>req.setRequestHeader(k,v));
      }
      req.setRequestHeader('Content-Type',mime);
      req.responseType='json';
      req.upload.onprogress=e=>{if(e.lengthComputable)progress(Math.floor(99*e.loaded/e.total))};
      req.onload=()=>req.status>=200&&req.status<300&&(prepared.direct||req.response?.id)?resolve(req.response):reject(new Error(req.response?.error||'Upload failed. Check server size limits.'));
      req.onerror=()=>reject(new Error('Upload interrupted. Try again.'));
      req.onabort=()=>reject(new Error('Upload cancelled.'));
      signal.addEventListener('abort',()=>req.abort(),{once:true});
      req.send(file);
    });
    return prepared.direct?request('/finish',{},{id:prepared.id},signal):result;
  }
};

const learn='/api/student/lms';
export const learning={
  password:data=>request('/password',{},data,undefined,learn),
  brochure:id=>brochure(learn,id),
  async openJob(){
    const {destination}=await request('/open-job',{},{},undefined,learn);
    window.location.assign(destination);
  },
  login:'/api/auth/google/start?'+new URLSearchParams({campus,portal:'learn'}),
  async load(signal){
    const data=await request('',{},null,signal,learn);
    for(const c of data.courses)if(c.cover)c.cover=learn+'/cover?'+new URLSearchParams({campus,id:c.id,v:c.cover});
    return data;
  },
  study:(member,action,fields={})=>request('/study',{},{...fields,member,action},undefined,learn),
  course:(id,signal)=>request('/course',{id},null,signal,learn),
  media:id=>learn+'/media?'+new URLSearchParams({campus,id}),
  submit:(member,item,answer)=>request('/submit',{},{member,item,answer},null,learn),
  complete:(member,item)=>request('/complete',{},{member,item},null,learn)
};
