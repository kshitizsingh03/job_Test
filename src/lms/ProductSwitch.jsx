import React,{useState,useEffect} from 'react';
import {AIOrbAvatar} from '../components/ui/ai-orb-avatar';
import './switch.css';

export function switchTo(product,go,preload){
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if(reduced){preload?.();go();return}
  window.dispatchEvent(new CustomEvent('jr:product-switch',{detail:product}));
  preload?.();
  window.setTimeout(go,395);
}

export function ProductSwitch(){
  const [phase,set]=useState(null);
  useEffect(()=>{
    let min,cap,cleanup,start;
    const reset=()=>{clearTimeout(min);clearTimeout(cap);clearTimeout(cleanup)};
    const finish=()=>{
      if(start==null)return;
      clearTimeout(cap);
      const elapsed=performance.now()-start;
      start=null;
      min=setTimeout(()=>{
        set(s=>s?{...s,reveal:true}:s);
        cleanup=setTimeout(()=>set(null),490);
      },Math.max(0,810-elapsed));
    };
    const open=e=>{
      reset();start=performance.now();
      set({name:e.detail,reveal:false});
      cap=setTimeout(finish,2200);
    };
    window.addEventListener('jr:product-switch',open);
    window.addEventListener('jr:product-ready',finish);
    return ()=>{reset();window.removeEventListener('jr:product-switch',open);window.removeEventListener('jr:product-ready',finish)};
  },[]);
  if(!phase)return null;
  return <div className={'jrx-switch'+(phase.reveal?' reveal':'')} role="status">
    <div className="jrx-field"/><div className="jrx-grid"/>
    <div className="jrx-wire" aria-hidden="true">{Array.from({length:6},(_,i)=>
      <span key={i} style={{'--delay':(120+42*i)+'ms'}}/>)}</div>
    <div className="jrx-scan" aria-hidden="true"/>
    <div className="jrx-core">
      <AIOrbAvatar size="lg" preset="ember" thinking/>
      <strong>Opening {phase.name}</strong>
      {Array.from({length:22},(_,i)=><i key={i} style={{'--angle':i*137+'deg','--distance':(64+(i*47)%116)+'px','--delay':((i*27)%210)+'ms'}}/>)}
    </div>
  </div>
}
