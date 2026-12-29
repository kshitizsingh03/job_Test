import React,{useLayoutEffect,useMemo,useRef,useState} from 'react';
import Sketch from './Sketch';
import {ChevronLeft,ChevronRight,RefreshCw,Sparkles} from 'lucide-react';

// Split only unusually long paragraphs. Actual line wrapping depends on the learner's font.
function paragraphs(text){
  const parts=[];
  for(let line of text.split(/\n+/)){
    line=line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/,'').trim();
    while(line.length>147){
      const sentence=line.slice(0,147).match(/^.*[.!?।](?=\s)/u)?.[0];
      const space=line.lastIndexOf(' ',147);
      const end=sentence?.length||(space>80?space:(/[\uD800-\uDBFF]/.test(line[145])?145:146));
      parts.push(line.slice(0,end));
      line=line.slice(end).trim();
    }
    if(line)parts.push(line);
  }
  return parts;
}

function rowsFor(week){
  return week.sessions.flatMap((lesson,index)=>{
    const heading={kind:'heading',title:lesson.title,index:index+1};
    const points=lesson.body?paragraphs(lesson.body).map(text=>({kind:'point',text})):[{kind:'pending',ready:lesson.ready}];
    if(lesson.diagram&&lesson.body){
      points.splice(2,0,{kind:'diagram',type:lesson.diagram});
    }
    return [heading,...points];
  });
}

// Always keep a session heading with its first point. Overlong rows grow the paper instead of clipping.
export function paginate(rows,heights,available){
  let used=0;
  const starts=[0];
  for(let i=0;i<rows.length;i++){
    const more=rows[i].kind==='heading'?(heights[i+1]||0):0;
    if(used&&used+heights[i]+more>available&&rows[i-1]?.kind!=='heading'){
      starts.push(i);
      used=0;
    }
    used+=heights[i];
  }
  return starts;
}

function Line({row,refresh,preparing}){
  if(row.kind==='diagram'){
    const mail=row.type==='precision';
    return <div className="ink-proof">
      <div aria-hidden="true">{Array.from({length:mail?10:5},(_,i)=><span key={i} className={mail&&i>=8?'miss':''}>
        {mail?<svg viewBox="0 0 24 21"><rect x="1" y="2" width="22" height="17" rx="3"/><path d="M2 4l10 8 10-8" fill="none"/></svg>:
          <svg viewBox="0 0 24 21"><path d="M2 5h16c0 16-16 16-16 0ZM18 7q9-1 1 6M1 19h19"/></svg>}
      </span>)}</div>
      <span>{mail?'8 of 10 flagged emails were spam → 80% precision':'5 × 10 cups + 2 more = 52 cups'}</span>
    </div>;
  }
  if(row.kind==='heading')return <h3><em>{String(row.index).padStart(2,'0')}</em>{row.title}</h3>;
  if(row.kind==='point')return <p className="revision-point">{row.text}</p>;
  if(row.ready&&preparing)return <p>Preparing your notes…</p>;
  return <p>{!row.ready&&'Transcript pending. '}<button onClick={refresh}><RefreshCw/>{row.ready?'Check AI notes':'Check again'}</button></p>;
}

export default function NotebookPage({week,preparing,refresh,turnSheet}){
  const rows=useMemo(()=>rowsFor(week),[week.sessions]);
  const [starts,setStarts]=useState([0]),[anchor,setAnchor]=useState(0);
  const page=Math.max(0,starts.findLastIndex(i=>i<=anchor));
  const sheet=useRef(),ruler=useRef(),title=useRef(),meta=useRef(),foot=useRef();
  useLayoutEffect(()=>{
    const el=sheet.current;
    let alive=true;
    function measure(){
      if(!alive||!el.clientWidth)return;
      const chrome=title.current.offsetHeight+meta.current.offsetHeight+foot.current.offsetHeight;
      const style=getComputedStyle(el);
      const inner=parseFloat(style.minHeight)-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
      const heights=Array.from(ruler.current.children,n=>n.getBoundingClientRect().height);
      const next=paginate(rows,heights,Math.floor(inner-chrome-2));
      setStarts(last=>last.length===next.length&&last.every((x,i)=>next[i]===x)?last:next);
    }
    measure();
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(measure):null;
    observer?.observe(el);
    observer?.observe(ruler.current);
    document.fonts?.ready.then(measure);
    window.addEventListener('resize',measure);
    return ()=>{alive=false;observer?.disconnect();window.removeEventListener('resize',measure)};
  },[rows,preparing]);

  function change(n){
    if(n<0||n>=starts.length)return;
    setAnchor(starts[n]);
    turnSheet(n>page?'forward':'backward');
    if(sheet.current.getBoundingClientRect().top<0)sheet.current.scrollIntoView({block:'start'});
  }
  const lines=rows.map((row,i)=><Line key={i} {...{row,refresh,preparing}}/>);
  return <article className="ruled" ref={sheet} aria-label={week.sample?'AI sample notes':'Week '+week.position+' notes'}>
    <div className="paper-meta" ref={meta}>
      <span>{week.sample?'Sample':'Week '+week.position} · {week.module}</span>
      <span><Sparkles/>{week.sample?'Short note':'AI notes'}</span>
    </div>
    <div className="ink-heading" ref={title}><h2>{week.title}</h2><Sketch week={week}/></div>
    <div className="lesson-notes sheet-text">{lines.slice(starts[page],starts[page+1])}</div>
    <div className="lesson-notes paper-ruler" ref={ruler} aria-hidden="true" inert>{lines}</div>
    <div className="paper-foot" ref={foot}>
      <span>{week.sample?'AI course · Sample lesson':'From your completed videos'}</span>
      <div className="sheet-nav">
        <button aria-label="Previous page" disabled={!page} onClick={()=>change(page-1)}><ChevronLeft/></button>
        <span aria-live="polite">Page {page+1} of {starts.length}</span>
        <button aria-label="Next page" disabled={page+1>=starts.length} onClick={()=>change(page+1)}><ChevronRight/></button>
      </div>
    </div>
  </article>;
}
