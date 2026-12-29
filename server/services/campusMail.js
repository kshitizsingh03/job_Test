import {campus,prefix} from '../db.js';
import {createHash,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {OAuth2Client} from 'google-auth-library';
import {inTransaction,queryOne,query} from '../db.js';
import {ApiError} from '../lib/llm.js';
import {getAudience, inviteStudent} from './placementService.js';

const scope='https://www.googleapis.com/auth/gmail.send';
const clean=(value,max,label)=>{
  const text=String(value??'').trim();
  if(!text||text.length>max||/[\x00-\x1f\x7f]/.test(text))throw new ApiError(400,'Enter a valid '+label+'.');
  return text;
};
const email=value=>{
  const address=clean(value,254,'email address').toLowerCase();
  if(!/^[a-z0-9.+_%-]+@[a-z0-9.-]+\.[a-z]{2,63}$/.test(address))throw new ApiError(400,'Enter a valid email address.');
  return address;
};
function origin(){
  try{
    const host=new URL(process.env.BASE_URL);
    if(host.protocol==='https:'||(['localhost','127.0.0.1'].includes(host.hostname)&&host.protocol==='http:'))return host.origin;
  }catch{}
  return '';
}
function configuration(){
  const key=Buffer.from(process.env.MAIL_TOKEN_KEY||'','base64');
  return {
    platformReady:!!(origin()&&process.env.RESEND_API_KEY&&process.env.MAIL_FROM),
    gmailReady:!!(origin()&&process.env.GOOGLE_CLIENT_ID&&process.env.GOOGLE_CLIENT_SECRET&&key.length===32)
  };
}
export async function getAdminProfile(user){
  const row=await queryOne(`SELECT p.display_name,p.company,p.address,p.contact_email,p.sender,p.gmail_email,m.remaining
    FROM workspace_mail m LEFT JOIN admin_profiles p ON p.user_id=$1 WHERE m.workspace_id='default'`,[user.id]);
  return {name:row?.display_name||user.name||'',company:row?.company||'',address:row?.address||'',
    email:row?.contact_email||user.email,loginEmail:user.email,sender:row?.sender||'platform',
    gmail:row?.gmail_email||'',credits:row?.remaining??0,...configuration()};
}
export async function saveAdminProfile(user,body){
  const values=[user.id,clean(body.name,90,'name'),clean(body.company,130,'company name'),
    clean(String(body.address||'').replace(/[\r\n]+/g,', '),350,'address'),email(body.email),body.sender];
  if(!['gmail','platform'].includes(body.sender))throw new ApiError(400,'Choose a sender.');
  const saved=await queryOne(`INSERT INTO admin_profiles(user_id,display_name,company,address,contact_email,sender)
    SELECT $1,$2,$3,$4,$5,$6 WHERE $6='platform' OR EXISTS (
      SELECT 1 FROM admin_profiles WHERE user_id=$1 AND gmail_token IS NOT NULL)
    ON CONFLICT(user_id) DO UPDATE SET display_name=$2,company=$3,address=$4,contact_email=$5,sender=$6
    WHERE $6='platform' OR admin_profiles.gmail_token IS NOT NULL RETURNING user_id`,values);
  if(!saved)throw new ApiError(400,'Connect your Gmail before selecting it.');
  return getAdminProfile(user);
}
function client(){
  if(!configuration().gmailReady)throw new ApiError(503,'Gmail sending has not been configured on this server.');
  return new OAuth2Client(process.env.GOOGLE_CLIENT_ID,process.env.GOOGLE_CLIENT_SECRET,origin()+'/api/admin/gmail/callback');
}
function protect(userId,value,opening=false){
  const key=Buffer.from(process.env.MAIL_TOKEN_KEY,'base64');
  const buffer=Buffer.from(value,opening?'base64':'utf8');
  const iv=opening?buffer.subarray(0,12):randomBytes(12);
  const cipher=(opening?createDecipheriv:createCipheriv)('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from(userId));
  if(opening)cipher.setAuthTag(buffer.subarray(12,28));
  const output=Buffer.concat([cipher.update(opening?buffer.subarray(28):buffer),cipher.final()]);
  return opening?output.toString():Buffer.concat([iv,cipher.getAuthTag(),output]).toString('base64');
}
const hashState=(session,state)=>createHash('sha256').update(session.tokenHash+':'+state).digest('hex');
export async function startGmail(session){
  const google=client(), state=campus()+'.'+randomBytes(32).toString('hex');
  await query(`INSERT INTO admin_profiles(user_id,oauth_state,oauth_expires) VALUES($1,$2,now()+interval '10 minutes')
    ON CONFLICT(user_id) DO UPDATE SET oauth_state=excluded.oauth_state,oauth_expires=excluded.oauth_expires`,
    [session.user.id,hashState(session,state)]);
  return google.generateAuthUrl({scope:['openid','email',scope],state,access_type:'offline',prompt:'consent select_account'});
}
export async function completeGmail(session,params){
  const id=session.user.id;
  const state=await queryOne(`UPDATE admin_profiles SET oauth_state=NULL,oauth_expires=NULL
    WHERE user_id=$1 AND oauth_state=$2 AND oauth_expires>now() RETURNING user_id`,[id,hashState(session,params.get('state'))]);
  if(!state||!params.get('code'))throw new ApiError(400,'Restart Gmail connection.');
  const google=client();
  const {tokens}=await google.getToken(params.get('code'));
  if(!tokens.refresh_token||!tokens.scope?.split(' ').includes(scope))throw new ApiError(400,'Allow sending messages through Gmail.');
  const identity=await google.verifyIdToken({idToken:tokens.id_token,audience:process.env.GOOGLE_CLIENT_ID});
  const claims=identity.getPayload();
  if(!claims?.email_verified)throw new ApiError(400,'Select a verified Gmail account.');
  await query("UPDATE admin_profiles SET gmail_email=$1,gmail_token=$2,sender='gmail' WHERE user_id=$3",
    [email(claims.email),protect(id,tokens.refresh_token),id]);
}
export async function disconnectGmail(user){
  await query("UPDATE admin_profiles SET gmail_email=NULL,gmail_token=NULL,sender='platform',oauth_state=NULL,oauth_expires=NULL WHERE user_id=$1",[user.id]);
  return getAdminProfile(user);
}
async function senderToken(user){
  const google=client();
  const row=await queryOne('SELECT gmail_token FROM admin_profiles WHERE user_id=$1',[user.id]);
  try{
    google.setCredentials({refresh_token:protect(user.id,row.gmail_token,true)});
    const {token}=await google.getAccessToken();
    if(token)return token;
  }catch{}
  throw new ApiError(503,'Reconnect Gmail in Profile and try again.');
}

async function deliver(profile,to,message,access,requestId,fetcher,subject='Your invitation to Job Ready'){
  const gmail=profile.sender==='gmail';
  let url,headers,body;
  if(gmail){
    const base64=Buffer.from(message).toString('base64').match(/.{1,76}/g).join('\r\n');
    const mime=['From: '+email(profile.gmail),'To: '+to,'Subject: '+subject,'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',base64].join('\r\n');
    url='https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
    headers={Authorization:'Bearer '+access};
    body={raw:Buffer.from(mime).toString('base64url')};
  }else{
    url='https://api.resend.com/emails';
    headers={Authorization:'Bearer '+process.env.RESEND_API_KEY,'Idempotency-Key':requestId};
    body={from:(requestId.startsWith('lms-')?'Learning portal <':'Job Ready <')+email(process.env.MAIL_FROM)+'>',to:[to],subject,text:message};
  }
  try{
    const res=await fetcher(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
    if(res.ok){
      const accepted=await res.json();
      if(accepted.id)return accepted.id;
    }
  }catch{}
  throw new ApiError(502,'Email could not be confirmed. No credits used. Check the sender and try again.');
}

export async function sendLmsInvite(actor,member,requestId,fetcher=fetch){
  const profile=await getAdminProfile(actor);
  const platform=profile.sender==='platform';
  if(platform&&!profile.platformReady)throw new ApiError(503,'Configure mail or connect Gmail in Profile.');
  const access=platform?null:await senderToken(actor);
  return inTransaction(async()=>{
    const balance=await queryOne("SELECT remaining FROM workspace_mail WHERE workspace_id='default' FOR UPDATE");
    const previous=await queryOne('SELECT member FROM lms_mail WHERE id=$1',[requestId]);
    if(previous){
      if(previous.member!==member)throw new ApiError(409,'This invitation ID was already used.');
      return {sent:true};
    }
    const row=await queryOne(`SELECT m.email,m.name,p.name AS program,b.name AS batch
      FROM lms_member m JOIN lms_batch b ON b.id=m.batch JOIN lms_program p ON p.id=b.program
      WHERE m.id=$1 AND NOT m.suspended AND p.deleted_at IS NULL`,[member]);
    if(!row)throw new ApiError(404,'Enrolment unavailable.');
    if(platform&&!balance?.remaining)throw new ApiError(409,'No mail credits left. Connect Gmail in Profile.');
    const to=email(row.email);
    const {issuePassword}=await import('./lmsPassword.js');
    const code=await issuePassword(to,member);
    const link=origin()+prefix()+'/learn';
    const message=['Hello '+clean(row.name,70,'learner name')+',','',
      (profile.company||'Your instructor')+' enrolled you in '+clean(row.program,65,'program')+' · '+clean(row.batch,55,'batch')+'.',
      '', 'LMS login ID: '+to,'Temporary password: '+code,'Set your LMS password: '+link+'#setup',
      'Enter the login ID and temporary password above, then choose a private password.',
      'This temporary password works once for 24 hours. Only the newest invitation works.',
      'Already set a password? Keep using it unless you want to reset it.',
      '', 'You can also use Google with this email at '+link,
      '', 'Do not forward this email. If you did not expect it, contact your institute.','Learning portal'].join('\n');
    const provider=await deliver(profile,to,message,access,'lms-'+campus()+'-'+requestId,fetcher,'Your course is ready');
    await query('INSERT INTO lms_mail(id,member,actor,provider_id) VALUES($1,$2,$3,$4)',[requestId,member,actor.id,provider]);
    if(platform)await query("UPDATE workspace_mail SET remaining=remaining-1 WHERE workspace_id='default'");
    return {sent:true};
  });
}

export async function sendInvitation(actor,body,fetcher=fetch){
  const profile=await getAdminProfile(actor);
  const details={email:email(body.email),name:clean(body.name,100,'student name'),
    phone:clean(body.phone,22,'phone number'),college:clean(body.college,150,'college'),stream:clean(body.stream,110,'stream')};
  if(!/^\+?[\d ()-]+$/.test(details.phone)||!/^\d{7,15}$/.test(details.phone.replace(/\D/g,'')))throw new ApiError(400,'Enter a valid phone number.');
  if(!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(body.requestId))throw new ApiError(400,'Reload the invitation form.');
  const platform=profile.sender==='platform';
  if(platform&&!profile.platformReady)throw new ApiError(503,'Set up Job Ready mail or connect Gmail in Profile.');
  const batch=await getAudience(body.batch);
  const access=platform?null:await senderToken(actor);
  // Serialise workspace sends, so two tabs cannot spend the last credit twice.
  // A rejected send rolls back the token rotation and leaves the old link usable.
  async function send(db){
    const one=async(sql,args)=>(await db.query(sql,args)).rows[0];
    const balance=await one("SELECT remaining FROM workspace_mail WHERE workspace_id='default' FOR UPDATE");
    const previous=await one('SELECT invite_id AS id FROM invitation_mail WHERE request_id=$1 AND admin_id=$2',[body.requestId,actor.id]);
    if(previous)return {id:previous.id,credits:balance.remaining};
    if(platform&&balance.remaining<1)throw new ApiError(409,'Your workspace has used all 100 emails. Connect Gmail in Profile.');
    const invite=await inviteStudent(actor,{...details,batch:batch.id},one);
    const link=origin()+prefix()+'/#join='+invite.token;
    const message=['Hello '+details.name+',','', (profile.company||'Your placement team')+' invited you to join '+batch.name+' on Job Ready.',
      'Open the link and sign in using '+details.email+'. It expires in seven days and can be used once.', '',link,'',
      'If you did not expect this invitation, you can ignore it.','Job Ready'].join('\n');
    const providerId=await deliver(profile,details.email,message,access,body.requestId,fetcher);
    await db.query('INSERT INTO invitation_mail(request_id,admin_id,invite_id,sender,provider_id) VALUES($1,$2,$3,$4,$5)',
      [body.requestId,actor.id,invite.id,profile.sender,providerId]);
    if(platform)await db.query("UPDATE workspace_mail SET remaining=remaining-1 WHERE workspace_id='default'");
    return {id:invite.id,credits:balance.remaining-Number(platform)};
  }
  return inTransaction(send);
}
