import {OWNER,newStudent,canSetPricing} from '../services/platform.js';
import {campus} from '../db.js';
const scoped=(name,portal)=>name+'_'+portal+'_'+campus();
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { newId, query, queryOne } from '../db.js';
import { ApiError } from './llm.js';

export const SESSION_COOKIE_NAME = 'jr_session';
export const CSRF_COOKIE_NAME = 'jr_csrf';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const BCRYPT_ROUNDS = 10;

// Sliding-window rate limiter for auth endpoints (per IP + bucket)
const AUTH_WINDOW_MS = 5 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 20;
const authAttempts = new Map();

export function hashSessionToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

export function checkAuthRateLimit(req, bucket = 'auth') {
  if (process.env.NODE_ENV!=='production'&&process.env.DISABLE_AUTH_RATE_LIMIT === '1') return;
  const ip =
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'local';
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  if(authAttempts.size>10000){for(const [k,times] of authAttempts)if(times.at(-1)<now-AUTH_WINDOW_MS)authAttempts.delete(k)}
  const recent = (authAttempts.get(key) || []).filter((ts) => now - ts < AUTH_WINDOW_MS);
  if (recent.length >= AUTH_MAX_ATTEMPTS) {
    throw new ApiError(429, 'Too many sign-in attempts. Please wait a few minutes and try again.');
  }
  recent.push(now);
  authAttempts.set(key, recent);
}

export function resetAuthRateLimitForTests() {
  authAttempts.clear();
}

/**
 * Validates required Google OAuth & Super Admin env vars on startup without printing values.
 */
export function validateAuthEnv() {
  const required = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];
  const missing = required.filter((name) => !(process.env[name] || '').trim());
  if (missing.length > 0) {
    throw new ApiError(
      503,
      `Missing required environment variable(s): ${missing.join(', ')}. Please set them in .env on the server.`
    );
  }
}

function getGoogleOAuthClient(redirectUri) {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  if (!clientId) {
    throw new ApiError(503, 'Missing required environment variable(s): GOOGLE_CLIENT_ID.');
  }
  if (!clientSecret) {
    throw new ApiError(503, 'Missing required environment variable(s): GOOGLE_CLIENT_SECRET.');
  }
  return new OAuth2Client(clientId, clientSecret, redirectUri);
}

/**
 * Ensures the super_admin account from ADMIN_EMAIL / ADMIN_PASSWORD exists with a bcrypt-hashed password.
 */
export async function ensureSuperAdmin() {
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = (process.env.ADMIN_PASSWORD || '').trim();
  if (!adminEmail || !adminPassword) return null;

  const existing = await queryOne('SELECT * FROM users WHERE email = $1', [adminEmail]);
  const now = new Date().toISOString();

  if (existing) {
    const passwordMatches =
      existing.password_hash && bcrypt.compareSync(adminPassword, existing.password_hash);
    const nextHash = passwordMatches
      ? existing.password_hash
      : bcrypt.hashSync(adminPassword, BCRYPT_ROUNDS);

    if (existing.role !== 'super_admin' || existing.active !== true || !passwordMatches) {
      await revokeAllUserSessions(existing.id);
      await query(
        `UPDATE users
         SET role = 'super_admin', active = true, password_hash = $1, last_active_at = $2
         WHERE id = $3`,
        [nextHash, now, existing.id]
      );
    }
    return queryOne('SELECT * FROM users WHERE id = $1', [existing.id]);
  }

  const id = newId();
  const hash = bcrypt.hashSync(adminPassword, BCRYPT_ROUNDS);
  await query(
    `INSERT INTO users (id, email, name, role, password_hash, batch, added_by, active, last_active_at, created_at)
     VALUES ($1, $2, $3, 'super_admin', $4, 'Admin', 'system', true, $5, $6)`,
    [id, adminEmail, 'Super Admin', hash, now, now]
  );

  return queryOne('SELECT * FROM users WHERE id = $1', [id]);
}

/**
 * Verifies a Google ID token server-side using google-auth-library.
 */
