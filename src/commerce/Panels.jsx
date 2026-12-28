import React,{useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowRight,ArrowUpRight,Check,Wallet,MoveUpRight,Building2,ImagePlus,RefreshCw} from 'lucide-react';
import {apiFetch} from '../services/apiClient.js';
import {checkoutSubscription} from '../services/paymentService.js';
import {useApp} from '../context/AppContext.jsx';
import {useConfirm} from '../components/ui/ConfirmAction.jsx';
import {PAID_PLAN_LIST} from '../../data/plans.js';
import {receiptAmount,rosterPlans} from '../../data/studentPlans.js';
import './commerce.css';

export const plans=PAID_PLAN_LIST;
export const cash=n=>Number(n).toLocaleString('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:0});
export const date=d=>d?new Date(d).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}):'—';
export const post=(path,body)=>apiFetch('/api/'+path,{method:'POST',body:JSON.stringify(body)});
export const values=e=>Object.fromEntries(new FormData(e.currentTarget));
export function useTask(){
  const [s,set]=useState({});
  const run=async (fn)=>{
    if(s.busy)return;
    set({busy:true});
    try{set({msg:await fn()})}catch(e){set({error:e.message||'Please try again.'})}
  };
  return [run,!!s.busy,s.error?<div className="co-alert" role="alert">{s.error}</div>:s.msg?<div role="status" className="co-alert good">{s.msg}</div>:null];
}
export function StudentLogo({branding:b}){
  return b?.logo?<img style={{maxWidth:157,height:38,objectFit:'contain'}} alt={b.name} src={b.logo}/>:<><i>J</i> Job Ready</>;
}
export function Prices({rates,other,save,button,disabled=false}){
  const [run,busy,msg]=useTask();
  return <form className="co-stack" onSubmit={e=>{
    e.preventDefault();const p=values(e);
    run(async()=>{await save(p);return other?null:'New prices saved.'});
  }}>
    <div className="co-grid">{plans.map(p=><label key={p.id}>{p.name}
      <input aria-label={p.name} required disabled={disabled||busy} type="number" min="1" max="10000000" name={p.id} defaultValue={rates[p.id]}/>
      {other&&<small>Wallet cost {cash(other[p.id])}</small>}
    </label>)}</div>
    {!disabled&&<div><button className="co-btn" disabled={busy}>{busy?'Saving…':button}<Check/></button></div>}{msg}
  </form>;
}
export function Ledger({rows,owner=false}){
  return <div className="co-table"><table><thead><tr><th>Date</th>{owner&&<th>Client</th>}<th>Activity</th><th>Details</th><th>Amount</th><th>Balance</th></tr></thead>
    <tbody>{rows.map(r=><tr key={r.id}>
      <td>{date(r.created)}<small>#{r.id}</small></td>{owner&&<td>{r.slug}</td>}
      <td><b>{r.kind}</b><small>{r.actor}</small></td><td>{r.detail||'—'}</td>
      <td style={{color:Number(r.delta)>0?'#08755a':'inherit'}}>{Number(r.delta)?cash(r.delta/100):'—'}</td><td>{cash(r.balance/100)}</td>
    </tr>)}</tbody></table>{!rows.length&&<p>Activity will appear here after the first transaction.</p>}</div>;
}
export function PaymentNotice({billing:b,open}){
  const due=b.balance<0;
  const count=new Set(b.sales.filter(s=>s.batch==='Unassigned').map(s=>s.student_id)).size;
  const note=b.paused?'Admissions are paused. Contact Job Ready.':due?cash(-b.balance/100)+' due. Recharge to resume admissions.':
    count?count+' paid student'+(count>1?'s':'')+' awaiting batch assignment.':
    b.active_count===60?'60 active students. Your next admission triggers the ₹2,500 monthly fee.':
    b.active_count>60&&b.balance<250000?'Keep ₹2,500 available for your next platform fee on '+date(b.due)+'.':'';
  return note?<button className="co-alert co-line" onClick={open}><Wallet size={17}/>{note}<strong>Payments →</strong></button>:null;
}
export function Manual({batch,selector,data,refresh}){
  const b=data.commerce;
  const [run,busy,msg]=useTask();
  const [plan,setPlan]=useState(''),[id,choose]=useState('');
  const [custom,setCustom]=useState(null);
  const ask=useConfirm();
  const selected=data.students.find(s=>s.id===id);
  const hasPlan=selected?.planId && selected.planId!=='free';
  const name=rosterPlans.find(p=>p.id===plan)?.name;
  const cost=b.rates[plan]||0;
  const retail=b.retail[plan]||0;
  const raw=custom??(plan?String(retail):'');
  const amount=receiptAmount(raw,retail);
  const discount=amount===null?null:retail-amount;
  const fee=!id&&b.active_count===60&&(!b.due||Date.parse(b.due)<=Date.now())?2500:0;
  const after=b.balance/100-cost-fee;
  const blocked=busy||!batch||!plan||hasPlan||b.paused||b.balance<0||cost>b.available||amount===null;

  async function submit(e){
    e.preventDefault();
    if(blocked)return;
    const form=e.currentTarget;
    const body=values(e);
    const review='Activate '+name+(cost?' for one month':'')+' for '+body.email+' in '+batch.name+'? '+
      'Received '+cash(amount)+(discount?' after a '+cash(discount)+' discount':'')+'. '+
      'Wallet debit '+cash(cost)+(fee?' plus the '+cash(fee)+' platform fee':'')+'. Balance after '+cash(after)+'.';
    if(!await ask(review,'Confirm enrolment'))return;
    run(async()=>{
      await post('admin/billing/admit',{...body,studentId:id,batchId:batch.id,planId:plan,
        amountReceived:amount,expectedRetail:retail,expectedCost:cost,expectedFee:fee});
      form.reset();choose('');setPlan('');setCustom(null);
      const note=name+' activated for '+body.email+' in '+batch.name+'. Received '+cash(amount)+'.';
      try{await refresh()}catch{return note+' Refresh the dashboard to see the updated balance.'}
      return note+' Share your student sign-in link.';
    });
  }

  return <section className="commerce co-card co-stack co-enrol">
    <div className="co-line"><div><h2>Manual enrolment</h2><p>Record a direct payment and activate a plan. The student signs in with Google.</p></div>
      <strong className="co-wallet"><Wallet size={16}/>{cash(b.available)} available</strong>
    </div>
    <form className="co-stack" onSubmit={submit} aria-busy={busy}>
      <fieldset className="co-stack" disabled={busy}>
        <div className="co-grid">
          {selector}
          <label>Student<select value={id} onChange={e=>{choose(e.target.value);setCustom(null);setPlan('')}}><option value="">New student</option>
            {data.students.map(s=><option key={s.id} value={s.id}>{s.name} · {s.planName||'Free'} · {s.email}</option>)}</select></label>
          <label>Monthly plan<select required value={plan} disabled={!!hasPlan} onChange={e=>{setPlan(e.target.value);setCustom(null)}}>
            <option value="">{hasPlan?selected.planName+' · Active':'Choose a plan'}</option><option value="free">Free</option>
            {plans.map(p=><option key={p.id} value={p.id}>{p.name} · {cash(b.retail[p.id])}</option>)}</select></label>
        </div>
        {hasPlan?<div className="co-alert" role="status">{selected.name} already has {selected.planName}. Use Assign to batch below to move them without another charge.</div>:<>
          <div key={id} className="co-grid">
            {[['name','Full name'],['email','Email address'],['phone','Phone number'],['college','College'],['stream','Stream']].map(([key,label])=>
              <label key={key}>{label}<input required readOnly={key==='email'&&!!id} name={key} type={key==='email'?'email':key==='phone'?'tel':'text'}
                defaultValue={selected?.[key]||selected?.onboarding?.[key]||''} maxLength={key==='email'?254:100}/></label>)}
            <div className="co-amount">
              <div className="co-line">
                <label htmlFor="enrol-amount">Amount received (₹)</label>
                {plan&&custom!==null&&amount!==retail&&<button className="co-reset" type="button" onClick={()=>setCustom(null)}>Reset to {cash(retail)}</button>}
              </div>
              <input id="enrol-amount" name="amountReceived" required disabled={!plan||plan==='free'}
                type="text" inputMode="numeric" maxLength={8} value={raw} onChange={e=>setCustom(e.target.value)}
                placeholder={plan?'Enter whole rupees':'Select a plan first'}
                aria-invalid={!!plan&&amount===null} aria-describedby="receipt-help"/>
              <small id="receipt-help">{!plan?'The plan price fills in automatically.':plan==='free'?'Free access has no plan charge.':
                amount===null?'Enter whole rupees from ₹0 to '+cash(retail)+'.':'Edit for this student only. The wallet cost stays fixed.'}</small>
            </div>
          </div>
          {plan&&<div className="co-review" aria-live="polite">
            <div><small>{name} · List price</small><strong>{cash(retail)}</strong></div>
            <div><small>Discount</small><strong>{discount===null?'—':cash(discount)}</strong></div>
            <div className="co-received"><small>Amount received</small><strong>{amount===null?'—':cash(amount)}</strong></div>
            <div><small>Wallet debit</small><strong>{cash(cost+fee)}</strong></div>
            <div><small>Balance after</small><strong>{cash(after)}</strong></div>
          </div>}
          <div className="co-line">
            <div>
              {!plan?<p>Choose a plan to preview the wallet debit.</p>:
                <p>{name}{cost?' · 1 month':''} · Wallet cost {cash(cost)}{fee>0&&' + ₹2,500 monthly platform fee'}</p>}
              {amount!==null&&amount<cost&&<small className="co-shortfall">You cover {cash(cost-amount)} of the plan cost.</small>}
              {fee>0&&after<0&&<small className="co-shortfall">After the platform fee, recharge to resume admissions.</small>}
              {plan&&cost>b.available&&<Link to="/admin/payments">Recharge your wallet to activate this plan →</Link>}
            </div>
            <button className="co-btn" disabled={!!blocked}>{busy?'Activating…':id?'Activate plan':'Add student'} <ArrowRight/></button>
          </div>
        </>}
      </fieldset>
    </form>{msg}
  </section>;
}
async function logo(file){
  if(!file||file.size>4000000||!['image/png','image/jpeg','image/webp'].includes(file.type))throw new Error('Choose a PNG, JPG or WebP under 4 MB.');
  const img=await createImageBitmap(file);
  const cv=document.createElement('canvas'),scale=Math.min(1,400/img.width,160/img.height);
  cv.width=Math.max(1,Math.round(img.width*scale));cv.height=Math.max(1,Math.round(img.height*scale));
  cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);img.close();
  return cv.toDataURL('image/png');
}
export function ClientSettings({data,refresh}){
  const {authUser}=useApp();
  const [run,busy,msg]=useTask();
  const b=data.commerce;
  const [saved,setSaved]=useState(false);
  if(!b)return null;
  const canEdit=authUser?.canSetPricing===true;
  const canBrand=authUser?.canEditBranding===true;
  async function save(body){await post('admin/billing/settings',body);await refresh()}
  function upload(file){run(async()=>{await save({action:'logo',logo:file?await logo(file):''});return 'Student branding updated.'})}
  return <div className="commerce co-stack">
    <section className="co-card co-stack" onChange={()=>setSaved(false)}>
      <h2>Student pricing</h2><p>Set your monthly selling prices in INR. Only your wallet cost goes to Job Ready.</p>
      <Prices key={JSON.stringify(b.retail)} rates={b.retail} other={b.rates} disabled={!canEdit} button="Save student prices" save={async prices=>{
        await save({action:'retail',prices});
        setSaved(true);
      }}/>
      {saved&&<small role="status">Student prices saved. Your wallet costs are unchanged.</small>}
      {!canEdit&&<small>Use Google sign-in with your client admin account to edit prices.</small>}
    </section>
    <section className="co-card co-stack"><h2>Student branding</h2>
      <div className="co-line"><div>{b.logo?<StudentLogo branding={b}/>:<Building2/>}<p>Displayed on the student dashboard and welcome screen. Admin pages keep the Job Ready logo.</p></div>
        {canBrand&&<div className="co-row"><label className="co-btn"><ImagePlus/>Upload logo<input hidden type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>{if(e.target.files[0])upload(e.target.files[0]);e.target.value=''}}/></label>
        {b.logo&&<button className="co-btn quiet" disabled={busy} onClick={()=>upload(null)}>Remove</button>}</div>}</div>{msg}
      <small>Student sign-in</small><code>{typeof window!=='undefined'&&window.location?.origin}{b.slug==='main'?'':'/c/'+b.slug}/login</code>
    </section>
  </div>;
}
export function ClientPayments({data,refresh,assign,walletOnly=false}){
  const b=data.commerce;
  const [run,busy,msg]=useTask();
  const [amount,setAmount]=useState('4000');
  const [query,search]=useState('');
  const [tab,setTab]=useState('Student payments');
  const ask=useConfirm();
  if(!b)return <p>Loading payment details…</p>;
  const pending=b.requests.find(r=>r.status==='Pending');
  const batches=data.batches.filter(g=>g.name.toLowerCase()!=='unassigned');
  async function recharge(manual){
    if(!await ask(manual?'Send a manual request for '+cash(amount)+'? Credit is added after payment is confirmed.':'Pay '+cash(amount)+' for your wallet?',manual?'Send request':'Proceed to checkout'))return;
    run(async()=>{
      if(manual)await post('admin/billing/settings',{action:'request',amount});
      else await checkoutSubscription({topup:Number(amount)});
      await refresh();return manual?'Request sent. Contact support to arrange your transfer.':'Recharge verified and credited.';
    });
  }
  return <div className="commerce co-stack">
    <div className="co-pair">
      <section className="co-card co-dark co-stack">
        <div className="co-line"><span className="co-cap">Workspace wallet</span><Wallet/></div>
        <strong className="co-amount">{cash(b.balance/100)}</strong>
        <p>{b.paused?'New admissions are paused.':b.balance<0?'Recharge to clear your dues and resume admissions. Existing students retain access.':cash(b.available)+' available after pending checkouts.'}</p>
        {!walletOnly&&<><div className="co-track"><i style={{width:Math.min(100,b.active_count/60*100)+'%'}}/></div>
        <div><b>{b.active_count} active students</b><p>First 60 included. Above 60, ₹2,500 per month.</p>
        {b.due&&<small>Next fee review · {date(b.due)}</small>}</div>
      </>}
      </section>
      <section className="co-card co-stack"><h2>Recharge wallet</h2>
        <label>Amount in rupees<input type="number" min="1" max="10000000" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
        <div className="co-row">{[4000,5000,10000].map(n=><button key={n} className="co-pill" onClick={()=>setAmount(String(n))}>{cash(n)}</button>)}</div>
        <div className="co-row"><button className="co-btn" disabled={!b.online||busy||Number(amount)<4000} onClick={()=>recharge(false)}>Pay online <ArrowUpRight/></button>
          <button className="co-btn quiet" disabled={busy||!!pending||Number(amount)<1} onClick={()=>recharge(true)}>Request manual credit</button></div>
        <small>{b.online?'Online minimum ₹4,000.':'Online recharge is not configured yet.'} Manual requests start at ₹1.</small>
        {b.requests[0]&&<b>Latest request · {cash(b.requests[0].amount)} · {b.requests[0].status}</b>}
      </section>
    </div>
    {msg}
    {walletOnly?<section className="co-card co-stack"><h2>Wallet history</h2><Ledger rows={b.journal}/></section>:<>
    <section className="co-card co-stack"><div className="co-line"><h2>Monthly plan costs</h2><Link to="/admin/settings">Student prices <MoveUpRight size={14}/></Link></div>
      <div className="co-grid">{plans.map(p=><div className="co-tile" key={p.id}><small>{p.name}</small><strong>{cash(b.rates[p.id])}</strong><small>You sell for {cash(b.retail[p.id])}</small></div>)}</div>
      <small>{b.checkout?'Students pay your Razorpay account.':'Student checkout is waiting for your payment account.'} Job Ready deducts the plan cost from your wallet once per activation.</small>
    </section>
    <section className="co-card co-stack"><div className="co-line"><div className="co-row">{['Student payments','Wallet history'].map(t=>
      <button key={t} className="co-pill" aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div><button className="co-pill" onClick={()=>run(refresh)}><RefreshCw size={14}/>Refresh</button></div>
      {tab==='Wallet history'?<Ledger rows={b.journal}/>:<>
        {!b.sales.length&&<p>No student payments yet.</p>}
        {b.sales.length>0&&<input type="search" value={query} onChange={e=>search(e.target.value)} placeholder="Search by student, email or payment ID" aria-label="Search payments"/>}
        {b.sales.filter(s=>[s.email,s.name,s.razorpay_payment_id].join(' ').toLowerCase().includes(query.trim().toLowerCase())).map(s=><div key={s.id} className="co-line co-sale">
          <div><b>{s.name}</b><small>{[s.email,s.phone].filter(Boolean).join(' · ')}</small><small>{s.provider==='manual'?'Manual activation':s.razorpay_payment_id} · {date(s.paid_at)}</small></div>
          <div><b>{s.plan_name} · {cash(s.amount_inr)}</b>
            {s.enrolment?.manualQuote?.orderId===s.id && s.enrolment.manualQuote.listPriceInr>s.amount_inr &&
              <small>{cash(s.enrolment.manualQuote.listPriceInr-s.amount_inr)} discount · List {cash(s.enrolment.manualQuote.listPriceInr)}</small>}
            <small>Current expiry · {date(s.subscription_expires_at)}</small></div>
          {s.batch!=='Unassigned'?<span className="co-pill">{s.batch}</span>:!batches.length?<Link to="/admin/learners">Create a batch →</Link>:
            <form className="co-row" onSubmit={async e=>{
              e.preventDefault();const {batch}=values(e);
              if(await ask('Assign '+s.email+' to '+batches.find(g=>g.id===batch).name+' without another charge?','Assign batch'))run(async()=>{await assign(s.student_id,batch);return 'Batch assigned.'});
            }}><select name="batch" required aria-label="Batch" defaultValue=""><option value="">Choose batch</option>{batches.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select>
            <button className="co-btn" disabled={busy}>Assign</button></form>}
        </div>)}</>}
    </section>
    </>}
  </div>;
}
