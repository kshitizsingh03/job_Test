import React,{useEffect,useRef,useState} from 'react';
import {Check,X} from 'lucide-react';
import './appearance.css';

// The first two stops drive the character. Separate dark stops keep small text legible.
const colours={
  Ember:['#f57038','#ffc275','#c24916','#993510','#742c20','#fff0e5'],
  Ocean:['#297cf6','#7ce3fc','#1d5fc7','#184d9b','#193463','#e8f3ff'],
  Iris:['#8861f9','#e9adff','#6742ca','#5432ad','#372469','#f1edff'],
  Berry:['#ea477e','#ffa9a2','#b92762','#9c2454','#66163a','#ffedf4'],
  Forest:['#1bb782','#91f6c4','#09755d','#05634e','#163e38','#e3f8ef'],
  Marine:['#159dae','#82e5f5','#036979','#075867','#123843','#e6f9fc']
};
const defaults={colour:'Ember',hidden:false,still:false};

function read(key){
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    if(saved&&Object.hasOwn(colours,saved.colour))return {colour:saved.colour,hidden:!!saved.hidden,still:!!saved.still};
  }catch{}
  return defaults;
}
export function useAppearance(email,admin=false){
  const campus=window.location.pathname?.match(/^\/c\/([^/]+)/)?.[1]||'main';
  const key=JSON.stringify(['lms.look.v1',campus,admin?'admin':'learn',email?.toLowerCase()]);
  const [cache,set]=useState(()=>({key,value:email?read(key):defaults}));
  const [opened,show]=useState(false),[temporary,temporaryOnly]=useState(false);
  const prefs=cache.key===key?cache.value:email?read(key):defaults;
  const [accent,light,button,ink,deep,tint]=colours[prefs.colour];
  const style={'--lms-color':accent,'--lms-light':light,'--lms-btn':button,'--lms-ink':ink,
    '--lms-deep':deep,'--lms-tint':tint,'--lms-gradient':'linear-gradient(125deg,'+button+' 5%,'+ink+')'};
  function update(patch){
    const value={...prefs,...patch};
    set({key,value});
    if(email)try{localStorage.setItem(key,JSON.stringify(value))}catch{temporaryOnly(true)}
  }
  return {prefs,style,update,opened,show,temporary,admin,accent,light};
}

export function AppearanceDialog({look}){
  const {prefs,show,update,temporary,admin}=look;
  const ref=useRef(null);
  useEffect(()=>{
    const el=ref.current;
    if(el.showModal)el.showModal();
    else el.setAttribute('open','');
    return ()=>el.close?.();
  },[]);
  return <dialog ref={ref} className="lms-settings" aria-labelledby="look-title"
    onCancel={()=>show(false)} onClick={e=>{if(e.target===ref.current)show(false)}}>
    <div>
      <div className="lms-setting-title"><h2 id="look-title">{admin?'LMS appearance':'AIMO & appearance'}</h2>
        <button autoFocus aria-label="Close settings" onClick={()=>show(false)}><X size={19}/></button></div>
      <p>{admin?'Personalise your admin workspace.':'Pick a colour for AIMO and your learning space.'}</p>
      <div className="lms-swatches" role="group" aria-label="Theme colour">
        {Object.entries(colours).map(([name,[a,b]])=>
          <button key={name} aria-pressed={name===prefs.colour} onClick={()=>update({colour:name})}>
            <span style={{background:'linear-gradient(135deg,'+b+','+a+' 70%)'}}>{name===prefs.colour&&<Check size={18}/>}</span>{name}
          </button>)}
      </div>
      {!admin&&<>
        <label>Show AIMO<input type="checkbox" checked={!prefs.hidden} onChange={e=>update({hidden:!e.target.checked})}/></label>
        <label>Animate during interviews<input type="checkbox" disabled={prefs.hidden} checked={!prefs.still} onChange={e=>update({still:!e.target.checked})}/></label>
      </>}
      <p>{temporary?'Storage unavailable. Changes last until you leave.':'Saved for this account on this browser.'}</p>
      <button className="lms-done" onClick={()=>show(false)}>Done</button>
    </div>
  </dialog>;
}
