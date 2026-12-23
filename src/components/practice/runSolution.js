// Never run a student's program on the host page or on the API server.
// An opaque-origin, script-only frame starts one disposable worker per run.
const runner = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src 'none'">
<script>
addEventListener("message",({data,source})=>{
  if(source!==parent)return;
  let worker;
  const finish=value=>{worker?.terminate();parent.postMessage(value,"*")};
  try {
    const url=URL.createObjectURL(new Blob([data.program],{type:'text/javascript'}));
    worker=new Worker(url);
    worker.onmessage=e=>finish(e.data);
    worker.onerror=()=>finish({error:'Check the syntax and function name.'});
    worker.postMessage(data.inputs);
    setTimeout(()=>finish({error:'Execution took too long. Check loops and try again.'}),2200);
  } catch {finish({error:'The browser blocked the practice runner.'})}
},{once:true});
</script>`;

export function makeProgram(fn,code){
  return '"use strict";\n'+code+'\n;self.onmessage=({data})=>{try {const values=data.map(args=>'+fn+
    '(...args));const out=JSON.stringify(values);if(out.length>12000)throw Error("Output too long.");postMessage({values:JSON.parse(out)})}catch(e){postMessage({error:String(e.message||e).slice(0,180)})}}';
}

export function runSolution(question,code){
  return new Promise((resolve,reject)=>{
    const frame=document.createElement('iframe');
    frame.setAttribute('sandbox','allow-scripts');
    frame.hidden=true;
    const finish=({error,values}={})=>{
      clearTimeout(timer);
      window.removeEventListener('message',receive);
      frame.remove();
      if(!Array.isArray(values))reject(Error(error||'Could not run the solution.'));
      else resolve(values);
    };
    const receive=event=>{if(event.source===frame.contentWindow)finish(event.data)};
    const timer=setTimeout(()=>finish({error:'Run timed out. Check your browser settings or code.'}),4000);
    window.addEventListener('message',receive);
    frame.onload=()=>frame.contentWindow.postMessage({program:makeProgram(question.fn,code),inputs:question.inputs},'*');
    frame.srcdoc=runner;
    document.body.appendChild(frame);
  });
}
