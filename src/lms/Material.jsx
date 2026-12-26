import React,{useEffect,useState} from 'react';

export default function Material({api,item,finish}){
  const [src,set]=useState(''),[error,fail]=useState('');
  const {kind,id,url}=item;
  useEffect(()=>{
    if(!['video','audio','pdf','image'].includes(kind))return;
    let active=true,object;
    Promise.resolve(api.media(id)).then(u=>{
      object=u;
      if(active)set(u);
      else if(u.startsWith('blob:'))URL.revokeObjectURL(u);
    }).catch(e=>fail(e.message));
    return ()=>{active=false;if(object?.startsWith('blob:'))URL.revokeObjectURL(object)};
  },[api,kind,id]);
  if(error)return <p role="alert">{error}</p>;
  if(url&&url.startsWith('https://'))return <a className="btn lm-resource" href={url} target="_blank" rel="noopener noreferrer">
    {kind==='youtube'?'Watch on YouTube':'Open resource'} ↗</a>;
  if(!src)return null;
  const bad=()=>fail('File unavailable. Refresh the page or check the media format.');
  if(kind==='pdf')return <a className="btn lm-resource" href={src} target="_blank" rel="noopener noreferrer">Open PDF ↗</a>;
  if(kind==='image')return <img className="lm-resource-image" src={src} alt={item.name} onError={bad}/>;
  if(kind==='audio')return <audio controls className="lm-resource" src={src} onEnded={finish} onError={bad}/>;
  return <video controls playsInline preload="metadata" src={src} onEnded={finish} onError={bad}/>;
}
