import {createHmac,timingSafeEqual} from 'node:crypto';
import {campus,inCampus,inTransaction,query,queryOne,queryAll,newId} from '../db.js';
import {PLAN_CATALOG,resolveEffectivePlanId} from '../lib/plans.js';
import {check,money,activate,post,client,available,applyFee} from './platform.js';

function keys(kind){
  const env=process.env;
  if(kind==='student'&&campus()!=='main'){
    let all={};
    try{all=JSON.parse(env.CLIENT_RAZORPAY_JSON||'{}')}catch{}
    return Object.hasOwn(all,campus())?all[campus()]:{};
  }
  const p=kind==='student'?'RAZORPAY_':'PLATFORM_RAZORPAY_';
  return {keyId:env[p+'KEY_ID'],secret:env[p+'KEY_SECRET'],webhook:env[p+'WEBHOOK_SECRET']};
}
export function ready(kind){
  const k=keys(kind);
  return Boolean(k?.keyId&&k.secret&&(kind!=='student'||k.keyId!==keys('wallet').keyId));
}
function signature(secret,input,supplied){
  check(secret&&/^[0-9a-f]{64}$/i.test(String(supplied))&&timingSafeEqual(
    createHmac('sha256',secret).update(input).digest(),Buffer.from(supplied,'hex')),'Invalid payment signature.',403);
}
async function gateway(kind,path,body,custom){
  const k=keys(kind);
  check(ready(kind),'Online payments are currently unavailable. Contact your team.',503);
  const response=await (custom||fetch)('https://api.razorpay.com/v1/'+path,{
    headers:{Authorization:'Basic '+Buffer.from(k.keyId+':'+k.secret).toString('base64'),'Content-Type':'application/json'},
    method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)
  });
  check(response.ok,'Payment provider could not confirm this request. Please retry.',502);
  return response.json();
}
export async function checkout(userId,b,kind,custom){
  check(ready(kind),'Online payments are currently unavailable. Contact your team.',503);
  const student=kind==='student';
  const id=newId();
  const {amount,plan,user,label,reuse}=await inTransaction(async()=>{
    const row=await client(true);
    const user=await queryOne('SELECT * FROM users WHERE id=$1 AND active',[userId]);
    check(user&&((user.role==='student')===student),'Account not eligible.',403);
    let cost=0,amount,plan=null;
    if(student){
      plan=b.planId;
      check(Object.hasOwn(row.rates,plan),'Invalid subscription.');
      cost=row.rates[plan];amount=row.retail[plan];
      check(!b.expectedPrice||amount===b.expectedPrice,'Pricing changed. Refresh to review the new price.',409);
      const current=resolveEffectivePlanId(user);
      check(current==='free'||current===plan,'Please wait for your current plan to expire before changing plans.',409);
      check(!row.paused,'Online admissions are paused.',409);
      const existing=await queryOne(`SELECT * FROM jr_control.orders WHERE slug=$1 AND account=$2 AND kind='student'
        AND paid IS NULL AND created>now()-interval '20 minutes'`,[campus(),userId]);
      if(existing?.gateway&&existing.plan===plan&&existing.amount===amount)return {reuse:existing,amount,plan,user,label:row.name};
      check(!existing,'A checkout is pending. Resume that plan or try again in 20 minutes.',409);
      check((await available(row))>=cost,'Online enrolment is unavailable. Please contact your placement team.',409);
    }else{
      amount=money(b.amount);
      check(amount>=4000,'The minimum online recharge is ₹4,000.');
    }
    await query('INSERT INTO jr_control.orders(id,slug,kind,account,plan,cost,amount) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [id,campus(),kind,userId,plan,cost,amount]);
    return {amount,plan,user,label:student?row.name:'Job Ready'};
  });
  let data;
  if(reuse)data={id:reuse.gateway,amount:amount*100};
  else try{
    data=await gateway(kind,'orders',{amount:amount*100,currency:'INR',receipt:id,notes:{workspace:campus(),kind}},custom);
    check(data.id&&data.amount===amount*100,'Order was not accepted.',502);
  }catch(e){await query('DELETE FROM jr_control.orders WHERE id=$1 AND gateway IS NULL',[id]);throw e}
  if(!reuse)await query('UPDATE jr_control.orders SET gateway=$2 WHERE id=$1',[id,data.id]);
  return {mode:'razorpay',order:{keyId:keys(kind).keyId,razorpayOrderId:data.id,subscriptionOrderId:reuse?.id||id,
    amount:data.amount,currency:'INR',brand:label,planId:plan,description:student?PLAN_CATALOG[plan].name+' · One month':'Wallet recharge',
    customer:{name:user.name,email:user.email}}};
}
async function settle(kind,payment){
  return inTransaction(async()=>{
    const row=await client(true);
    const o=await queryOne('SELECT * FROM jr_control.orders WHERE gateway=$1 AND slug=$2 AND kind=$3 FOR UPDATE',
      [payment.order_id,campus(),kind]);
    check(o&&payment.id&&payment.status==='captured'&&payment.currency==='INR'&&payment.amount===o.amount*100,
      'Payment not yet confirmed. Check payment history before retrying.',409);
    if(o.paid)check(o.payment===payment.id,'This order has already been settled.',409);
    else{
      const user=await queryOne('SELECT * FROM users WHERE id=$1 FOR UPDATE',[o.account]);
      check(user,'Account needs reconciliation.',409);
      if(kind==='wallet')await post(row,'Online recharge',o.amount,user.email,payment.id,'recharge:'+payment.id);
      else await activate(row,user,o.plan,o.amount,o.cost,user.email,o.id,payment.id,o.gateway);
      await query('UPDATE jr_control.orders SET payment=$2,paid=now() WHERE id=$1',[o.id,payment.id]);
    }
    return {receipt:{id:o.id,paymentId:payment.id,planId:o.plan,planName:PLAN_CATALOG[o.plan]?.name,amountInr:o.amount}};
  });
}
export async function verify(userId,b,kind,custom){
  const o=await queryOne('SELECT * FROM jr_control.orders WHERE id::text=$1 AND account=$2 AND slug=$3 AND kind=$4',
    [b.subscriptionOrderId,userId,campus(),kind]);
  const id=String(b.razorpay_payment_id);
  check(o&&o.gateway&&o.gateway===b.razorpay_order_id&&/^pay_[a-zA-Z0-9]+$/.test(id),'Invalid order.',403);
  signature(keys(kind).secret,o.gateway+'|'+id,b.razorpay_signature);
  const p=await gateway(kind,'payments/'+id,null,custom);
  check(p.id===id&&p.order_id===o.gateway,'Payment does not match order.',403);
  return settle(kind,p);
}
export async function paymentEvent(raw,sig,kind){
  signature(keys(kind)?.webhook,raw,sig);
  check(ready(kind),'Payment account unavailable.',503);
  const event=JSON.parse(raw.toString());
  if(event.event!=='payment.captured')return {ignored:true};
  const p=event.payload?.payment?.entity;
  if(kind==='wallet'&&p?.order_id){
    const match=await queryOne("SELECT slug FROM jr_control.orders WHERE gateway=$1 AND kind='wallet'",[p.order_id]);
    if(match)return inCampus(match.slug,()=>settle(kind,p));
  }
  if(!p?.order_id||!(await queryOne('SELECT id FROM jr_control.orders WHERE gateway=$1 AND slug=$2 AND kind=$3',[p.order_id,campus(),kind])))
    return {ignored:true};
  return settle(kind,p);
}
export async function billingView(){
  return inTransaction(async()=>{
    const row=await client(true);
    await applyFee(row);
    const sales=await queryAll(`SELECT o.id,o.plan_name,o.amount_inr,o.paid_at,o.provider,o.razorpay_payment_id,
     u.id AS student_id,u.name,u.email,u.batch,u.enrolment,u.subscription_expires_at,
     coalesce(u.enrolment->>'phone',p.intake_json->'personal'->>'phone') AS phone
     FROM subscription_orders o JOIN users u ON u.id=o.user_id LEFT JOIN student_profiles p ON p.user_id=u.id
     WHERE o.status='paid' AND o.provider IN ('manual','razorpay')
     ORDER BY (u.batch='Unassigned') DESC,o.paid_at DESC LIMIT 300`);
    const journal=await queryAll('SELECT * FROM jr_control.journal WHERE slug=$1 ORDER BY id DESC LIMIT 200',[campus()]);
    const requests=await queryAll('SELECT * FROM jr_control.requests WHERE slug=$1 ORDER BY created DESC LIMIT 10',[campus()]);
    return {...row,available:await available(row),sales,journal,requests,online:ready('wallet'),checkout:ready('student')};
  });
}
