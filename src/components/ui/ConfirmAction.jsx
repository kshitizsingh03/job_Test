import React,{createContext,useContext,useEffect,useRef,useState} from 'react';
import {CircleHelp,X} from 'lucide-react';
import {useLocation} from 'react-router-dom';
import './ConfirmAction.css';

const Context=createContext(null);
export const useConfirm=()=>useContext(Context);
export function ConfirmActions({children}){
  const location=useLocation();
  const [item,set]=useState(null);
  const dialog=useRef(null);
  const pending=useRef(null);
  function ask(message,label='Confirm',danger=false){
    if(pending.current)return Promise.resolve(false);
    return new Promise(resolve=>{
      pending.current=resolve;
      set({message,label,danger});
    });
  }
  function finish(value){
    const resolve=pending.current;
    pending.current=null;
    dialog.current?.close();
    set(null);
    resolve?.(value);
  }
  useEffect(()=>{
    if(!item)return;
    const element=dialog.current;
    element.showModal();
    element.querySelector('[data-cancel]').focus();
    return ()=>element.close();
  },[item]);
  useEffect(()=>{if(pending.current)finish(false)},[location.key]);
  return <Context.Provider value={ask}>
    {children}
    {item&&<dialog className="jr-confirm" aria-labelledby="jr-decision" aria-describedby="jr-detail"
      ref={dialog} onCancel={e=>{e.preventDefault();finish(false)}} onClick={e=>{if(e.target===dialog.current)finish(false)}}>
      <div>
        <div className="decision-top"><span><CircleHelp size={22}/></span>
          <button type="button" aria-label="Close" onClick={()=>finish(false)}><X size={18}/></button></div>
        <h2 id="jr-decision">{item.label}</h2><p id="jr-detail">{item.message}</p>
        <div className="decision-controls">
          <button data-cancel onClick={()=>finish(false)}>Cancel</button>
          <button data-danger={item.danger} onClick={()=>finish(true)}>{item.label}</button>
        </div>
      </div>
    </dialog>}
  </Context.Provider>;
}
