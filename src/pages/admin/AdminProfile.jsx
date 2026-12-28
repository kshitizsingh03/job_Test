import React,{useState,useEffect} from 'react';
import {AtSign,Mail,Check,LogOut,ArrowUpRight,Save,Send,UserRound} from 'lucide-react';
import {apiFetch} from '../../services/apiClient.js';
import {useConfirm} from '../../components/ui/ConfirmAction.jsx';
import {useSteps} from '../../useSteps.js';

const post=(path,body={})=>apiFetch('/api/admin/'+path,{method:'POST',body:JSON.stringify(body)});

export function useMailProfile(){
  const [profile,setProfile]=useState(null);
  const [error,fail]=useState('');
  function reload(){
    fail('');
    return apiFetch('/api/admin/profile').then(r=>setProfile(r.profile)).catch(e=>fail(e.message));
  }
  useEffect(()=>{reload()},[]);
  return {profile,setProfile,error,reload};
}

export default function AdminProfile({mail,onSignOut,invite}){
  const {profile:p,error,reload,setProfile}=mail;
  const [working,busy]=useState(false);
  const [notice,set]=useState({});
  const ask=useConfirm();
  const {params}=useSteps();
  const [sender,choose]=useState('');
  if(!p)return <div className="desk"><section className="panel">
    {error?<p role="alert">{error} <button className="link" onClick={reload}>Retry</button></p>:<small>Loading profile…</small>}
  </section></div>;
  const selected=sender||p.sender;
  async function save(path,fields){
    busy(true);set({});
    try{
      const r=await post(path,fields);
      if(r.url){window.location.assign(r.url);return}
      setProfile(r.profile);choose('');
      set({ok:path==='profile'?'Profile saved.':'Gmail disconnected. Platform email is now your sender.'});
    }catch(e){set({error:e.message})}finally{busy(false)}
  }
  return <div className="desk">
    <form className="panel" onSubmit={e=>{
      e.preventDefault();
      save('profile',{...Object.fromEntries(new FormData(e.currentTarget)),sender:selected});
    }}>
      <div className="desk-bar"><UserRound/><h2>Admin details</h2></div>
      <small>Signed in as {p.loginEmail}. Changing your contact email keeps your sign-in the same.</small>
      <div className="desk-grid">
        <label>Full name<input name="name" required maxLength={90} defaultValue={p.name}/></label>
        <label>Company or college<input name="company" required maxLength={130} defaultValue={p.company}/></label>
        <label>Contact email<input name="email" required type="email" defaultValue={p.email}/></label>
        <label>Address<input name="address" required maxLength={350} defaultValue={p.address}/></label>
      </div>
      <div className="desk-bar"><Mail/><h2>Onboarding sender</h2></div>
      <small>Choose the address that students see on their invitation.</small>
      <div className="desk-grid sender-grid">
        <button type="button" className="panel" aria-pressed={selected==='platform'} onClick={()=>choose('platform')}>
          <span><Send size={18}/> Platform email {selected==='platform'&&<Check size={16}/>}</span>
          <small>{p.credits} of 100 free workspace emails left</small>
          <small>{p.platformReady?'One credit per accepted email':'Sender setup required on the server'}</small>
        </button>
        <button type="button" className="panel" aria-pressed={selected==='gmail'} disabled={!p.gmail} onClick={()=>choose('gmail')}>
          <span><AtSign size={18}/> My Gmail {selected==='gmail'&&<Check size={16}/>}</span>
          <small>{p.gmail||'Connect a Google account below'}</small><small>Uses your mailbox, no workspace credits</small>
        </button>
      </div>
      {params.get('mail')==='error'&&<p role="alert">Gmail wasn’t connected. Check your Google account permissions and try again.</p>}
      {params.get('mail')==='connected'&&p.gmail&&<p role="status">Gmail connected.</p>}
      <div className="desk-bar">
        <button type="submit" disabled={working} className="btn primary"><Save/>Save profile</button>
        {p.gmail?<button type="button" disabled={working} className="btn" onClick={async()=>{
          if(await ask('Remove access from this workspace and switch back to platform email?','Disconnect Gmail',true))save('gmail/disconnect');
        }}>Disconnect Gmail</button>:
          <button className="btn" type="button" disabled={working||!p.gmailReady} onClick={async()=>{
            if(await ask('Save any changes first. You’ll continue to Google to allow the platform to send invitations from your account.','Connect Gmail'))save('gmail/connect');
          }}>Connect Gmail <ArrowUpRight/></button>}
        {invite&&<button type="button" className="link" onClick={invite}>Invite a student</button>}
      </div>
      {!p.gmailReady&&<small>Gmail connection needs server configuration.</small>}
      {notice.ok&&<p role="status">{notice.ok}</p>}{notice.error&&<p role="alert">{notice.error}</p>}
    </form>
    <section className="panel desk-bar"><span style={{flex:1}}>Signed in as <b>{p.loginEmail}</b></span>
      <button className="btn" onClick={onSignOut}><LogOut/>Sign out</button>
    </section>
  </div>;
}
