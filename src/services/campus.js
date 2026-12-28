const path=typeof window==='undefined'?'':window.location?.pathname||'';
export const campus=path.match(/^\/c\/([a-z][a-z0-9_]{2,30})(?:\/|$)/)?.[1]||'main';
export const base=campus==='main'?'/':'/c/'+campus;
export function portal(){
  const route=typeof window==='undefined'?'':window.location.pathname.slice(base==='/'?0:base.length);
  if(/^\/learn\/?$/.test(route))return 'learn';
  if(/^\/saas(?:\/|$)/.test(route))return 'owner';
  return /^\/(admin|enter)(?:\/|$)/.test(route)?'admin':'student';
}
export const apiHeaders={'X-Campus':campus,get 'X-Portal'(){return portal()}};