export async function verifyGoogleIdToken(idToken, customVerifier = null) {
  if (!idToken || typeof idToken !== 'string') {
    throw new ApiError(400, 'Google sign-in token is missing.');
  }

  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  if (!clientId) {
    throw new ApiError(503, 'Missing required environment variable(s): GOOGLE_CLIENT_ID.');
  }

  let payload;
  try {
    if (typeof customVerifier === 'function') {
      payload = await customVerifier(idToken, clientId);
    } else {
      const client = getGoogleOAuthClient();
      const ticket = await client.verifyIdToken({
        idToken,
        audience: clientId,
      });
      payload = ticket.getPayload();
    }
  } catch (err) {
    console.warn('[Auth] Google token verification failed:', err?.message || String(err));
    throw new ApiError(401, 'Invalid or expired Google sign-in token. Please try again.');
  }

  if (!payload || !payload.email || !payload.sub) {
    throw new ApiError(401, 'Google token is missing required account claims.');
  }

  const validIssuers = new Set(['accounts.google.com', 'https://accounts.google.com']);
  if (!validIssuers.has(String(payload.iss || ''))) {
    throw new ApiError(401, 'Google token issuer is invalid.');
  }

  if (payload.aud !== clientId) {
    throw new ApiError(401, 'Google token audience mismatch.');
  }

  if (payload.exp && Number(payload.exp) * 1000 <= Date.now()) {
    throw new ApiError(401, 'Google token has expired. Please sign in again.');
  }

  if (payload.email_verified !== true) {
    throw new ApiError(403, 'Your Google account email is not verified.');
  }

  return {
    sub: String(payload.sub),
    email: String(payload.email).trim().toLowerCase(),
    name: String(payload.name || payload.email.split('@')[0]).trim(),
    photoUrl: String(payload.picture || '').trim(),
  };
}

export function buildGoogleOAuthUrl({ portal = 'student', redirectUri, state }) {
  const client = getGoogleOAuthClient(redirectUri);
  return client.generateAuthUrl({
    access_type: 'online',
    scope: ['openid', 'email', 'profile'],
    prompt: 'select_account',
    state: JSON.stringify({ portal, nonce: state }),
  });
}

export async function exchangeGoogleCode({ code, redirectUri }) {
  const client = getGoogleOAuthClient(redirectUri);
  const { tokens } = await client.getToken({ code, redirect_uri: redirectUri });
  if (!tokens?.id_token) {
    throw new ApiError(401, 'Google did not return an ID token.');
  }
  return verifyGoogleIdToken(tokens.id_token);
}

/**
 * Resolves or creates user for verified Google sign-in according to portal rules.
 */
export async function authenticateWithVerifiedGoogleUser(googleUser, portal = 'student') {
  const now = new Date().toISOString();
  if(campus()==='main'&&googleUser.email===OWNER&&portal==='admin'){
    await query("INSERT INTO users(id,email,name,role,batch) VALUES($1,$2,$3,'super_admin','') ON CONFLICT(email) DO NOTHING",[newId(),OWNER,googleUser.name]);
  }
  const existing = await queryOne('SELECT * FROM users WHERE email = $1', [googleUser.email]);
  if(existing?.google_sub&&existing.google_sub!==googleUser.sub)throw new ApiError(403,'Google identity mismatch.');
  if(portal!=='admin'&&existing&&existing.role!=='student')throw new ApiError(403,'Use admin sign-in for this account.');
  if(campus()==='main'&&googleUser.email===OWNER&&portal!=='admin')throw new ApiError(403,'Use the admin sign-in.');

  if (portal === 'admin') {
    if (
      !existing ||
      existing.active !== true ||
      (existing.role !== 'admin' && existing.role !== 'super_admin')
    ) {
      throw new ApiError(403, "You don't have admin access.");
    }

    const nextName =
      existing.name && existing.name !== 'Admin' && existing.name !== 'Super Admin'
        ? existing.name
        : googleUser.name;
    await query(
      `UPDATE users
       SET google_sub = $1, photo_url = $2, name = $3, last_active_at = $4
       WHERE id = $5`,
      [googleUser.sub, googleUser.photoUrl || existing.photo_url || '', nextName, now, existing.id]
    );

    return queryOne('SELECT * FROM users WHERE id = $1', [existing.id]);
  }

  if (existing) {
    if (existing.active !== true) {
      throw new ApiError(403, 'Your account has been deactivated. Contact support.');
    }
    await query(
      `UPDATE users
       SET google_sub = $1,
           photo_url = $2,
           name = CASE WHEN name = '' OR name = 'Student' THEN $3 ELSE name END,
           last_active_at = $4
       WHERE id = $5`,
      [
        googleUser.sub,
        googleUser.photoUrl || existing.photo_url || '',
        googleUser.name,
        now,
        existing.id,
      ]
    );
    return linkPaidOnboardingOnSignIn(await queryOne('SELECT * FROM users WHERE id = $1', [existing.id]));
  }

  return newStudent(async()=>{
  const userId = newId();
  await query(
    `INSERT INTO users (id, email, name, role, google_sub, photo_url, batch, active, last_active_at, created_at)
     VALUES ($1, $2, $3, 'student', $4, $5, 'Unassigned', true, $6, $7)`,
    [userId, googleUser.email, googleUser.name, googleUser.sub, googleUser.photoUrl, now, now]
  );

  return linkPaidOnboardingOnSignIn(await queryOne('SELECT * FROM users WHERE id = $1', [userId]));
  });
}

