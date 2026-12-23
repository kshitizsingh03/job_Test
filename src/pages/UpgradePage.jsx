import React,{useEffect,useState} from 'react';
import {Check,ArrowRight,LockKeyhole,X} from 'lucide-react';
import {useApp} from '../context/AppContext.jsx';
import {apiFetch} from '../services/apiClient.js';
import {SUBSCRIPTION_PLANS,checkoutSubscription} from '../services/paymentService.js';
import {useSteps} from '../useSteps.js';

export default function UpgradePage({suggested,onClose}){
  const {planId,subscription,studentDashboard,activateSubscription}=useApp();
  const {params,change}=useSteps();
  const [orders,setOrders]=useState([]);
  const [busy,setBusy]=useState(false);
  const [error,fail]=useState('');
  const [receipt,complete]=useState(null);
  const selected=SUBSCRIPTION_PLANS.find(p=>p.id===(params.get('plan')||suggested))||SUBSCRIPTION_PLANS[1];
  const customer=studentDashboard?.user;
  const fields=studentDashboard?.profile?.intake?.personal;
  useEffect(()=>{
    if(!onClose)apiFetch('/api/student/subscription').then(r=>setOrders(r.orders||[])).catch(e=>fail(e.message));
  },[planId,!!onClose]);
  async function pay(){
    if(busy||planId===selected.id)return;
    setBusy(true);fail('');
    try{
      const saved=await checkoutSubscription({plan:selected,customer:{name:customer?.name,email:customer?.email,phone:fields?.phone}});
      await activateSubscription(saved);complete(saved);
    }catch(err){fail(err.message)}finally{setBusy(false)}
  }
  return <section className="plan-space stack">
    <div className="split"><div><span className="eyebrow">Current plan · {subscription.planName||'Free'}</span>
      <h2>{onClose?'Choose a plan':'Plans & payments'}</h2></div>
      {onClose&&<button type="button" className="soft" disabled={busy} aria-label="Close plans" onClick={onClose}><X/></button>}
    </div>
    <div className="plan-list">
      {SUBSCRIPTION_PLANS.map(p=><button className="paper" aria-pressed={p===selected} key={p.id} disabled={busy}
        onClick={()=>{fail('');complete(null);if(p!==selected)onClose?change({plans:p.id,plan:null},true,'plans'):change({plan:p.id})}}>
        <span className="split"><b>{p.name}</b>{p===selected&&<Check size={17}/>}</span>
        <strong>₹{p.priceInr}</strong> / month
        <small>{planId===p.id?'Current plan':p.resumeMonthlyLimit? p.resumeMonthlyLimit+' resumes per month':'Unlimited resumes'}</small>
      </button>)}
    </div>
    <div className="paper stack">
      <h3>What’s included in {selected.name}</h3>
      <ul>{selected.features.map(item=><li key={item}><Check size={16}/>{item}</li>)}</ul>
      <div className="split"><b>{selected.jobApplyMonthlyLimit} applications / month</b>
        {!!selected.mockInterviewMonthlyLimit&&<b>{selected.mockInterviewMonthlyLimit} AI interviews / month</b>}
      </div>
      {error&&<p role="alert">{error}</p>}{receipt&&<p role="status">Payment verified. {receipt.planName} is active.</p>}
      <div className="split"><small className="flexline"><LockKeyhole/>Checkout with Razorpay</small>
        <button className="cta" disabled={busy||planId===selected.id} onClick={pay}>
          {busy?'Waiting for payment…':planId===selected.id?'Current plan':'Continue · ₹'+selected.priceInr}<ArrowRight/>
        </button>
      </div>
    </div>
    {!onClose&&<section className="paper stack"><h3>Payment history</h3>
      {!orders.length&&!error&&<p>No payments yet.</p>}
      {orders.map(o=><div key={o.id} className="split"><span>{o.planName} · ₹{o.amountInr}</span>
        <small>{o.status} · {new Date(o.paidAt||o.createdAt).toLocaleDateString('en-IN')}</small></div>)}
    </section>}
  </section>;
}
