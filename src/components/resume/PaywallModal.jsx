import React,{useEffect,useRef} from 'react';
import UpgradePage from '../../pages/UpgradePage.jsx';
import {useSteps} from '../../useSteps.js';

export default function PaywallModal({open,defaultPlanId,onClose}){
  const {params,change,close,location}=useSteps();
  const plan=params.get('plans');
  const panel=useRef(null);
  useEffect(()=>{
    if(open){change({plans:defaultPlanId||'pro_400',plan:null},false,'plans');onClose()}
  },[open,defaultPlanId]);
  function dismiss(){
    if(location.state?.layer!=='plans'||!location.state?.inside)change({plans:null,plan:null},true);
    else close('plans');
  }
  useEffect(()=>{
    if(!plan)return;
    const last=document.activeElement, old=document.body.style.overflow;
    document.body.style.overflow='hidden';panel.current?.focus();
    return ()=>{document.body.style.overflow=old;last?.focus?.()};
  },[plan]);
  if(!plan)return null;
  return <div className="plans-overlay" role="presentation">
    <div role="dialog" aria-modal="true" aria-label="Choose a plan" ref={panel} tabIndex={-1} className="paper" onKeyDown={e=>{
      if(e.key==='Escape'&&!document.querySelector('.razorpay-container'))dismiss();
      if(e.key==='Tab'){
        const buttons=panel.current.querySelectorAll('button:not(:disabled)');
        const first=buttons[0],last=buttons[buttons.length-1];
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
      }
    }}><UpgradePage suggested={plan} onClose={dismiss}/></div>
  </div>;
}