/**
 * Automatically links a signing-in student whose verified email matches a PAID onboarding record.
 */
export async function linkPaidOnboardingOnSignIn(user) {
  if (!user || user.role !== 'student') return user;
  try {
    const paidOnboarding = await queryOne(
      `SELECT * FROM onboarding_payments
       WHERE LOWER(student_email) = LOWER($1) AND status = 'paid' AND (linked_user_id IS NULL OR linked_user_id=$2)
       ORDER BY paid_at DESC NULLS LAST, created_at DESC LIMIT 1`,
      [user.email,user.id]
    );
    if (!paidOnboarding) {
      // Other services read the account directly. Clear only an obsolete cached grant,
      // leaving the payment ledger and any separate monthly subscription untouched.
      if (user.linked_onboarding_id) {
        await query(`UPDATE users SET linked_onboarding_id=NULL,paid_onboarding_slot=''
          WHERE id=$1 AND linked_onboarding_id=$2 AND EXISTS(
            SELECT 1 FROM onboarding_payments WHERE id=$2 AND status<>'paid'
              AND lower(student_email)=lower($3) AND (linked_user_id IS NULL OR linked_user_id=$1))`,
          [user.id,user.linked_onboarding_id,user.email]);
        const account=await queryOne('SELECT * FROM users WHERE id=$1',[user.id]);
        if(account?.linked_onboarding_id)return account;
      }
      return {...user,linked_onboarding_id:null,paid_onboarding_slot:''};
    }

    if (
      user.linked_onboarding_id !== paidOnboarding.id ||
      user.paid_onboarding_slot !== paidOnboarding.program_slot
    ) {
      await query(
        'UPDATE users SET linked_onboarding_id = $1, paid_onboarding_slot = $2 WHERE id = $3',
        [paidOnboarding.id, paidOnboarding.program_slot, user.id]
      );
      await query('UPDATE onboarding_payments SET linked_user_id = $1 WHERE id = $2', [
        user.id,
        paidOnboarding.id,
      ]);
      return queryOne('SELECT * FROM users WHERE id = $1', [user.id]);
    }
  } catch {
    // non-blocking if onboarding_payments table is absent during minimal isolated test
  }
  return user;
}

export async function registerStudentWithPassword({ email, password, name }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim() || cleanEmail.split('@')[0] || 'Student';
  const rawPass = String(password || '');

  if (cleanEmail===OWNER) throw new ApiError(403,"Use Google admin sign-in.");
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new ApiError(400, 'Please enter a valid email address.');
  }
  if (rawPass.length < 6) {
    throw new ApiError(400, 'Password must be at least 6 characters long.');
  }

  const existing = await queryOne('SELECT * FROM users WHERE email = $1', [cleanEmail]);
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists. Please sign in instead.');
  }

  const hash = await bcrypt.hash(rawPass, BCRYPT_ROUNDS);
  const now = new Date().toISOString();
  return newStudent(async()=>{
  const userId = newId();

  await query(
    `INSERT INTO users (id, email, name, role, password_hash, batch, active, last_active_at, created_at)
     VALUES ($1, $2, $3, 'student', $4, 'Unassigned', true, $5, $6)`,
    [userId, cleanEmail, cleanName, hash, now, now]
  );

  return linkPaidOnboardingOnSignIn(await queryOne('SELECT * FROM users WHERE id = $1', [userId]));
  });
}

