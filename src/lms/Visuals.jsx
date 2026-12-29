import React,{useId,useState} from 'react';
import {BrainCircuit,Cloud,ChartNoAxesCombined,CodeXml,ShieldCheck,Blocks,ArrowUpRight,ChevronRight,Users,Layers,Video,GraduationCap,FileClock,UserRoundSearch,Award,Plus,ArrowRight} from 'lucide-react';
import {label,dateAt,total,fmt} from './common';

const themes=[
  ['#ffedcf','#ffb479','#f3643b','#8d2d40',BrainCircuit],
  ['#d6f4ff','#90c8fc','#327bdb','#213f8a',Cloud],
  ['#dbfbee','#79d9c6','#188d8c','#085666',ChartNoAxesCombined],
  ['#f6e1ff','#c0a1fc','#8564d2','#4b3692',CodeXml],
  ['#feebf2','#ffb6cd','#df4d83','#9c235c',ShieldCheck],
  ['#fef3cd','#e7c870','#d48627','#7b431c',Blocks]
];
export function Artwork({art=0,mini=false,cover}){
  const id='art'+useId().replace(/\W/g,'');
  const [sky,mid,sun,ink,Icon]=themes[art%6];
  if(cover)return <img className={'lm-art'+(mini?' mini':'')} loading="lazy" src={cover} alt=""/>;
  const peaks=[
    ['M-15 67 Q70 22 150 69 T390 31','M-12 42 C98 26 120 144 254 57 S326 42 388 19','M-10 89 C104 4 166 157 285 72 Q330 40 390 60'],
    ['M-12 80 L58 40 L81 50 L151 10 L223 65 L294 35 L390 72','M-12 57 L42 30 L119 87 L202 50 L235 63 L319 13 L390 73','M-12 91 L86 56 L152 86 L214 70 L252 80 L380 35'],
    ['M-10 61 C140 -24 140 148 273 51 T410 37','M-20 79 Q65 4 161 62 T390 34','M-30 92 C70 136 140 -18 244 65 S311 44 395 47']
  ][art%3];
  return <span className={'lm-art'+(mini?' mini':'')} style={{color:ink,background:sky}}>
    <svg aria-hidden="true" viewBox="0 0 360 110" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={id} x2=".88" y2="1"><stop stopColor={sky}/><stop offset="1" stopColor={mid}/></linearGradient>
        <linearGradient id={id+'a'} x2=".25" y2="1"><stop stopColor={sun}/><stop offset="1" stopColor={ink}/></linearGradient>
        <pattern id={id+'p'} width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".54" fill={ink} opacity=".28"/></pattern>
      </defs>
      <rect width="360" height="110" fill={'url(#'+id+')'}/>
      <circle cx={art%3===1?246:268} cy={art%3===1?35:44} r="29" fill={art%3===1?'#fff':sun} opacity=".9"/>
      <rect width="360" height="110" fill={'url(#'+id+'p)'}/>
      {peaks.map((p,i)=><g key={p}>
        <path d={p+'V170H-30Z'} fill={i===0?mid:'url(#'+id+'a)'} opacity={[.8,.72,.98][i]}/>
        {Array.from({length:14},(_,j)=><path key={j} d={p} transform={'translate(0 '+j*3.5+')'} stroke={i===0?ink:sky} opacity={.52-j*.025} fill="none" strokeWidth=".65"/>)}
      </g>)}
    </svg><span><Icon size={mini?19:24} strokeWidth={1.65}/></span>
  </span>;
}
export function ProgramCard({program,d,go}){
  const bs=d.batches.filter(b=>b.program===program.id);
  return <button className="panel lm-program" onClick={()=>go('Programs',program.id)}>
    <Artwork art={program.art} cover={program.cover}/>
    <span className="lm-meta"><span className="between"><b>{program.name}</b><ArrowUpRight size={17}/></span>
    <small className="row"><Layers size={14}/>{bs.length} {bs.length===1?'batch':'batches'}<i/><Users size={14}/>{fmt(total(bs,'learners'))} enrolled</small></span>
  </button>;
}
function curve(values,w,h,max){
  const dx=w/Math.max(1,values.length-1);
  const y=i=>h-(values[i]||0)*h/max;
  let path='M0 '+y(0);
  for(let i=1;i<values.length;i++){
    const x=i*dx;
    path+=` C${x-dx*.55} ${y(i-1)},${x-dx*.45} ${y(i)},${x} ${y(i)}`;
  }
  return path;
}
export function Graph({history,today,job=false}){
  const [days,pick]=useState(30),[hover,point]=useState(null);
  const gid='graph'+useId().replace(/\W/g,'');
  const rows=Array.from({length:days},(_,i)=>{
    const day=dateAt(today,i-days+1);
    return history.find(r=>r.day===day)||{day,enrolled:0,done:0};
  });
  const keys=['done','enrolled'],names=job?['Applications','Sign-ups']:['Tasks completed','Enrolments'];
  const peak=Math.max(1,...rows.flatMap(r=>keys.map(k=>r[k])));
  const gap=peak>200?25:peak>50?5:1,max=Math.ceil(peak/(gap*4))*4*gap;
  const active=hover===null?null:rows[hover];
  const inspect=e=>{
    const r=e.currentTarget.getBoundingClientRect();
    point(Math.min(days-1,Math.max(0,Math.round((e.clientX-r.left)/r.width*(days-1)))));
  };
  return <section className="panel lm-chart">
    <div className="between"><h2>{job?'Placement activity':'Learning activity'}</h2>
      <select aria-label="Activity range" value={days} onChange={e=>{point(null);pick(+e.target.value)}}>
        {[7,30,90].map(n=><option key={n} value={n}>Last {n} days</option>)}
      </select></div>
    <div className="lm-key">{names.map((n,i)=><span key={n}>{n} <b>{fmt(total(rows,keys[i]))}</b></span>)}</div>
    <div className="lm-plot" tabIndex="0" role="group" aria-label="Daily activity. Use left and right arrows to inspect." onPointerMove={inspect} onPointerDown={inspect} onPointerLeave={()=>point(null)} onBlur={()=>point(null)}
      onKeyDown={e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();point(Math.max(0,Math.min(days-1,(hover??0)+(e.key==='ArrowRight'?1:-1))))}}}>
      {[0,1,2,3,4].map(i=><div key={i} className="lm-gridline" style={{bottom:i*25+'%'}}><span>{fmt(max*i/4)}</span></div>)}
      <svg width="100%" height="100%" viewBox="0 0 680 155" preserveAspectRatio="none">
        <defs><linearGradient id={gid} x2="0" y2="1"><stop stopColor="var(--lms-color,#f58849)" stopOpacity=".27"/><stop offset="1" stopColor="var(--lms-light,#ffb379)" stopOpacity=".02"/></linearGradient></defs>
        {keys.map((k,i)=>{
          const path=curve(rows.map(r=>r[k]),680,155,max);
          return <g key={k}>{!i&&<path d={path+'V155H0Z'} fill={'url(#'+gid+')'}/>}
            <path d={path} stroke={i?'#8294b2':'var(--lms-color,#ec7634)'} strokeWidth={i?1.85:2.5} vectorEffect="non-scaling-stroke" strokeLinecap="round" fill="none" strokeDasharray={i?'4 4':undefined}/></g>;
        })}
      </svg>
      {Array.from({length:7},(_,i)=>{const j=Math.round((days-1)*i/6);return <span className="lm-tick" key={i} style={{left:100*j/(days-1)+'%'}}>{label(rows[j].day)}</span>})}
      {active&&<div className="lm-cursor" style={{left:100*hover/(days-1)+'%'}}>
        <i style={{bottom:active.done*100/max+'%'}}/><div aria-live="polite" style={hover>(days-1)/2?{right:5}:{left:5}}><b>{label(active.day,true)}</b>
        {keys.map((k,i)=><span key={k} className="between">{names[i]} <b>{active[k]}</b></span>)}</div></div>}
    </div>
  </section>;
}
export function Home({ctx}){
  const {d,go,open}=ctx,bs=d.batches;
  const metrics=[
    ['Total enrolments',total(bs,'learners'),Users,'Learners'],
    ['Programs',d.programs.length,GraduationCap,'Programs'],
    ['Published videos',total(bs,'videos'),Video,'Video library'],
    ['Certificates issued',total(bs,'issued'),Award,'Certificates']
  ];
  const needs=[
    [UserRoundSearch,'Inactive learners','No progress in 7 days',total(bs,'idle'),'Progress','idle'],
    [Award,'Ready to certify','All work completed',total(bs,'ready'),'Certificates','ready'],
    [FileClock,'Video drafts','Waiting to publish',d.drafts,'Video library','draft']
  ];
  return <>
    <div className="lm-stats">{metrics.map(([title,value,Icon,page],i)=><button className="panel" key={title} onClick={()=>go(page,'','',i===3?'issued':i===2?'published':'')}>
      <span><small>{title}</small><b>{fmt(value)}</b></span>
      <span className={'lm-glyph g'+i}><Icon size={21}/></span>
    </button>)}</div>
    <div className="lm-split">
      <Graph history={d.history} today={d.today}/>
      <section className="panel lm-priorities"><h2>Needs attention</h2>
      {needs.map(([I,title,desc,n,page,filter])=><button key={title} onClick={()=>go(page,'','',filter)}><span className="lm-glyph"><I size={18}/></span><span><b>{title}</b><small>{desc}</small></span>
        <strong>{n}</strong><ChevronRight size={15}/></button>)}</section>
    </div>
    <div className="between lm-section"><h2>Programs <small>{d.programs.length}</small></h2><button className="link" onClick={()=>go('Programs')}>View all <ArrowRight/></button></div>
    <div className="lm-cards">{d.programs.slice(0,3).map(p=><ProgramCard key={p.id} program={p} d={d} go={go}/>)}
      {!d.programs.length&&<button className="panel lm-add" onClick={()=>open('program')}><Plus size={18}/> Create your first program</button>}
    </div>
  </>;
}
