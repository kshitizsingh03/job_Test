import React,{Suspense,useCallback,useId,useState} from 'react';
import {Aimo,useYawn} from './Aimo';
import './interview.css';

const Particle=React.lazy(()=>import('./ParticleAgent').then(m=>({default:m.ParticleAgent})));
const captions={
  idle:'Ready',reading:'Reading question',listening:'Your turn',thinking:'Preparing questions',
  speaking:'Asking question',review:'Reviewing answers',analyse:'Round complete',error:'Waiting to retry'
};

function Silhouette(){
  const pattern='dust'+useId().replace(/[^a-z0-9]/gi,'');
  return <svg aria-hidden="true" viewBox="0 0 300 330" className="agent-lite">
    <defs><pattern id={pattern} width="5" height="5" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.2" fill="white"/><circle cx="4" cy="4" r=".75" fill="var(--lms-light)"/>
    </pattern></defs>
    <g fill={'url(#'+pattern+')'}>
      <path d="M113 174Q115 209 93 217L42 238Q17 250 15 290Q150 332 285 290Q283 250 258 238L207 217Q185 209 187 174Z" opacity=".68"/>
      <path className="dust-head" d="M150 25C47 25 82 156 108 182Q148 224 192 182C218 156 253 25 150 25Z"/>
    </g>
    <path className="dust-eyes" d="M124 110v14M176 110v14" stroke="white" strokeWidth="6" strokeLinecap="round"/>
    <path className="dust-mouth" d="M126 153l8 -3 6 7 7 -14 7 17 7 -12 6 5h9" fill="none" stroke="white" strokeWidth="3"/>
  </svg>;
}
class SafeFigure extends React.Component{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?<Silhouette/>:this.props.children}
}
// Stay near one anchor. Each short shift ends with a long pause at rest.
function InterviewBuddy({still}){
  const ref=React.useRef(null);
  const yaw=useYawn(!still);
  React.useEffect(()=>{
    const el=ref.current;
    const media=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if(still){el.style.transform='none';return}
    let timer;
    function settle(){
      clearTimeout(timer);
      el.style.transform='none';
      if(!media?.matches&&!document.hidden)timer=setTimeout(glance,5500+Math.random()*8500);
    }
    function glance(){
      const x=Math.round(Math.random()*28-14);
      const y=Math.round(Math.random()*20-10);
      el.style.transform='translate3d('+x+'px,'+y+'px,0)';
      timer=setTimeout(settle,1000+Math.random()*1500);
    }
    settle();
    document.addEventListener('visibilitychange',settle);
    media?.addEventListener?.('change',settle);
    return ()=>{
      clearTimeout(timer);
      document.removeEventListener('visibilitychange',settle);
      media?.removeEventListener?.('change',settle);
    };
  },[still]);
  return <div ref={ref} aria-hidden="true" className="agent-buddy"><Aimo active={!still} yaw={yaw}/></div>;
}

export default function InterviewStage({state,look,active=false}){
  const [fallback,lite]=useState(false);
  const unavailable=useCallback(()=>lite(true),[]);
  return <div className="interview-stage" data-pose={state}>
    <div className="agent-field"/>
    {!look.prefs.hidden&&<InterviewBuddy still={!active||look.prefs.still}/>}
    <SafeFigure>
      {fallback?<Silhouette/>:<Suspense fallback={<Silhouette/>}>
        <Particle state={state} onUnavailable={unavailable}/>
      </Suspense>}
    </SafeFigure>
    <span className="agent-label"><span/>{captions[state]}</span>
  </div>;
}