export async function loginStudentWithPassword({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPass = String(password || '');
  if (!cleanEmail || !rawPass) {
    throw new ApiError(400, 'Email and password are required.');
  }

  const user = await queryOne('SELECT * FROM users WHERE email = $1', [cleanEmail]);
  if (!user || user.role !== 'student' || !user.password_hash) {
    throw new ApiError(401, 'Invalid email or password.');
  }
  if (user.active !== true) {
    throw new ApiError(403, 'Account is deactivated.');
  }

  const valid = await bcrypt.compare(rawPass, user.password_hash);
  if (!valid) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const now = new Date().toISOString();
  await query('UPDATE users SET last_active_at = $1 WHERE id = $2', [now, user.id]);
  return linkPaidOnboardingOnSignIn(await queryOne('SELECT * FROM users WHERE id = $1', [user.id]));
}

/**
 * Backup password login reserved strictly for super_admin on /admin/login.
 */
export async function loginSuperAdminWithPassword({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const rawPass = String(password || '');
  if (!cleanEmail || !rawPass) {
    throw new ApiError(400, 'Admin email and password are required.');
  }

  const user = await queryOne('SELECT * FROM users WHERE email = $1', [cleanEmail]);
  if (cleanEmail===OWNER&&process.env.OWNER_ONLY==='true')throw new ApiError(403,"Use Google sign-in.");
  if (!user || user.role !== 'super_admin' || user.active !== true || !user.password_hash) {
    throw new ApiError(403, 'Backup password login is only available for super_admin.');
  }

  const valid = await bcrypt.compare(rawPass, user.password_hash);
  if (!valid) {
    throw new ApiError(401, 'Invalid super admin credentials.');
  }

  const now = new Date().toISOString();
  await query('UPDATE users SET last_active_at = $1 WHERE id = $2', [now, user.id]);
  return linkPaidOnboardingOnSignIn(await queryOne('SELECT * FROM users WHERE id = $1', [user.id]));
}

export async function createSession(userId,ownerVerified=false,verifiedEmail=null,portal='student',googleSub=null) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  const expiresAt = new Date(now + (ownerVerified?4*3600000:SESSION_TTL_MS)).toISOString();
  const createdAt = new Date(now).toISOString();

  if(portal==='learn'){
    await query('DELETE FROM lms_session WHERE expires_at<=now()');
    await query('INSERT INTO lms_session(token_hash,csrf_token,expires_at,email,google_sub) VALUES($1,$2,$3,$4,$5)',
      [tokenHash,csrfToken,expiresAt,verifiedEmail,googleSub]);
  }else{
    await query(
      `INSERT INTO sessions (token_hash,user_id,csrf_token,expires_at,created_at,owner_verified,verified_email,portal)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [tokenHash,userId,csrfToken,expiresAt,createdAt,ownerVerified,verifiedEmail,portal]
    );
  }
  return {sessionToken:rawToken,tokenHash,csrfToken,expiresAt,portal};
}

export async function deleteSession(rawToken,portal='student') {
  if (!rawToken) return;
  const table=portal==='learn'?'lms_session':'sessions';
  await query('DELETE FROM '+table+' WHERE token_hash=$1',[hashSessionToken(rawToken)]);
}

export async function revokeAllUserSessions(userId) {
  await query('DELETE FROM sessions WHERE user_id = $1', [userId]);
}

export function parseCookies(req) {
  const raw = String(req.headers?.cookie || '');
  const out = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isHttpsRequest(req) {
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').trim();
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (forwardedProto === 'https' || Boolean(req?.socket?.encrypted)) return true;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) return false;
  const baseUrl = (process.env.BASE_URL || '').trim().toLowerCase();
  return baseUrl.startsWith('https://') || process.env.NODE_ENV === 'production';
}

export function setAuthCookies(req, res, { sessionToken, csrfToken, portal }) {
  const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader('Set-Cookie', [
    `${scoped(SESSION_COOKIE_NAME,portal)}=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secureFlag}`,
    `${scoped(CSRF_COOKIE_NAME,portal)}=${encodeURIComponent(csrfToken)}; SameSite=Lax; Path=/; Max-Age=${maxAge}${secureFlag}`,
  ]);
}

export function clearAuthCookies(req, res) {
  const portal=req.sessionPortal;
  const secureFlag = isHttpsRequest(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', [
    `${scoped(SESSION_COOKIE_NAME,portal)}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureFlag}`,
    `${scoped(CSRF_COOKIE_NAME,portal)}=; SameSite=Lax; Path=/; Max-Age=0${secureFlag}`,
  ]);
}

export async function getSessionFromRequest(req) {
  const cookies = parseCookies(req);
  const portal=req.sessionPortal;
  const rawToken = cookies[scoped(SESSION_COOKIE_NAME,portal)];
  if (!rawToken) return null;

  const tokenHash = hashSessionToken(rawToken);
  if(portal==='learn'){
    const row=await queryOne('SELECT email,csrf_token,google_sub FROM lms_session WHERE token_hash=$1 AND expires_at>now()',[tokenHash]);
    if(!row)return null;
    return {sessionToken:rawToken,csrfToken:row.csrf_token,verifiedEmail:row.email,googleSub:row.google_sub,
      user:{email:row.email,role:'student',id:null}};
  }
  const row = await queryOne(
    `SELECT s.verified_email,s.owner_verified,s.token_hash, s.csrf_token, s.expires_at,
            u.id, u.email, u.name, u.role, u.photo_url, u.batch, u.active,
            payment.id AS linked_onboarding_id, payment.program_slot AS paid_onboarding_slot,
            u.subscription_plan, u.subscription_status,
            u.subscription_started_at, u.subscription_expires_at,
            u.last_active_at, u.created_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN onboarding_payments payment ON payment.id=u.linked_onboarding_id
       AND payment.status='paid' AND LOWER(payment.student_email)=LOWER(u.email)
       AND (payment.linked_user_id IS NULL OR payment.linked_user_id=u.id)
     WHERE s.token_hash = $1 AND s.portal=$2`,
    [tokenHash,portal]
  );

  if (!row) return null;
  if ((portal==='student')!==(row.role==='student'))return null;
  if (portal==='owner'&&(!row.owner_verified||row.email!==OWNER||campus()!=='main'))return null;
  if (row.email===OWNER&&process.env.OWNER_ONLY==='true'&&!row.owner_verified)return null;
  if (row.active !== true || new Date(row.expires_at).getTime() <= Date.now()) {
    await query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
    return null;
  }

  return {
    sessionToken: rawToken,
    tokenHash: row.token_hash,
    verifiedEmail: row.verified_email,
    csrfToken: row.csrf_token,
    expiresAt: row.expires_at,
    user: {
      owner: Boolean(row.owner_verified&&campus()==='main'&&row.email===OWNER&&['admin','super_admin'].includes(row.role)),
      ownerOnly: Boolean(campus()==='main'&&row.email===OWNER&&process.env.OWNER_ONLY==='true'),
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      photoUrl: row.photo_url || '',
      batch: row.batch,
      linked_onboarding_id: row.linked_onboarding_id || null,
      paid_onboarding_slot: row.paid_onboarding_slot || '',
      subscription_plan: row.subscription_plan || 'free',
      subscription_status: row.subscription_status || 'inactive',
      subscription_started_at: row.subscription_started_at || null,
      subscription_expires_at: row.subscription_expires_at || null,
      lastActiveAt: row.last_active_at,
      createdAt: row.created_at,
    },
  };
}

export function verifyCsrfIfSession(req, session) {
  if (!session) return;
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;

  const headerToken = String(req.headers['x-csrf-token'] || '').trim();
  const cookies = parseCookies(req);
  const portal=req.sessionPortal;
  const cookieToken = String(cookies[scoped(CSRF_COOKIE_NAME,portal)] || '').trim();

  if (
    !headerToken ||
    headerToken !== session.csrfToken ||
    (cookieToken && cookieToken !== session.csrfToken)
  ) {
    throw new ApiError(403, 'Invalid or missing CSRF token. Please refresh and try again.');
  }
}

export async function requireAuth(req) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    throw new ApiError(401, 'Authentication required. Please sign in.');
  }
  verifyCsrfIfSession(req, session);
  return session;
}

export async function requireRole(req, allowedRoles = []) {
  const session = await requireAuth(req);
  if (session.user.ownerOnly) throw new ApiError(403,"Use the owner portal.");
  if (!allowedRoles.includes(session.user.role)) {
    throw new ApiError(
      403,
      allowedRoles.includes('super_admin') && allowedRoles.length === 1
        ? 'Super admin access required.'
        : "You don't have admin access."
    );
  }
  return session;
}

export function serializeUserForClient(user) {
  if (!user) return null;
  return {
    canSetPricing: canSetPricing(user),
    canEditBranding: user.role==='super_admin'&&!user.owner&&user.email!==OWNER,
    owner: Boolean(user.owner),
    ownerOnly: Boolean(user.ownerOnly),
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    photoUrl: user.photo_url || user.photoUrl || '',
    linkedOnboardingId: user.linked_onboarding_id || null,
    paidOnboardingSlot: user.paid_onboarding_slot || '',
  };
}
