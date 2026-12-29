import bcrypt from 'bcryptjs';
import {randomBytes,createHash} from 'node:crypto';
import {inTransaction,query,queryOne} from '../db.js';
import {createSession} from '../lib/auth.js';
import {check} from './platform.js';
import {activeBatches,checkEnrolment} from './lmsLearning.js';

const digest=s=>createHash('sha256').update(s).digest('hex');
const invalid='Invalid sign-in details or expired temporary password.';
const dummy=bcrypt.hashSync(randomBytes(18).toString('hex'),10);

// Caller commits only if the mail provider accepts delivery.
export async function issuePassword(email,member){
  const code=randomBytes(15).toString('base64url');
  await query(`INSERT INTO lms_credential(email,pending_member,code_hash,valid_until)
    VALUES($1,$2,$3,now()+interval '24 hours')
    ON CONFLICT(email) DO UPDATE SET pending_member=$2,code_hash=$3,valid_until=excluded.valid_until`,
    [email,member,digest(code)]);
  return code;
}

export async function passwordSession(input){
  const email=String(input.email||'').trim().toLowerCase();
  const password=input.password;
  check(email.length<=190&&typeof password==='string'&&password.length>=12&&Buffer.byteLength(password)<=72&&!password.includes('\0'),
    'Use 12 or more characters, up to 72 bytes.');
  const setup=input.setup===true;
  let hash;
  if(setup){
    const code=String(input.code||'').trim();
    check(/^[\w-]{20}$/.test(code)&&password!==code,invalid,401);
    hash=digest(code);
  }else{
    const row=await queryOne('SELECT password_hash FROM lms_credential WHERE email=$1',[email]);
    const ok=await bcrypt.compare(password,row?.password_hash||dummy);
    check(ok&&row?.password_hash,invalid,401);
    hash=row.password_hash;
  }
  return inTransaction(async()=>{
    const login=await queryOne('SELECT * FROM lms_credential WHERE email=$1 FOR UPDATE',[email]);
    check(login&&(setup?login.code_hash===hash:login.password_hash===hash),invalid,401);
    if(setup){
      check(login.pending_member&&await queryOne(`SELECT 1 FROM lms_member m JOIN lms_credential l ON m.id=l.pending_member
        WHERE l.email=$1 AND lower(m.email)=$1 AND NOT m.suspended AND m.batch IN (${activeBatches})
        AND l.valid_until>now()`,[email]),invalid,401);
    }
    await checkEnrolment(email);
    if(setup){
      await query(`UPDATE lms_credential SET password_hash=$2,pending_member=NULL,code_hash=NULL,valid_until=NULL WHERE email=$1`,
        [email,await bcrypt.hash(password,12)]);
      await query('DELETE FROM lms_session WHERE lower(email)=$1 AND google_sub IS NULL',[email]);
    }
    return createSession(null,false,email,'learn');
  });
}
