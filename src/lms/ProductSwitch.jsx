import React,{useState,useEffect} from 'react';
import {AIOrbAvatar} from '../components/ui/ai-orb-avatar';
import './switch.css';
import LmsLoader from './LmsLoader';

export function switchTo(product,go,preload){
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if(reduced){go();return}
  window.dispatchEvent(new CustomEvent('jr:product-switch',{detail:product}));
  preload?.();
  if(product==='LMS')go();
  else window.setTimeout(go,395);
}

export function ProductSwitch(){
  const [phase,set]=useState(null);
  useEffect(()=>{
    let min,cap,cleanup,start,lms;
    const reset=()=>{clearTimeout(min);clearTimeout(cap);clearTimeout(cleanup)};
    const finish=()=>{
      if(start==null)return;
      clearTimeout(cap);
      if(lms){start=null;set(null);return}
      min=setTimeout(()=>{
        set(s=>s?{...s,reveal:true}:s);
        cleanup=setTimeout(()=>set(null),490);
      },Math.max(0,720-(performance.now()-start)));
    };
    const open=e=>{
      reset();start=performance.now();lms=e.detail==='LMS';
      set({name:e.detail,reveal:false});
      cap=setTimeout(finish,lms?30000:2200);
    };
    window.addEventListener('jr:product-switch',open);
    window.addEventListener('jr:product-ready',finish);
    return ()=>{reset();window.removeEventListener('jr:product-switch',open);window.removeEventListener('jr:product-ready',finish)};
  },[]);
  if(!phase)return null;
  if(phase.name==='LMS')return <div className="jrx-pending"><LmsLoader label="Opening LMS"/></div>;
  return <div className={'jrx-switch'+(phase.reveal?' reveal':'')} role="status">
    <div className="jrx-field"/><div className="jrx-grid"/>
    <div className="jrx-core">
      <AIOrbAvatar size="lg" preset="ember" thinking/>
      <strong>Opening {phase.name}</strong>
      {Array.from({length:22},(_,i)=><i key={i} style={{'--angle':i*137+'deg','--distance':(64+(i*47)%116)+'px','--delay':((i*27)%210)+'ms'}}/>)}
    </div>
  </div>
}
