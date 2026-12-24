import { randomBytes, createHash } from 'node:crypto';
import { newId, query, queryOne, queryAll, recordAuditLog } from '../db.js';
import { ApiError } from '../lib/llm.js';
import { revokeAllUserSessions } from '../lib/auth.js';
import { saveStudentProfile } from './studentService.js';

const digest = token => createHash('sha256').update(token).digest('hex');
const audit = (actor, action, target, details = {}) => recordAuditLog({
  actorUserId: actor.id, actorEmail: actor.email, actorRole: actor.role, action, target, details
});

export async function getAudience(id,one=queryOne) {
  const batch = await one(`SELECT id,name FROM admin_batches WHERE workspace_id='default'
    AND id::text=$1 AND lower(name)<>'unassigned'`, [String(id || '')]);
  if (!batch) throw new ApiError(400, 'Choose an existing batch.');
  return batch;
}

export async function inviteStudent(actor, payload, one=queryOne) {
  const batch = await getAudience(payload.batch,one);
  const email = String(payload.email || '').trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, 'Enter a student email.');
  const token = randomBytes(32).toString('hex');
  // One pending row per email. A reissue rotates its ID and token atomically.
  const row = await one(`INSERT INTO batch_invitations(id,batch_id,email,token_hash,created_by,student_name,phone,college,stream)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT (email) WHERE claimed_at IS NULL AND revoked_at IS NULL
    DO UPDATE SET id=excluded.id,batch_id=excluded.batch_id,token_hash=excluded.token_hash,
      student_name=$6,phone=$7,college=$8,stream=$9,created_by=excluded.created_by,created_at=now(),expires_at=excluded.expires_at
    RETURNING id,expires_at`, [newId(),batch.id,email,digest(token),actor.id,payload.name||null,payload.phone||null,payload.college||null,payload.stream||null]);
  await one(`INSERT INTO audit_logs(id,actor_user_id,actor_email,actor_role,action,target,details_json,created_at)
    VALUES($1,$2,$3,$4,'BATCH_INVITE_CREATED',$5,$6::jsonb,now()) RETURNING id`,
    [newId(),actor.id,actor.email,actor.role,email,JSON.stringify({batch:batch.id})]);
  return { ...row, token };
}

export async function recentInvites() {
  return queryAll(`SELECT i.id,i.email,i.student_name,i.phone,i.college,i.stream,b.name,i.batch_id,i.expires_at,
    EXISTS(SELECT 1 FROM invitation_mail m WHERE m.invite_id=i.id) AS sent,
    CASE WHEN claimed_at IS NOT NULL THEN 'Joined' WHEN revoked_at IS NOT NULL THEN 'Revoked'
    WHEN expires_at <= now() THEN 'Expired' ELSE 'Pending' END AS status
    FROM batch_invitations i JOIN admin_batches b ON i.batch_id=b.id
    WHERE b.workspace_id='default' ORDER BY i.created_at DESC LIMIT 100`);
}

export async function revokeInvite(actor,id) {
  const row = await queryOne(`UPDATE batch_invitations SET revoked_at=now() WHERE id::text=$1
    AND claimed_at IS NULL AND revoked_at IS NULL RETURNING email`,[id]);
  if (!row) throw new ApiError(409,'This invitation is no longer pending.');
  await audit(actor,'BATCH_INVITE_REVOKED',row.email);
}

export async function claimInvite(user, token) {
  if (!/^[0-9a-f]{64}$/.test(String(token))) throw new ApiError(400,'Invalid invitation.');
  const joined = await queryOne(`WITH claimed AS (
    UPDATE batch_invitations i SET claimed_at=now()
    FROM admin_batches b,users u WHERE i.batch_id=b.id AND b.workspace_id='default'
    AND u.id=$1 AND u.role='student' AND u.active AND lower(u.email)=i.email
    AND i.token_hash=$2 AND i.expires_at>now() AND i.claimed_at IS NULL AND i.revoked_at IS NULL
    RETURNING b.name)
    UPDATE users SET batch=claimed.name,batch_joined_at=now() FROM claimed WHERE users.id=$1 RETURNING users.batch`,
    [user.id, digest(String(token))]);
  if (!joined) throw new ApiError(403,'Use the invited email. If the link has expired or was already used, ask your admin for a new one.');
  await audit(user,'BATCH_JOINED',joined.batch);
  return joined;
}

export async function promoteAdmin(actor,id) {
  if (actor.role!=='super_admin') throw new ApiError(403,'Super admin access required.');
  const row = await queryOne(`UPDATE users SET role='super_admin',password_hash=NULL
    WHERE id::text=$1 AND role='admin' AND active RETURNING id,email`,[id]);
  if (!row) throw new ApiError(409,'Choose an active admin.');
  await revokeAllUserSessions(row.id);
  await audit(actor,'SUPER_ADMIN_GRANTED',row.email);
}

function webProfile(value, domain) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
    if (url.username || url.password || url.port || ![domain,'www.'+domain].includes(url.hostname) ||
        url.pathname === '/' || raw.length > 400) throw new Error();
    return 'https://' + url.hostname + url.pathname;
  } catch { throw new ApiError(400,'Enter a profile link on ' + domain + '.'); }
}
export async function editIdentity(user, payload) {
  const name = String(payload.name || '').trim();
  if (!name || name.length>100) throw new ApiError(400,'Enter your name.');
  const row = await queryOne('SELECT intake_json FROM student_profiles WHERE user_id=$1',[user.id]);
  const intake = row?.intake_json || {};
  intake.personal = { ...intake.personal, name, github:webProfile(payload.github,'github.com'),
    linkedin:webProfile(payload.linkedin,'linkedin.com') };
  await saveStudentProfile(user.id,{ intake });
}
