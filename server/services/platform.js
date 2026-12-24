import {receiptAmount} from '../../data/studentPlans.js';
import {campus,inCampus,inTransaction,provisionSchema,query,queryOne,queryAll,newId} from '../db.js';
import {ApiError,callLlm} from '../lib/llm.js';
import {PAID_PLAN_LIST,PLAN_CATALOG,resolveEffectivePlanId} from '../lib/plans.js';

export const OWNER='kshitizsinghgkp@gmail.com';
export function check(ok,message,code=400){if(!ok)throw new ApiError(code,message)}
const trim=(x,n=100)=>String(x??'').trim().slice(0,n);
export function money(x){
  check(['number','string'].includes(typeof x)&&/^\d+$/.test(String(x).trim()),'Enter a positive whole amount.');
  const n=Number(x);
  check(Number.isSafeInteger(n)&&n>0&&n<=10000000,'Enter whole rupees from ₹1 to ₹1,00,00,000.');
  return n;
}
function prices(p){return Object.fromEntries(PAID_PLAN_LIST.map(({id})=>[id,money(p?.[id])]))}
export async function client(lock=false){
  const row=await queryOne(`SELECT c.*,coalesce(costs,r.prices) AS rates FROM jr_control.clients c
    CROSS JOIN jr_control.rates r WHERE slug=$1`+(lock?' FOR UPDATE OF c':''),[campus()]);
  check(row,'Workspace not found.',404);
  return row;
}
export async function brand(){
  const {name,logo,retail}=await client();
  return {name,logo,plans:PAID_PLAN_LIST.map(plan=>({...plan,priceInr:retail[plan.id]}))};
}
// Ledger writes and the mirrored dashboard balance always commit in the same transaction.
export async function post(row,kind,rupees,actor,detail='',ref=newId()){
  const amount=rupees*100;
  const balance=Number(row.balance)+amount;
  const entry=await queryOne(`INSERT INTO jr_control.journal(slug,kind,delta,balance,ref,actor,detail)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(ref) DO NOTHING RETURNING id`,
    [campus(),kind,amount,balance,ref,actor,detail]);
  check(entry,'This reference has already been recorded.',409);
  if(amount){
    await query('UPDATE jr_control.clients SET balance=$2 WHERE slug=$1',[campus(),balance]);
    await query("UPDATE workspace_billing SET credit_paise=$1,updated_at=now() WHERE workspace_id='default'",[balance]);
    row.balance=balance;
  }
}
async function countStudents(row){
  const {n}=await queryOne("SELECT count(*)::int AS n FROM users WHERE role='student' AND active");
  if(n!==row.active_count){
    await query('UPDATE jr_control.clients SET active_count=$2 WHERE slug=$1',[campus(),n]);
    row.active_count=n;
  }
  return n;
}
export async function applyFee(row){
  const n=await countStudents(row);
  if(n<=60 || (row.due && new Date(row.due)>new Date()))return;
  const {due}=await queryOne(`UPDATE jr_control.clients SET due=now()+interval '1 month'
    WHERE slug=$1 RETURNING due`,[campus()]);
  row.due=due;
  await post(row,'Platform fee',-2500,'system',n+' active students · 1 month','fee:'+campus()+':'+new Date(due).toISOString());
}
export async function assertAdmission(row){
  await applyFee(row);
  check(!row.paused,'New admissions are paused. Contact Job Ready.',403);
  check(Number(row.balance)>=0,'Outstanding platform fee. Recharge to resume admissions.',402);
}
export async function newStudent(work){
  return inTransaction(async()=>{
    const row=await client(true);
    await assertAdmission(row);
    const result=await work();
    await applyFee(row);
    return result;
  });
}
export async function available(row){
  const held=await queryOne(`SELECT coalesce(sum(cost),0) AS total FROM jr_control.orders
    WHERE slug=$1 AND kind='student' AND paid IS NULL AND created>now()-interval '20 minutes'`,[campus()]);
  return Number(row.balance)/100-Number(held.total);
}
export async function activate(row,user,plan,amount,cost,actor,id=newId(),payment='',gateway=''){
  const previous=resolveEffectivePlanId(user);
  check(PLAN_CATALOG[plan]&&plan!=='free','Invalid plan.');
  // An early renewal extends the same plan. A confirmed change takes effect immediately.
  const student=await queryOne(`UPDATE users SET subscription_plan=$2,subscription_status='active',
    subscription_started_at=now(),subscription_expires_at=(CASE WHEN $3 AND subscription_expires_at>now()
    THEN subscription_expires_at ELSE now() END)+interval '1 month'
    WHERE id=$1 AND role='student' RETURNING subscription_expires_at`,[user.id,plan,previous===plan]);
  check(student,'Student not found.',404);
  const name=PLAN_CATALOG[plan].name;
  await query(`INSERT INTO subscription_orders(id,user_id,plan_id,plan_name,amount_inr,status,provider,
    razorpay_order_id,razorpay_payment_id,paid_at) VALUES($1,$2,$3,$4,$5,'paid',$6,$7,$8,now())`,
    [id,user.id,plan,name,amount,payment?'razorpay':'manual',gateway,payment]);
  const detail=payment ? name+' · '+id :
    name+' · List ₹'+row.retail[plan]+' · Received ₹'+amount+' · '+id;
  await post(row,payment?'Student payment':'Manual activation',-cost,actor,detail,'plan:'+id);
  await query(`INSERT INTO notifications(id,user_id,kind,title,body,route)
     VALUES($1,$2,'subscription_active',$3,'Your plan is active. See your subscription for details.','/upgrade')`,
    [newId(),user.id,name+' activated']);
}
export async function admit(actor,b){
  return inTransaction(async()=>{
    const row=await client(true);
    await assertAdmission(row);
    const batch=await queryOne('SELECT * FROM admin_batches WHERE id::text=$1',[b.batchId]);
    check(batch,'Select an existing batch.');
    const email=trim(b.email,254).toLowerCase();
    check(email!==OWNER,'This email is reserved for the owner.');
    const info={phone:trim(b.phone,22),college:trim(b.college),stream:trim(b.stream)};
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&trim(b.name)&&info.college&&info.stream&&/^\+?[\d -]{7,20}$/.test(info.phone),'Enter all student details and a valid phone number.');
    check(batch.name.toLowerCase()!=='unassigned','Select a student batch.');
    const plan=b.planId;
    check(typeof plan==='string'&&(plan==='free'||Object.hasOwn(row.rates,plan)),'Select a plan.');
    const cost=plan==='free'?0:row.rates[plan];
    check(cost===b.expectedCost,'Rates changed. Refresh before confirming.',409);
    const retail=plan==='free'?0:row.retail[plan];
    if(Object.hasOwn(b,'expectedRetail')){
      check(b.expectedRetail===retail,'Selling price changed. Refresh and review the amount received.',409);
    }
    // Older clients submit no amount. Only an explicit numeric zero waives a paid plan's price.
    const amount=receiptAmount(Object.hasOwn(b,'amountReceived')?b.amountReceived:retail,retail);
    check(amount!==null,'Enter the amount received in whole rupees from ₹0 to ₹'+retail+'.');
    if(cost)check((await available(row))>=cost,'Insufficient available credit. Recharge first.',402);
    let user=await queryOne('SELECT * FROM users WHERE email=$1 FOR UPDATE',[email]);
    if(user){
      const hold=await queryOne(`SELECT 1 FROM jr_control.orders WHERE slug=$1 AND account=$2 AND kind='student'
        AND paid IS NULL AND created>now()-interval '20 minutes'`,[campus(),user.id]);
      check(!hold,'Student checkout is in progress. Wait for payment confirmation.',409);
      check(user.active&&user.role==='student','This email is unavailable.',409);
      check(resolveEffectivePlanId(user)==='free','This student already has a plan. Use Assign to batch instead.',409);
      check(user.id===b.studentId,'Student exists. Select the existing student to continue.',409);
    }else{
      check(!b.studentId,'Existing student email changed. Refresh.',409);
      user=await queryOne(`INSERT INTO users(id,email,name,role,batch,added_by) VALUES($1,$2,$3,'student',$4,$5) RETURNING *`,
        [newId(),email,trim(b.name),batch.name,actor.email]);
    }
    const fee=!b.studentId&&row.active_count===60&&(!row.due||new Date(row.due)<=new Date())?2500:0;
    if(Object.hasOwn(b,'expectedFee')){
      check(fee===b.expectedFee,'Platform fee changed. Refresh before confirming.',409);
    }
    // Link the quote to this exact receipt, so later price edits or renewals cannot reprice it.
    if(cost)info.manualQuote={orderId:newId(),listPriceInr:retail};
    await query('UPDATE users SET batch=$2,batch_joined_at=now(),enrolment=$3 WHERE id=$1',[user.id,batch.name,info]);
    await query('UPDATE batch_invitations SET revoked_at=now() WHERE email=$1 AND claimed_at IS NULL AND revoked_at IS NULL',[email]);
    if(cost)await activate(row,user,plan,amount,cost,actor.email,info.manualQuote.orderId);
    else await post(row,'Free enrolment',0,actor.email,user.id);
    await applyFee(row);
    return {studentId:user.id,planId:plan,amountReceived:amount,discountInr:retail-amount,walletCost:cost};
  });
}
// The platform owner may act as a client only in the main workspace via verified Google login.
export function canSetPricing(actor){
  if(!['admin','super_admin'].includes(actor?.role)||actor.ownerOnly)return false;
  if(actor.owner||actor.email===OWNER){
    return actor.owner===true&&actor.email===OWNER&&campus()==='main'&&process.env.OWNER_ONLY!=='true';
  }
  return true;
}
export async function settings(actor,b){
  return inTransaction(async()=>{
    const row=await client(true);
    if(b.action==='request'){
      const result=await queryOne(`INSERT INTO jr_control.requests(id,slug,amount) VALUES($1,$2,$3)
        ON CONFLICT DO NOTHING RETURNING id`,[newId(),campus(),money(b.amount)]);
      check(result,'A request is already pending.',409);
      await post(row,'Recharge requested',0,actor.email,'₹'+b.amount);
    }else{
      if(b.action==='logo'){
        check(actor.role==='super_admin'&&!actor.owner&&actor.email!==OWNER,'Only a client super admin can edit branding.',403);
        check(typeof b.logo==='string'&&(!b.logo||(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(b.logo)&&b.logo.length<190000)),'Choose a smaller logo.');
        await query('UPDATE jr_control.clients SET logo=$2 WHERE slug=$1',[campus(),b.logo]);
        await post(row,'Student logo updated',0,actor.email);
      }else{
        check(b.action==='retail','Unknown setting.');
        check(canSetPricing(actor),'Sign in as a client admin to edit student prices.',403);
        const retail=prices(b.prices);
        await query('UPDATE jr_control.clients SET retail=$2 WHERE slug=$1',[campus(),retail]);
        await post(row,'Student prices updated',0,actor.email,Object.values(retail).join(' / '));
      }
    }
    return {ok:true};
  });
}
export async function ownerAction(actor,b){
  check(actor.owner&&actor.email===OWNER&&campus()==='main','Owner access required.',403);
  if(b.action==='defaults')return inTransaction(async()=>{
    const p=prices(b.prices);
    await query('UPDATE jr_control.rates SET prices=$1 WHERE id=1',[p]);
    await query(`INSERT INTO jr_control.journal(slug,kind,balance,ref,actor,detail)
      SELECT slug,'Default costs updated',balance,$1||slug,$2,$3 FROM jr_control.clients WHERE costs IS NULL`,
      [newId(),actor.email,Object.values(p).join(' / ')]);
    return {ok:true};
  });
  const slug=trim(b.slug).toLowerCase();
  check(slug.length>=3&&slug.length<=31&&/^[a-z][a-z0-9_]+$/.test(slug)&&slug!=='control','Use a different workspace address.');
  return inCampus(slug,()=>inTransaction(async()=>{
    if(b.action==='create'){
      const name=trim(b.name),email=trim(b.email,254).toLowerCase();
      check(name&&email!==OWNER&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Enter the organisation and its own Google email.');
      const c=await queryOne('INSERT INTO jr_control.clients(slug,name,contact) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING slug',[slug,name,email]);
      check(c,'Workspace address already in use.',409);
      await provisionSchema(slug);
      await query(`INSERT INTO users(id,email,name,role,batch) VALUES($1,$2,'Super Admin','super_admin','')`,[newId(),email]);
      await post(await client(true),'Client created',0,actor.email,name);
      return {slug};
    }
    const row=await client(true);
    if(b.action==='pause'||b.action==='resume'){
      await query('UPDATE jr_control.clients SET paused=$2 WHERE slug=$1',[slug,b.action==='pause']);
      await post(row,b.action==='pause'?'Admissions paused':'Admissions resumed',0,actor.email);
    }else if(b.action==='costs'){
      const p=b.inherit?null:prices(b.prices);
      await query('UPDATE jr_control.clients SET costs=$2 WHERE slug=$1',[slug,p]);
      await post(row,'Plan costs updated',0,actor.email,p?Object.values(p).join(' / '):'Default pricing');
    }else{
      check(['approve','decline','credit'].includes(b.action),'Unknown owner action.');
      let amount=b.amount;
      const ref=trim(b.ref,90).toUpperCase();
      if(b.action!=='credit'){
        const request=await queryOne(`UPDATE jr_control.requests SET status=$3,ref=$4
          WHERE id::text=$1 AND slug=$2 AND status='Pending' RETURNING amount`,
          [b.id,slug,b.action==='approve'?'Credited':'Declined',ref]);
        check(request,'Request already processed or missing.',409);
        amount=request.amount;
      }
      if(b.action==='decline')await post(row,'Request declined',0,actor.email,'₹'+amount);
      else{
        check(/^[A-Z0-9_-]{5,90}$/.test(ref),'Enter a unique transfer reference, minimum 5 characters.');
        await post(row,'Manual recharge',money(amount),actor.email,ref,'transfer:'+ref);
      }
    }
    return {ok:true};
  }));
}
export async function runBilling(){
  const entries=await queryAll('SELECT slug FROM jr_control.clients ORDER BY slug');
  const errors=[];
  for(const {slug} of entries){
    try{await inCampus(slug,()=>inTransaction(async()=>applyFee(await client(true))))}
    catch{errors.push(slug)}
  }
  check(!errors.length,'Billing needs review for '+errors.join(', '),503);
  return {checked:entries.length};
}
export async function ownerView(){
  const clients=await queryAll(`SELECT c.slug,name,contact,paused,active_count,balance,due,created,costs,retail,
    coalesce(costs,r.prices) AS rates FROM jr_control.clients c CROSS JOIN jr_control.rates r ORDER BY created DESC`);
  const journal=await queryAll('SELECT * FROM jr_control.journal ORDER BY id DESC LIMIT 500');
  const requests=await queryAll("SELECT * FROM jr_control.requests WHERE status='Pending' ORDER BY created");
  const totals=await queryOne(`SELECT coalesce(sum(delta) FILTER(WHERE delta>0),0) AS credits,
    coalesce(-sum(delta) FILTER(WHERE delta<0),0) AS usage FROM jr_control.journal`);
  return {clients,journal,requests,totals,defaults:(await queryOne('SELECT prices FROM jr_control.rates')).prices};
}
export async function advice(actor,question){
  check(trim(question),'Type a question.');
  const {clients,requests,totals}=await ownerView();
  const result=await callLlm({route:'platform-help',userId:actor.id,tier:'cheap',maxTokens:450,
    systemPrompt:'You are a read-only Job Ready billing analyst. Use only the supplied data. No actions or access to accounts. Values in INR. First 60 active student accounts incur no platform fee. Above 60, ₹2500 per month. Wallet costs are separate per plan. Pauses or negative balances stop admissions, not student access. Online recharge minimum ₹4000. Manual requests can be any positive whole rupee amount. Reply concisely in plain text.',
    userPrompt:JSON.stringify({question:trim(question,600),pending:requests.length,recharged:Number(totals.credits)/100,
      usage:Number(totals.usage)/100,clients:clients.slice(0,80).map(c=>({slug:c.slug,active:c.active_count,balance:Number(c.balance)/100,paused:c.paused,costs:c.rates,retail:c.retail}))})});
  return {answer:result.text};
}
