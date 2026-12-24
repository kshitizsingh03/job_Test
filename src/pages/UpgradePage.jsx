import {useConfirm} from '../components/ui/ConfirmAction.jsx';
import React,{useEffect,useState} from 'react';
import {Check,ArrowRight,LockKeyhole,X} from 'lucide-react';
import {useApp} from '../context/AppContext.jsx';
import {apiFetch} from '../services/apiClient.js';
import {SUBSCRIPTION_PLANS,checkoutSubscription} from '../services/paymentService.js';
import {useSteps} from '../useSteps.js';

export default function UpgradePage({suggested,onClose}){
  const {planId,subscription,studentDashboard,activateSubscription}=useApp();
  const ask=useConfirm();
  const {params,change}=useSteps();
  const [orders,setOrders]=useState([]);
  const [busy,setBusy]=useState(false);
  const [error,fail]=useState('');
  const [receipt,complete]=useState(null);
  const [currentPlans,setCurrentPlans]=useState(null);
  const plans=currentPlans||subscription.plans||SUBSCRIPTION_PLANS;
  const selected=plans.find(p=>p.id===(params.get('plan')||suggested||planId))||plans[1];
  const customer=studentDashboard?.user;
  const fields=studentDashboard?.profile?.intake?.personal;
  useEffect(()=>{
    let alive=true,sequence=0;
    const refresh=async()=>{
      const request=++sequence;
      try{
        const r=await apiFetch('/api/student/subscription');
        if(!alive||request!==sequence)return;
        if(r.plans?.length)setCurrentPlans(r.plans);
        setOrders(r.orders||[]);
      }catch(e){if(alive&&request===sequence)fail(e.message)}
    };
    refresh();
    window.addEventListener('focus',refresh);
    return ()=>{alive=false;window.removeEventListener('focus',refresh)};
  },[planId,!!onClose]);
  async function pay(){
    if(busy)return;
    if(planId===selected.id&&!(await ask('Extend your current plan by one month for ₹'+selected.priceInr+'?','Renew plan')))return;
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
    {!onClose&&<div className="plan-title"><h1>Get ready for your <em>dream role.</em></h1>
      <p>Build your resume, practice your skills, and plan your next step.</p>
      <span className="eyebrow">Compare monthly plans · Prices in INR</span></div>}
    <div className="plan-list">
      {plans.map(p=><button className="paper" aria-pressed={p===selected} key={p.id} disabled={busy}
        onClick={()=>{fail('');complete(null);if(p!==selected)onClose?change({plans:p.id,plan:null},true,'plans'):change({plan:p.id})}}>
        <span className="split"><b>{p.name}</b>{p===selected&&<Check size={17}/>}</span>
        <strong>₹{p.priceInr}</strong> / month
        <small>{onClose?p.resumeMonthlyLimit+' resumes per month':planId===p.id?'Current plan':'Monthly plan'}</small>
        {!onClose&&<span className="feature-lines"><b>{p.tagline}</b>{p.features.map(f=><span key={f}><Check size={14}/>{f}</span>)}</span>}
      </button>)}
    </div>
    <div className="paper stack">
      <h3>{onClose?'What’s included in ':'Selected plan · '}{selected.name}</h3>
      {onClose&&<ul>{selected.features.map(item=><li key={item}><Check size={16}/>{item}</li>)}</ul>}
      <div className="split"><b>{selected.resumeMonthlyLimit} resumes / month</b>
        {!selected.entitlements.jobPosts&&<small>Job Ready job posts are not included.</small>}
        {!!selected.mockInterviewMonthlyLimit&&<b>{selected.mockInterviewMonthlyLimit} AI interviews / month</b>}
      </div>
      {error&&<p role="alert">{error}</p>}{receipt&&<p role="status">Payment verified. {receipt.planName} is active.</p>}
      <div className="split"><small className="flexline"><LockKeyhole/>Pay {studentDashboard?.branding?.name||"your institution"} via Razorpay</small>
        <button className="cta" disabled={busy||(planId!=='free'&&planId!==selected.id)} onClick={pay}>
          {busy?'Waiting for payment…':planId===selected.id?'Renew · ₹'+selected.priceInr:planId!=='free'?'Available after expiry':'Continue · ₹'+selected.priceInr}<ArrowRight/>
        </button>
      </div>
    </div>
    <small>ATS scores are estimates. Applications do not guarantee interviews or offers.</small>
    {!onClose&&<section className="paper stack"><h3>Payment history</h3>
      {!orders.length&&!error&&<p>No payments yet.</p>}
      {orders.map(o=><div key={o.id} className="split"><span>{o.planName} · ₹{o.amountInr}</span>
        <small>{o.status} · {new Date(o.paidAt||o.createdAt).toLocaleDateString('en-IN')}</small></div>)}
    </section>}
  </section>;
}
