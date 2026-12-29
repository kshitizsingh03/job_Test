import React,{useState} from 'react';
import {ArrowRight} from 'lucide-react';

export default function PasswordEntry({signIn}){
  const [setup,mode]=useState(location.hash==='#setup');
  const [busy,lock]=useState(false),[error,fail]=useState('');
  async function submit(e){
    e.preventDefault();
    if(busy)return;
    const {email,password,code,repeat}=Object.fromEntries(new FormData(e.currentTarget));
    if(setup&&password!==repeat){fail('The passwords do not match.');return}
    lock(true);fail('');
    try{
      await signIn({setup,email,password,code});
      history.replaceState(null,"",location.pathname);
      location.reload();
    }catch(err){fail(err.message);lock(false)}
  }
  return <form className="learn-password" onSubmit={submit}>
    <label>LMS login ID<input required type="email" name="email" autoComplete="username" maxLength={190} placeholder="Your enrolled email"/></label>
    {setup&&<label>Temporary password<input required type="password" name="code" autoComplete="one-time-code" placeholder="From the most recent invitation"/></label>}
    <label>{setup?'Choose a new password':'LMS password'}
      <input key={String(setup)} required type="password" name="password" minLength={12} maxLength={72}
        autoComplete={setup?'new-password':'current-password'} placeholder={setup?'At least 12 characters':'Enter your password'}/>
    </label>
    {setup&&<label>Confirm new password<input required type="password" name="repeat" autoComplete="new-password"/></label>}
    {error&&<p role="alert">{error}</p>}
    <button className="go" type="submit" disabled={busy}>{busy?'Signing in…':setup?'Set password and sign in':'Sign in to LMS'}<ArrowRight/></button>
    <button type="button" disabled={busy} className="password-mode" onClick={()=>{
      history.replaceState(history.state,'',location.pathname+(setup?'':'#setup'));mode(!setup);fail('');
    }}>{setup?'Use my existing password':'Use a temporary password'}</button>
    {setup&&<span>Expired or missing? Ask your institute to resend the invitation. The latest temporary password works once for 24 hours.</span>}
  </form>;
}
