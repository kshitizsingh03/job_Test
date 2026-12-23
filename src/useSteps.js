import { useLocation, useNavigate } from 'react-router-dom';

// URL state makes browser Back, Forward and the visible Back button agree.
export function useSteps() {
  return createSteps(useLocation(),useNavigate());
}

export function createSteps(location,navigate) {
  const params=new URLSearchParams(location.search);
  function visit(path,replace=false,layer='') {
    if(path===location.pathname+location.search)return;
    navigate(path,{replace,state:{inside:!replace||!!location.state?.inside,layer}});
  }
  function change(values,replace=false,layer='') {
    const next=new URLSearchParams(params);
    for(const [key,value] of Object.entries(values)){
      if(value==null||value===''||value===false)next.delete(key);
      else next.set(key,String(value));
    }
    visit(location.pathname+(next.size?'?'+next:''),replace,layer);
  }
  function close(key) {
    if(location.state?.layer===key)navigate(-1);
    else change({[key]:null},true);
  }
  function back(fallback='/'){
    if(location.state?.inside || (typeof window!=='undefined' && window.history?.state?.idx>0))navigate(-1);
    else navigate(fallback,{replace:true});
  }
  return {location,params,change,close,visit,back};
}
