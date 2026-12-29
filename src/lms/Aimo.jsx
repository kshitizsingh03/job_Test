// Adapted from AIMO Free by @nrmk13 (MIT), supplied with this project.
// Ball silhouette, eye curves, pointer gaze and blink rhythm from the supplied Avatar.
import React,{useEffect,useId,useRef,useState} from 'react';
import './aimo.css';

export function Aimo({active=false,yaw=false}){
  const id='aimo'+useId().replace(/[^a-z0-9]/gi,'');
  const ref=useRef(null);
  useEffect(()=>{
    if(!active||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
    let frame=0,x=0,y=0;
    const eyes=ref.current;
    function move(e){
      x=e.clientX;y=e.clientY;
      if(frame)return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        const r=eyes.ownerSVGElement.getBoundingClientRect();
        const dx=x-r.x-r.width/2,dy=y-r.y-r.height/2;
        const scale=22/Math.max(r.width/2,Math.hypot(dx,dy),1);
        eyes.style.transform='translate('+dx*scale+'px,'+dy*scale*.7+'px)';
      });
    }
    const reset=()=>{eyes.style.transform='none'};
    window.addEventListener('pointermove',move,{passive:true});
    document.addEventListener('pointerleave',reset);
    return ()=>{eyes.style.transform='none';cancelAnimationFrame(frame);window.removeEventListener('pointermove',move);document.removeEventListener('pointerleave',reset)};
  },[active]);
  return <svg className={'aimo-face'+(active?' in-session':'')+(active&&yaw?' yawning':'')} viewBox="30 -5 340 340" aria-hidden="true">
    <defs><radialGradient id={id} cx=".31" cy=".16" r=".9">
      <stop stopColor="var(--lms-light)"/><stop offset=".62" stopColor="var(--lms-color)"/>
      <stop offset="1" stopColor="var(--lms-btn)"/>
    </radialGradient></defs>
    <ellipse cx="200" cy="165" rx="165" ry="165" fill={'url(#'+id+')'}/>
    <g ref={ref} className="aimo-gaze">
      <g className="aimo-eyes">
        {[150,210].map(x=><path key={x} transform={'translate('+x+' 158) rotate(13)'} d="M0 -50 Q-9 0 0 50"
          stroke="white" strokeWidth="31" strokeLinecap="round" fill="none"/>)}
      </g>
      <ellipse className="aimo-mouth" cx="181" cy="231" rx="29" ry="39" fill="var(--lms-deep)"/>
    </g>
  </svg>;
}

// Idle time is local to the page. No learner activity or pointer coordinates leave the browser.
export function useYawn(enabled){
  const [yaw,set]=useState(false);
  useEffect(()=>{
    if(!enabled||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){set(false);return}
    let timer;
    function schedule(){
      clearTimeout(timer);set(false);
      if(!document.hidden)timer=setTimeout(yawn,26000+Math.random()*12000);
    }
    function yawn(){set(true);timer=setTimeout(schedule,2700)}
    schedule();
    const events=['input','pointerdown','keydown','wheel','visibilitychange'];
    for(const name of events)document.addEventListener(name,schedule,{passive:true});
    return ()=>{clearTimeout(timer);for(const name of events)document.removeEventListener(name,schedule)};
  },[enabled]);
  return yaw;
}
