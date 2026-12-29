import React,{Suspense,useCallback,useEffect,useState} from 'react';
import Login,{DashboardChoice} from './Entry';
import LmsLoader from './LmsLoader';
import {useAppearance} from './Appearance';
export {Login};

const Workspace=React.lazy(()=>import('./StudentWorkspace'));
export default function Student({api,leave,initial}){
  const [data,set]=useState(),[error,fail]=useState(''),[rev,reload]=useState(0);
  const refresh=useCallback(()=>reload(n=>n+1),[]);
  useEffect(()=>{
    const ctl=new AbortController();
    api.load(ctl.signal).then(d=>{
      if(!ctl.signal.aborted){set(d);fail('')}
    }).catch(e=>{
      if(ctl.signal.aborted)return;
      if([401,403].includes(e.status))set(null);
      fail(e.status===401?'login':e.message||'Could not load courses. Try again.');
    });
    return ()=>ctl.abort();
  },[api,rev]);

  useEffect(()=>{
    window.addEventListener('focus',refresh);
    return ()=>window.removeEventListener('focus',refresh);
  },[refresh]);

  if(api.password&&window.location.hash==='#setup')return <Login api={api} error="login"/>;
  if(!data||error)return <Login api={api} error={error} retry={()=>{fail('');refresh()}}/>;
  // A changed Google identity must not inherit a previous account's dashboard or notebook state.
  return <Entry key={data.user.email||'preview'} {...{api,data,leave,initial,rev,refresh}}/>;
}

function Entry({api,data,leave,initial,rev,refresh}){
  const [entered,enter]=useState(false),[notice,warn]=useState('');
  const look=useAppearance(data.user.email);
  const signOut=()=>Promise.resolve().then(leave).catch(e=>warn(e.message));
  // Both /learn and /login consult the live API. Never infer access from a URL hint or saved preference.
  if(data.jobReady&&!api.readOnly&&!entered&&!(api.demo&&api.startPage)){
    return <DashboardChoice jobTier={data.jobTier} email={data.user.email} openJob={api.openJob}
      style={look.style} notice={notice} leave={signOut} openLMS={()=>{
        if(!api.demo){
          const url=new URL(window.location.href);
          url.searchParams.delete('choose');
          window.history.replaceState(window.history.state,'',url);
        }
        enter(true);
      }}/>;
  }
  return <Suspense fallback={<LmsLoader style={look.style}/>}>
    <Workspace {...{data,api,initial,rev,refresh,look,notice}} leave={signOut}/>
  </Suspense>;
}
