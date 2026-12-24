const path=typeof window==='undefined'?'':window.location?.pathname||'';
export const campus=path.match(/^\/c\/([a-z][a-z0-9_]{2,30})(?:\/|$)/)?.[1]||'main';
export const base=campus==='main'?'/':'/c/'+campus;
export const apiHeaders={'X-Campus':campus};
