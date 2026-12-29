// Adapted from AIMO Free by @nrmk13 (MIT), supplied with this project.
// Ball silhouette, eye curves, pointer gaze and blink rhythm from the supplied Avatar.
import React,{useEffect,useId,useRef,useState} from 'react';
import './aimo.css';

export function Aimo({yaw=false}){
  const id='aimo'+useId().replace(/[^a-z0-9]/gi,'');
  const ref=useRef(null);
  useEffect(()=>{
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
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
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener('pointermove',move);document.removeEventListener('pointerleave',reset)};
  },[]);
  return <svg className={'aimo-face'+(yaw?' yawning':'')} viewBox="30 -5 340 340" aria-hidden="true">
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
export function useYawn(enabled,preview=0){
  const [yaw,set]=useState(false);
  useEffect(()=>{
    if(!enabled||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){set(false);return}
    let timer;
    function schedule(){
      clearTimeout(timer);set(false);
      if(!document.hidden)timer=setTimeout(yawn,26000+Math.random()*12000);
    }
    function yawn(){set(true);timer=setTimeout(schedule,2700)}
    if(preview)yawn();else schedule();
    const replay=()=>{clearTimeout(timer);yawn()};
    window.addEventListener('demo-yawn',replay);
    const events=['input','pointerdown','keydown','wheel','visibilitychange'];
    for(const name of events)document.addEventListener(name,schedule,{passive:true});
    return ()=>{clearTimeout(timer);window.removeEventListener('demo-yawn',replay);for(const name of events)document.removeEventListener(name,schedule)};
  },[enabled,preview]);
  return yaw;
}

export function Companion({page,look,drawer,preview}){
  const ref=useRef(null);
  const yaw=useYawn(!look.prefs.hidden,preview);
  const still=look.prefs.still;
  useEffect(()=>{
    const buddy=ref.current;
    if(!buddy)return;
    const shell=buddy.parentElement;
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let timer,raf,step=0,chosen;
    const target=()=>{
      const spots=Array.from(shell.querySelectorAll('[data-aimo]')).filter(el=>{
        const r=el.getBoundingClientRect();
        return r.width>0&&r.height>0&&r.top>=0&&r.bottom<=window.innerHeight;
      });
      const rail=spots.find(el=>el.dataset.aimo==='dock');
      const mobile=spots.find(el=>el.dataset.aimo==='mobile');
      const visit=spots.filter(el=>!['mobile','dock'].includes(el.dataset.aimo));
      if(drawer||still||reduced)return rail||mobile;
      if(!visit.length)return rail||mobile;
      const route=[rail||mobile,...visit].filter(Boolean);
      return route[step%route.length];
    };
    function move(animate=false){
      const spot=target();
      buddy.hidden=!spot;
      if(!spot)return;
      const r=spot.getBoundingClientRect();
      const size=Math.min(r.width,r.height,46);
      const fly=animate&&chosen&&spot!==chosen&&!reduced;
      buddy.style.transition=fly?'transform .95s cubic-bezier(.38,.02,.2,1)':'none';
      buddy.style.transform='translate3d('+(r.left+(r.width-size)/2)+'px,'+(r.top+(r.height-size)/2)+'px,0) scale('+size/46+')';
      buddy.dataset.place=still?'dock':spot.dataset.aimo;
      chosen=spot;
    }
    const reposition=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;move()})};
    function travel(){step++;move(true);timer=setTimeout(travel,page==='Home'?6200:5000)}
    move();
    if(!still&&!reduced)timer=setTimeout(travel,2200);
    window.addEventListener('resize',reposition);
    window.addEventListener('scroll',reposition,true);
    const sizeObserver=typeof ResizeObserver!=='undefined'?new ResizeObserver(reposition):null;
    sizeObserver?.observe(shell);
    const main=shell.querySelector('main');
    if(main)sizeObserver?.observe(main);
    return ()=>{
      clearTimeout(timer);cancelAnimationFrame(raf);sizeObserver?.disconnect();
      window.removeEventListener('resize',reposition);
      window.removeEventListener('scroll',reposition,true);
    };
  },[page,still,drawer]);
  return <div ref={ref} hidden className="lms-buddy" aria-hidden="true"><div><Aimo yaw={yaw}/></div></div>;
}
