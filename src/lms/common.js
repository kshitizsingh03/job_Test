export const fmt=n=>Number(n||0).toLocaleString('en-IN');
export const price=paise=>'₹'+fmt((paise||0)/100);
export const duration=n=>n?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):'';
export const label=(d,long=false)=>d?new Date(d.length===10?d+'T12:00Z':d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:long?'numeric':undefined,timeZone:'Asia/Kolkata'}):'—';
export const dateAt=(date,offset)=>new Date(Date.parse(date)+offset*86400000).toISOString().slice(0,10);
export const initials=name=>name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
export const percent=m=>m.required?Math.round(100*m.done/m.required):0;
export const total=(rows,k)=>rows.reduce((s,r)=>s+Number(r[k]||0),0);
export const programName=(d,id)=>d.programs.find(p=>p.id===id)?.name||'Program';
export const batchName=(d,id)=>{
  const b=d.batches.find(b=>b.id===id);
  return b?programName(d,b.program)+' · '+b.name:'Batch';
};
export const sections=['Home','Programs','Video library','Learners','Progress','Assignments','Certificates','Community','Payments','Products','Membership'];
export function route(part){
  const p=new URLSearchParams(part);
  const page=sections.includes(p.get('view'))?p.get('view'):'Home';
  return {page,program:p.get('program')||'',batch:p.get('batch')||'',filter:p.get('filter')||''};
}
export function guide(q,d){
  const bs=d.batches;
  if(/job|pricing|payment|billing|career|wallet|resume/i.test(q))return ['I only cover LMS administration. Try asking about programs, batches or learner progress.'];
  if(/certif/i.test(q))return [total(bs,'ready')+' enrolments are ready for a certificate. Review completed work, then choose Issue certificate.','Certificates','ready'];
  if(/idle|inactive|attention|behind|stuck|risk|follow.up|track/i.test(q))return [total(bs,'idle')+' enrolments have no recorded progress for at least 7 days. Review their lesson checklists and follow up with the learners.','Progress','idle'];
  if(/upload|video|lesson|publish|draft|curricul|week|session/i.test(q))return [total(bs,'videos')+' published videos and '+d.drafts+' drafts. Open Programs → Batches → View modules. Add a section, choose Add material → Video, then continue to the upload form.','Video library'];
  if(/batch|program|course/i.test(q))return [d.programs.length+' programs and '+bs.length+' batches. Open a program and select New batch to add an intake.','Programs'];
  if(/assign/i.test(q))return ['Create an assignment for a batch and set a due date. Record approved work on the learner’s checklist under Progress.','Assignments'];
  if(/student|learn|progress|enrol|bach|complet/i.test(q))return [total(bs,'learners')+' enrolments, '+total(bs,'complete')+' completed. Open a learner to see or record completed lessons and approved assignments.','Learners'];
  return ['I can help with LMS programs, batch enrolments, videos, assignments and learner progress.'];
}
