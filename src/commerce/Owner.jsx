import React,{useState,useEffect} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {ArrowRight,LayoutGrid,Building2,Wallet,ReceiptText,SlidersHorizontal,Plus,Search,ChevronRight,LogOut,RefreshCw,ArrowLeft,LockKeyhole,Pause,Play,Send,ShieldCheck,Copy,GraduationCap} from 'lucide-react';
import {useApp} from '../context/AppContext.jsx';
import {apiFetch} from '../services/apiClient.js';
import {useSteps} from '../useSteps.js';
import {useConfirm} from '../components/ui/ConfirmAction.jsx';
import {AIOrbAvatar} from '../components/ui/ai-orb-avatar.tsx';
import {Prices,Ledger,plans,cash,date,post,useTask,values} from './Panels.jsx';

function Orb({size='lg'}){return <AIOrbAvatar preset="ember" shape="circle" size={size}/>}
export function Entrance(){
  const {authUser:u}=useApp();
  const navigate=useNavigate();
  const choice=u.owner&&!u.ownerOnly;
  const [target,set]=useState(choice?'':u.owner?'/saas':'/admin');
  useEffect(()=>{
    if(!target)return;
    const skip=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer=setTimeout(()=>target==='/saas'?window.location.replace('/saas'):navigate(target,{replace:true}),skip?300:choice?1100:2850);
    return ()=>clearTimeout(timer);
  },[target,navigate,choice]);
  return <main className={'commerce co-intro'+(target?' depart':'')+(choice?' choosing':'')}>
    <div className="co-starfield" aria-hidden="true"/>
    <section>
      <div className="co-flight"><div className="co-friend"><Orb/></div></div>
      <h1>Hey, <em>{(u.name||'there').split(' ')[0]}!</em></h1>
      <p>{!target?'Where would you like to go?':target==='/saas'?'Opening your owner portal…':'Let’s get your workspace ready.'}</p>
      {target?<button className="co-skip" onClick={()=>target==='/saas'?window.location.replace('/saas'):navigate(target,{replace:true})}>Skip intro <ArrowRight size={15}/></button>:<div className="co-dest">
        <button onClick={()=>set('/saas')}><ShieldCheck/><b>SaaS dashboard</b><span>Clients, wallet and pricing</span><ArrowRight/></button>
        <button onClick={()=>set('/admin')}><GraduationCap/><b>Client dashboard</b><span>Manage the main workspace</span><ArrowRight/></button>
      </div>}
    </section>
  </main>;
}

const menu=[['Overview',LayoutGrid],['Clients',Building2],['Recharges',Wallet],['Activity',ReceiptText],['Pricing',SlidersHorizontal]];
const status=c=>c.paused?'Paused':c.balance<0?'Payment due':'Active';
const Status=({c})=><span className={'co-status '+(c.paused||c.balance<0?'warning':'')}>{status(c)}</span>;
export function Owner(){
  const {authUser:u,logout}=useApp();
  const [data,set]=useState(null),[error,fail]=useState('');
  const {params,visit}=useSteps();
  const tab=params.get('tab')||'Overview',slug=params.get('client');
  const go=(name,id)=>visit('/saas?tab='+name+(id?'&client='+id:''));
  const reload=async()=>{const d=await apiFetch('/api/owner/overview');set(d);fail('')};
  useEffect(()=>{
    const sync=()=>{if(!document.hidden)reload().catch(e=>fail(e.message))};
    sync();
    const t=setInterval(sync,60000);
    return ()=>clearInterval(t);
  },[]);
  useEffect(()=>{window.scrollTo(0,0)},[tab,slug]);
  async function save(body){
    const result=await post('owner/action',body);
    await reload();return result;
  }
  if(!data)return <main className="commerce co-wait"><Orb/><p>{error||'Opening your workspace…'}</p>
    {error&&<button className="co-btn" onClick={()=>reload().catch(e=>fail(e.message))}>Try again</button>}</main>;
  return <div className="commerce co-owner">
    <aside><div className="co-row co-mark"><i>JR</i><div>Job Ready<small>Owner portal</small></div></div>
      <nav>{menu.map(([name,Icon])=><button key={name} aria-current={tab===name?'page':undefined} onClick={()=>go(name)}><Icon/>{name}
        {name==='Recharges'&&!!data.requests.length&&<b>{data.requests.length}</b>}</button>)}
        <button aria-current={tab==='Support'?'page':undefined} onClick={()=>go('Support')}><Orb size="sm"/>AI support</button>
      </nav>
      <footer>{!u.ownerOnly&&<Link reloadDocument to="/enter"><LayoutGrid/> Switch workspace</Link>}<button onClick={()=>logout()}><LogOut/> Sign out</button></footer>
    </aside>
    <main>
      <header className="co-line"><span className="co-row"><LockKeyhole size={15}/>Owner access</span>
        <div className="co-row"><button className="co-pill" onClick={()=>reload().catch(e=>fail(e.message))}><RefreshCw size={14}/>Refresh</button><b>{u.name}</b></div>
      </header>
      <div className="co-content co-stack" key={tab+slug}>
        {error&&<div className="co-alert" role="alert">{error}</div>}
        <OwnerContent {...{data,tab,slug,go,save}}/>
      </div>
    </main>
  </div>;
}
export function OwnerContent({data:d,tab,slug,go,save}){
  const [q,search]=useState(''),[filter,filterBy]=useState('All clients');
  const [run,busy,msg]=useTask();
  const c=d.clients.find(c=>c.slug===slug);
  const add=<button className="co-btn" onClick={()=>go('Clients','new-client')}><Plus/>Add client</button>;
  const pick=c=>go('Clients',c.slug);
  if(tab==='Clients'&&slug==='new-client')return <>
    <button className="co-back" onClick={()=>go('Clients')}><ArrowLeft/>Clients</button><h1>Add a client</h1>
    <form className="co-card co-stack" onSubmit={e=>{
      e.preventDefault();const body=values(e);
      run(async()=>{const result=await save({...body,action:'create'});go('Clients',result.slug)});
    }}>
      <h2>Workspace details</h2><p>A private workspace starts with a zero balance and your standard plan costs.</p>
      <label>Company or college name<input required name="name" maxLength={100}/></label>
      <label>Workspace address<input required name="slug" pattern="[a-z][a-z0-9_]{2,30}" placeholder="college_name" maxLength={31}/>
      <small>3–31 characters. Start with a lowercase letter, then use lowercase letters, numbers or underscores. This address stays fixed.</small></label>
      <label>Client’s Google admin email<input type="email" name="email" required/><small>This account can set student prices and manage the institution.</small></label>
      {msg}<div><button className="co-btn" disabled={busy}>{busy?'Creating workspace…':'Create workspace'}<ArrowRight/></button></div>
    </form>
  </>;
  if(tab==='Clients'&&c)return <Detail {...{c,go,save,d}}/>;
  if(tab==='Support')return <Support/>;
  if(tab==='Recharges')return <><h1>Recharges</h1>
    <section className="co-card co-stack"><h2>Manual requests · {d.requests.length}</h2>
      <p>Check your bank statement before crediting any transfer. Each reference can be used once.</p>
      {!d.requests.length&&<p>No requests waiting for review.</p>}
      {d.requests.map(r=><Credit key={r.id} request={r} c={d.clients.find(c=>c.slug===r.slug)} save={save}/>)}</section>
    <section className="co-card co-stack"><h2>Credits received</h2><Ledger rows={d.journal.filter(r=>r.delta>0)} owner/></section></>;
  if(tab==='Activity')return <><h1>Activity</h1><section className="co-card co-stack"><div className="co-line"><h2>Recent transactions & changes</h2>
    <select aria-label="Filter workspace" value={filter} onChange={e=>filterBy(e.target.value)}><option>All clients</option>
      {d.clients.map(c=><option key={c.slug} value={c.slug}>{c.name}</option>)}</select></div><Ledger rows={d.journal.filter(r=>filter==='All clients'||r.slug===filter)} owner/></section></>;
  if(tab==='Pricing')return <><h1>Plan costs</h1>
    <section className="co-card co-stack"><h2>Standard monthly rates</h2>
      <p>Clients pay these amounts for each new activation or renewal. Custom rates stay in place. Students see only their institution’s selling price.</p>
      <Prices key={JSON.stringify(d.defaults)} rates={d.defaults} save={prices=>save({action:'defaults',prices})} button="Save standard rates"/>
    </section>
    <section className="co-card co-stack"><h2>Platform fee</h2><p>The first 60 active student accounts are included. From account 61, the wallet is debited ₹2,500 each month while the count remains above 60.</p></section>
    <ClientList rows={d.clients} pick={pick}/></>;
  const total=d.clients.reduce((n,c)=>n+c.active_count,0);
  const due=d.clients.filter(c=>c.balance<0);
  return <>
    <div className="co-line"><h1>{tab}</h1>{add}</div>
    {tab==='Overview'&&<>
      <section className="co-hero co-dark co-card">
        <svg viewBox="0 0 420 230" aria-hidden="true"><circle cx="283" cy="130" r="96" fill="#ffba80"/>
          <path d="M0 230Q100 98 200 163T420 40V230" fill="#539582"/><path d="M0 230L120 160L219 199L330 100L420 143V230" fill="#367263"/>
          <path d="M0 230Q93 167 215 206T420 147V230" fill="#102f2e"/><path d="M80 230Q114 194 229 192L330 100" fill="none" stroke="#ffe4ba" strokeWidth="2" strokeDasharray="6 8"/>
          <path d="M330 100V42" stroke="#193f39" strokeWidth="4"/><path d="M332 42L379 57L332 71" fill="#ea6633"/></svg>
        <span className="co-cap">Total recharges</span><strong className="co-amount">{cash(d.totals.credits/100)}</strong>
        <p>{cash(d.totals.usage/100)} used for plans and platform fees</p>
        <button onClick={()=>go('Recharges')}>Review requests · {d.requests.length} <ArrowRight size={17}/></button>
      </section>
      <div className="co-grid">{[['Client workspaces',d.clients.length],['Active students',total],['Outstanding dues',cash(due.reduce((n,c)=>n-c.balance/100,0))]].map(([label,value])=>
        <div className="co-card co-tile" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    </>}
    <section className="co-card co-stack">
      <div className="co-line"><h2>Client workspaces</h2><div className="co-row"><label className="co-search"><Search size={16}/><input aria-label="Search clients" placeholder="Find a client" value={q} onChange={e=>search(e.target.value)}/></label>
        <select aria-label="Status" value={filter} onChange={e=>filterBy(e.target.value)}>{['All clients','Active','Paused','Payment due'].map(f=><option key={f}>{f}</option>)}</select></div></div>
      <ClientList rows={d.clients.filter(c=>(filter==='All clients'||status(c)===filter)&&[c.name,c.contact,c.slug].join(' ').toLowerCase().includes(q.toLowerCase()))} pick={pick}/>
    </section>
    {tab==='Overview'&&<button className="co-card co-row" onClick={()=>go('Support')}><Orb size="sm"/>Ask about balances, admissions or plan costs <ArrowRight size={16}/></button>}
  </>;
}
function ClientList({rows,pick}){
  return <div className="co-table"><table><thead><tr><th>Organisation</th><th>Active students</th><th>Wallet</th><th>Rates</th><th>Admissions</th><th/></tr></thead>
    <tbody>{rows.map(c=><tr key={c.slug}><td><button onClick={()=>pick(c)}><b>{c.name}</b><small>{c.contact||c.slug}</small></button></td>
      <td>{c.active_count}</td><td>{cash(c.balance/100)}</td><td>{c.costs?'Custom':'Standard'}</td>
      <td><Status c={c}/></td><td><button className="co-pill" onClick={()=>pick(c)}>Manage<ChevronRight size={14}/></button></td></tr>)}</tbody>
  </table>{!rows.length&&<p>No matching clients.</p>}</div>;
}
function Credit({c,save,request:r}){
  const ask=useConfirm();
  const [run,busy,msg]=useTask();
  return <form className="co-stack co-sale" onSubmit={async e=>{
    e.preventDefault();const {amount,ref}=values(e),form=e.target;
    if(!await ask('Confirm you received '+cash(r?.amount||amount)+' for '+c.name+' with reference '+ref+'. This adds real wallet credit.','Confirm credit'))return;
    run(async()=>{await save({action:r?'approve':'credit',slug:c.slug,id:r?.id,amount,ref});form.reset();return 'Wallet credited.'});
  }}>
    {r&&<div className="co-line"><b>{c.name} · {cash(r.amount)}</b><small>Requested {date(r.created)}</small></div>}
    <div className="co-row">
      {!r&&<label>Amount (₹)<input type="number" min="1" max="10000000" required name="amount"/></label>}
      <label>Bank transfer reference<input name="ref" pattern="[A-Za-z0-9_\-]{5,90}" required placeholder="UTR or receipt ID"/></label>
      <button className="co-btn" disabled={busy}>Credit wallet</button>
      {r&&<button className="co-btn quiet" type="button" disabled={busy} onClick={async()=>{
        if(await ask('Decline this request from '+c.name+'?','Decline request',true))run(async()=>{await save({action:'decline',id:r.id,slug:c.slug})});
      }}>Decline</button>}
    </div>{msg}
  </form>;
}
function Detail({c,go,save,d}){
  const ask=useConfirm();
  const [run,busy,msg]=useTask();
  const action=(action,body={})=>save({slug:c.slug,action,...body});
  const url=(typeof window!=='undefined'?window.location?.origin||'':'')+(c.slug==='main'?'':'/c/'+c.slug);
  const request=d.requests.find(r=>r.slug===c.slug);
  return <>
    <button className="co-back" onClick={()=>go('Clients')}><ArrowLeft/>Clients</button>
    <div className="co-line"><div><h1>{c.name}</h1><p>{c.contact}</p></div><Status c={c}/></div>
    <div className="co-grid">{[['Wallet',cash(c.balance/100)],['Active students',c.active_count],['Next fee review',date(c.due)]].map(([label,value])=>
      <div className="co-card co-tile" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
    <section className="co-card co-stack"><h2>Workspace access</h2>
      {['/admin/login','/login'].map(p=><div key={p} className="co-line"><code>{url+p}</code>
        <button className="co-pill" onClick={()=>run(async()=>{await navigator.clipboard.writeText(url+p);return 'Address copied.'})}><Copy size={14}/>Copy {p==='/login'?'student':'admin'} link</button></div>)}
      <div className="co-line"><p>Existing students keep access. Payments remain available to admins.</p>
        <button disabled={busy} className="co-btn quiet" onClick={async()=>{
          if(await ask((c.paused?'Allow new admissions once all dues clear for ':'Pause new admissions for ')+c.name+'?',c.paused?'Resume admissions':'Pause admissions',!c.paused))
            run(async()=>{await action(c.paused?'resume':'pause');return 'Access updated.'});
        }}>{c.paused?<><Play/>Resume admissions</>:<><Pause/>Pause admissions</>}</button></div>{msg}
    </section>
    <section className="co-card co-stack"><h2>{request?'Review recharge request':'Add manual credit'}</h2>
      <p>Verify the transfer before adding credit.</p><Credit key={request?.id||'manual'} c={c} save={save} request={request}/></section>
    <section className="co-card co-stack"><div className="co-line"><h2>Wallet cost per month</h2><span className="co-pill">{c.costs?'Custom rates':'Standard rates'}</span></div>
      <Prices key={JSON.stringify(c.rates)} rates={c.rates} button="Save custom rates" save={prices=>action('costs',{prices})}/>
      {c.costs&&<button className="co-back" onClick={()=>run(async()=>{await action('costs',{inherit:true});return 'Standard rates restored.'})}>Restore standard rates</button>}
    </section>
    <section className="co-card co-stack"><div className="co-row"><LockKeyhole size={16}/><h2>Client selling prices</h2></div>
      <div className="co-grid">{plans.map(p=><div className="co-tile" key={p.id}><small>{p.name}</small><strong>{cash(c.retail[p.id])}</strong></div>)}</div><small>Read only · Managed by the client</small></section>
    <section className="co-card co-stack"><h2>Recent activity</h2><Ledger rows={d.journal.filter(r=>r.slug===c.slug)}/></section>
  </>;
}
function Support(){
  const [q,set]=useState(''),[answer,show]=useState('');
  const [run,busy,msg]=useTask();
  return <><h1>AI support</h1><section className="co-card co-stack co-support"><Orb/>
    <h2>What would you like to check?</h2>
    <p>Ask about wallet balances, plan costs or admissions. This assistant can read a billing summary and cannot change an account.</p>
    <div className="co-row">{['Which clients have dues?','Explain the 60-student rule','Summarise wallet usage'].map(a=><button className="co-pill" key={a} onClick={()=>set(a)}>{a}</button>)}</div>
    <form className="co-row" onSubmit={e=>{
      e.preventDefault();run(async()=>{show('');const r=await post('owner/assistant',{question:q});show(r.answer)});
    }}><input aria-label="Question" required maxLength={600} placeholder="Ask a billing question" value={q} onChange={e=>set(e.target.value)}/><button disabled={busy} className="co-btn">{busy?'Checking…':'Ask'}<Send/></button></form>
    {msg}{answer&&<div className="co-tile" style={{whiteSpace:'pre-wrap'}}>{answer}</div>}
  </section></>;
}
