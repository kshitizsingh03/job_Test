import {learningSeat,jobStudentAccess,switchStudent} from './services/studentAccess.js';
import {randomBytes} from 'node:crypto';
import {requestPortal,oauthKey} from './lib/portal.js';
import {parseCookies} from './lib/auth.js';
import {campus,inCampus,prefix,inTransaction} from './db.js';
import {client,assertAdmission,check,OWNER,settings,admit,runBilling,ownerAction,ownerView,advice} from './services/platform.js';
import {billingView,checkout,verify,paymentEvent} from './services/checkout.js';
import {analysePractice} from './services/practiceAnalysis.js';
import { savePractice } from './services/practiceService.js';
import {getAdminProfile,saveAdminProfile,startGmail,completeGmail,disconnectGmail,sendInvitation} from './services/campusMail.js';
import {setPosterLike} from './services/adminService.js';
import { recentInvites, revokeInvite, claimInvite, promoteAdmin, editIdentity } from './services/placementService.js';
import { buildDraftResumeForAts } from './services/studentService.js';
import { loadServerEnv } from './env.js';
import {
  checkDbReachable,
  queryOne,
  getPool,
  runMigrations,
  validateDbEnv,
} from './db.js';
import {
  generateAndOptimizeResume,
  importResumeFromPdfBuffer,
  fixResumeIssue,
} from './resumeService.js';
import { ApiError, testLlmConnection, validateLlmEnv } from './lib/llm.js';
import {
  validateAuthEnv,
  ensureSuperAdmin,
  checkAuthRateLimit,
  verifyGoogleIdToken,
  buildGoogleOAuthUrl,
  exchangeGoogleCode,
  authenticateWithVerifiedGoogleUser,
  registerStudentWithPassword,
  loginStudentWithPassword,
  loginSuperAdminWithPassword,
  createSession,
  deleteSession,
  setAuthCookies,
  clearAuthCookies,
  getSessionFromRequest,
  requireAuth,
  requireRole,
  verifyCsrfIfSession,
  serializeUserForClient,
} from './lib/auth.js';
import {
  getStudentDashboardState,
  assertResumeQuotaAvailable,
  saveStudentProfile,
  saveJobPreferences,
  analyzeResumeAndSuggest,
  askAiMentor,
  suggestAimRoles,
  generateAimGapReport,
  markWelcomePopupSeen,
  getWeeklyProgressState,
  toggleWeeklyGoalTask,
  generateWeeklyReport,
  generateStudyGuideFromTests,
  listNotifications,
  markNotificationReadForUser,
  markAllNotificationsReadForUser,
  evaluateCareerAim,
  confirmCareerAim,
  startQuickTest,
  submitQuickTest,
} from './services/studentService.js';
import {
  listMockInterviews,
  startMockInterview,
  submitMockInterviewTurn,
  finishMockInterview,
  abandonMockInterview,
} from './services/mockInterviewService.js';
import {
  listBatchJobsForStudent,
  applyToJobForStudent,
} from './services/jobsService.js';
import {
  getAdminDashboardSummary,
  getJobReadyAdminSnapshot,
  assertWorkspaceProductAccess,getAdminBillingState,
  syncAndListBatches,
  createAdminBatch,
  submitAdminContactEnquiry,
  askAdminAssistant,
  listStudentsForAdmin,
  getStudentDetailForAdmin,
  updateStudentBatch,
  exportStudentsCsv,
  listAdminJobs,
  createAdminJob,
  updateAdminJob,
  deleteAdminJob,
  listPosters,
  createPoster,
  updatePoster,
  deletePoster,
  sendAdminAnnouncement,
  createServiceInterestRequest,
  listServiceInterestRequests,
  getAiUsageSummary,
  listAdmins,
  addAdminByEmail,
  removeAdminById,
  listAuditLogs,
} from './services/adminService.js';
import {
  getRazorpayConfigStatus,
  listOnboardingPayments,
} from './services/onboardingPaymentService.js';
import {
  getSubscriptionState,
  checkoutSubscriptionPlan,
  verifyRazorpaySubscriptionPayment,
} from './services/subscriptionService.js';
import { scoreResume } from './atsScorer.js';
import { MAX_PDF_BYTES } from './pdfExtractor.js';

loadServerEnv();

const MAX_JSON_BODY_BYTES = 3 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_PDF_BYTES + 128 * 1024; // 2 MB + multipart overhead

let bootstrapPromise = null;

export function validateRequiredEnv() {
  loadServerEnv();
  validateLlmEnv();
  validateDbEnv();
  validateAuthEnv();

  if (!(process.env.ADZUNA_APP_ID || '').trim() || !(process.env.ADZUNA_APP_KEY || '').trim()) {
    console.info(
      '[Startup] Optional ADZUNA_APP_ID/ADZUNA_APP_KEY not set — live job search is unavailable.'
    );
  }
}

export async function ensureBootstrapReady() {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      getPool();
      await runMigrations();
      await ensureSuperAdmin();
    })().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
  }
  return bootstrapPromise;
}

export function resetBootstrapForTests() {
  bootstrapPromise = null;
}

/**
 * Loads .env, validates required env vars, verifies Postgres pool, and seeds missing baseline rows.
 */
export async function ensureServerStartupEnv() {
  validateRequiredEnv();
  await ensureBootstrapReady();
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function sendRedirect(res, location) {
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.end();
}

function handleRouteError(res, err, fallbackMessage = 'Request failed.') {
  if (err instanceof ApiError) {
    sendJson(res, err.status, {
      ok: false,
      error: err.message,
      ...err.details,
    });
    return;
  }
  console.error('[API Error]', err?.message || err);
  sendJson(res, 500, {
    ok: false,
    error: fallbackMessage || "Request failed.",
  });
}

function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        reject(new ApiError(413, 'File too large. Maximum PDF size is 2 MB.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', (err) => reject(new ApiError(400, err.message)));
  });
}

async function readJsonBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      const trimmed = req.body.trim();
      if (!trimmed) return {};
      try {
        return JSON.parse(trimmed);
      } catch {
        throw new ApiError(400, 'Invalid JSON in request body.');
      }
    }
    if (Buffer.isBuffer(req.body)) {
      const trimmed = req.body.toString('utf8').trim();
      if (!trimmed) return {};
      try {
        return JSON.parse(trimmed);
      } catch {
        throw new ApiError(400, 'Invalid JSON in request body.');
      }
    }
    if (typeof req.body === 'object' && req.body !== null) {
      return req.body;
    }
  }

  const buf = await readRawBody(req, MAX_JSON_BODY_BYTES);
  const raw = buf.toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError(400, 'Invalid JSON in request body.');
  }
}

function extractMultipartFile(buffer, contentType) {
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!boundaryMatch) {
    throw new ApiError(400, 'Missing multipart boundary.');
  }
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const boundaryBuf = Buffer.from(`--${boundary}`, 'latin1');
  const headerSep = Buffer.from('\r\n\r\n', 'latin1');

  let pos = buffer.indexOf(boundaryBuf);
  while (pos !== -1) {
    const partStart = pos + boundaryBuf.length;
    if (buffer.subarray(partStart, partStart + 2).toString('latin1') === '--') break;

    const headerEnd = buffer.indexOf(headerSep, partStart);
    if (headerEnd === -1) break;

    const headersRaw = buffer.subarray(partStart, headerEnd).toString('utf8');
    const bodyStart = headerEnd + headerSep.length;
    const nextBoundary = buffer.indexOf(boundaryBuf, bodyStart);
    if (nextBoundary === -1) break;

    let bodyEnd = nextBoundary;
    if (buffer[bodyEnd - 2] === 13 && buffer[bodyEnd - 1] === 10) {
      bodyEnd -= 2;
    }

    if (/filename\*?=/i.test(headersRaw)) {
      const fieldNameMatch = headersRaw.match(/\bname="([^"]*)"/i);
      const fileNameMatch =
        headersRaw.match(/filename="([^"]*)"/i) || headersRaw.match(/filename=([^\r\n;]+)/i);
      const mimeMatch = headersRaw.match(/content-type:\s*([^\r\n;]+)/i);
      return {
        fieldName: fieldNameMatch?.[1] || 'file',
        fileName: (fileNameMatch?.[1] || 'resume.pdf').replace(/^"|"$/g, '').trim(),
        mimeType: mimeMatch?.[1]?.trim() || 'application/pdf',
        buffer: buffer.subarray(bodyStart, bodyEnd),
      };
    }

    pos = nextBoundary;
  }

  throw new ApiError(400, 'No PDF file found in upload.');
}

function getClientUserKey(req, bodyUserId) {
  const clientIp =
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'anon';
  return String(bodyUserId || clientIp);
}

export function getPublicBaseUrl(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5173').trim();
  const proto =
    req.headers['x-forwarded-proto']?.split(',')[0]?.trim() ||
    (req.socket?.encrypted ? 'https' : 'http');
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) {
    return `${proto}://${host}`;
  }
  const envBase = (process.env.BASE_URL || '').trim().replace(/\/+$/, '');
  if (envBase) return envBase;
  return `${proto}://${host}`;
}

function assertSameOriginRequest(req) {
  const originHeader = String(req.headers?.origin || '').trim();
  if (!originHeader) return;
  let parsedOrigin;
  try {
    parsedOrigin = new URL(originHeader).origin;
  } catch {
    throw new ApiError(403, 'Invalid request origin.');
  }
  const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').trim();
  const proto =
    req.headers['x-forwarded-proto']?.split(',')[0]?.trim() ||
    (req.socket?.encrypted ? 'https' : 'http');
  const allowedOrigins = new Set();
  if (requestHost) allowedOrigins.add(`${proto}://${requestHost}`);
  const envBase = (process.env.BASE_URL || '').trim();
  if (envBase) {
    try {
      allowedOrigins.add(new URL(envBase).origin);
    } catch {
      // ignore invalid BASE_URL
    }
  }
  if (allowedOrigins.size > 0 && !allowedOrigins.has(parsedOrigin)) {
    throw new ApiError(403, 'Cross-origin request denied.');
  }
}

async function checkLlmReachable(customFetch = null) {
  const baseUrl = (process.env.LLM_BASE_URL || '').trim();
  const apiKey = (process.env.LLM_API_KEY || '').trim();
  const model = (process.env.LLM_MODEL || '').trim();
  if (!baseUrl || !apiKey || !model) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  const fetcher = customFetch || fetch;
  try {
    const parsed = new URL(baseUrl);
    await fetcher(parsed.origin, { method: 'HEAD', signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Shared Node HTTP handler for all /api/* routes (local dev, standalone Node, and Vercel serverless).
 */
export async function handleApiRequest(req, res, deps = {}) {
  const rawUrl = String(req.url || '');
  const parsedUrl = new URL(rawUrl, 'http://localhost');
  const url = parsedUrl.pathname;
  if (!url.startsWith('/api/')) return false;
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');

  if (
    !(process.env.LLM_API_KEY || '').trim() ||
    !(process.env.DATABASE_URL || '').trim() ||
    !(process.env.GOOGLE_CLIENT_ID || '').trim() ||
    !(process.env.ADMIN_EMAIL || '').trim()
  ) {
    loadServerEnv();
  }

  // -------------------------------------------------------------------------
  // Health & Diagnostics (runs before DB bootstrap so /api/health never crashes)
  // -------------------------------------------------------------------------
  if (req.method === 'GET' && url === '/api/health') {
    const requiredVars = [
      'LLM_API_KEY',
      'LLM_BASE_URL',
      'LLM_MODEL',
      'DATABASE_URL',
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
      'ADMIN_EMAIL',
      'ADMIN_PASSWORD',
    ];
    const missing = requiredVars.filter((name) => !(process.env[name] || '').trim());

    const dbConfigured = Boolean((process.env.DATABASE_URL || '').trim()) || Boolean(deps.skipDbEnv);
    const llmConfigured = Boolean(
      (process.env.LLM_API_KEY || '').trim() &&
        (process.env.LLM_BASE_URL || '').trim() &&
        (process.env.LLM_MODEL || '').trim()
    );
    const googleConfigured = Boolean(
      (process.env.GOOGLE_CLIENT_ID || '').trim() &&
        (process.env.GOOGLE_CLIENT_SECRET || '').trim()
    );
    const adzunaConfigured = Boolean(
      (process.env.ADZUNA_APP_ID || '').trim() &&
        (process.env.ADZUNA_APP_KEY || '').trim()
    );
    const razorpayStatus = getRazorpayConfigStatus();

    const [dbReachable, llmReachable] = await Promise.all([
      checkDbReachable(),
      checkLlmReachable(deps.fetch),
    ]);

    sendJson(res, 200, {
      ok: missing.length === 0 && dbReachable,
      configured: missing.length === 0,
      missing,
      db: { configured: dbConfigured, reachable: dbReachable },
      llm: { configured: llmConfigured, reachable: llmReachable },
      google: { configured: googleConfigured },
      adzuna: { configured: adzunaConfigured },
      razorpay: { configured: razorpayStatus.configured },
    });
    return true;
  }

  if (req.method === 'GET' && url === '/api/llm-test') {
    if(!process.env.CRON_SECRET||req.headers.authorization!=='Bearer '+process.env.CRON_SECRET){
      sendJson(res,403,{ok:false,error:'Private diagnostic.'});return true;
    }
    try {
      const result = await testLlmConnection();
      sendJson(res, 200, result);
    } catch (err) {
      handleRouteError(res, err, 'LLM test failed. Check server logs.');
    }
    return true;
  }

  try {
    await ensureBootstrapReady();
  } catch (err) {
    handleRouteError(res, err, 'Database initialization failed.');
    return true;
  }

  try {
    if(!['GET','HEAD','OPTIONS'].includes(req.method)&&url!=='/api/razorpay/webhook')assertSameOriginRequest(req);
    let slug=req.headers['x-campus']||'main';
    if(/^\/api\/(admin|student)\/lms\/(media|cover)$/.test(url))slug=parsedUrl.searchParams.get('campus')||slug;
    if(url==='/api/auth/google/start'||url==='/api/razorpay/webhook')slug=parsedUrl.searchParams.get('campus')||'main';
    if(url==='/api/auth/google/callback'){
      const pin=parseCookies(req)[oauthKey(parsedUrl.searchParams.get('state'))];
      check(pin,'Login expired. Restart sign-in.',403);
      slug=pin.split('.')[0];
    }
    if(url==='/api/admin/gmail/callback')slug=(parsedUrl.searchParams.get('state')||'').split('.')[0];
    if(url==='/api/razorpay/webhook'&&parsedUrl.searchParams.get('kind')==='wallet')slug='main';
    return await inCampus(slug,async()=>{
      if(slug!=='main')await client();
      return dispatch(req,res,deps,url,parsedUrl);
    });
  } catch(e){handleRouteError(res,e);return true}
}

async function googleSession(googleUser,portal){
  const shared=portal==='hub';
  if(shared)portal=await learningSeat(googleUser.email)?'learn':'student';
  if(portal==='learn'){
    const {checkEnrolment}=await import('./services/lmsService.js');
    await checkEnrolment(googleUser.email);
    const user={email:googleUser.email,name:googleUser.name,role:'student'};
    const choose=shared&&Boolean(await jobStudentAccess(user.email,googleUser.sub));
    const session=await createSession(null,false,user.email,'learn',googleUser.sub);
    return {user,session,choose};
  }
  if(portal==='student')await assertWorkspaceProductAccess('Job Ready');
  const owner=campus()==='main'&&googleUser.email===OWNER&&portal!=='student';
  if(portal==='owner')check(owner,'Owner access required.',403);
  const user=await authenticateWithVerifiedGoogleUser(googleUser,portal==='owner'?'admin':portal);
  user.owner=owner;
  user.ownerOnly=owner&&process.env.OWNER_ONLY==='true';
  if(user.ownerOnly)portal='owner';
  return {user,session:await createSession(user.id,owner,googleUser.email,portal)};
}

async function dispatch(req,res,deps,url,parsedUrl){
  req.sessionPortal=requestPortal(url,req);
  const isPost=req.method==='POST';
  const done=data=>{sendJson(res,200,{ok:true,...data});return true};
  if(isPost&&url==='/api/student/lms/password'){
    checkAuthRateLimit(req,'learn-password:'+campus());
    check(/^application\/json(?:;|$)/i.test(req.headers['content-type']||''),'Use JSON.',415);
    const {passwordSession}=await import('./services/lmsPassword.js');
    const session=await passwordSession(await readJsonBody(req));
    setAuthCookies(req,res,session);
    res.setHeader('Cache-Control','no-store');
    return done({});
  }
  if(url==='/api/student/lms'||url.startsWith('/api/student/lms/')){
    const session=await requireRole(req,['student']);
    const {user,verifiedEmail}=session;
    check(verifiedEmail && verifiedEmail===user.email,'Sign in with your enrolled email.',401);
    if(url==='/api/student/lms/open-job'&&isPost){
      await switchStudent(req,res,session);
      return done({destination:prefix()+'/'});
    }
    const {handleLearning}=await import('./services/lmsService.js');
    return handleLearning({req,res,url,parsedUrl,user,googleSub:session.googleSub,done,readJsonBody,deps});
  }
  if(url==='/api/admin/lms'||url.startsWith('/api/admin/lms/')){
    const {user}=await requireRole(req,['admin','super_admin']);
    const {handleLms}=await import('./services/lmsService.js');
    return handleLms({req,res,url,parsedUrl,user,done,readJsonBody,deps,checkAuthRateLimit});
  }
  if(req.method==='GET'&&url==='/api/cron/billing'){
    check(process.env.CRON_SECRET&&req.headers.authorization==='Bearer '+process.env.CRON_SECRET,'Private task.',403);
    return done(await runBilling());
  }
  if(url.startsWith('/api/owner/')){
    const {user}=await requireAuth(req);
    check(user.owner,'Owner access required.',403);
    if(!isPost&&url==='/api/owner/overview')return done(await ownerView());
    check(isPost,'Unsupported operation.');
    const b=await readJsonBody(req);
    if(url==='/api/owner/assistant'){
      checkAuthRateLimit(req,'owner-help');
      return done(await advice(user,b.question));
    }
    check(url==='/api/owner/action','Unknown owner action.');
    return done(await ownerAction(user,b));
  }
  if(url.startsWith('/api/admin/billing')){
    const {user}=await requireRole(req,['admin','super_admin']);
    if(!isPost&&url==='/api/admin/billing')return done({billing:await billingView()});
    check(isPost,'Unsupported operation.');
    const body=await readJsonBody(req);
    if(url==='/api/admin/billing/checkout')checkAuthRateLimit(req,'wallet:'+user.id);
    if(url==='/api/admin/billing/checkout')return done(await checkout(user.id,body,'wallet',deps.fetch));
    if(url==='/api/admin/billing/verify')return done(await verify(user.id,body,'wallet',deps.fetch));
    if(url==='/api/admin/billing/admit'){
      await assertWorkspaceProductAccess('Job Ready');
      return done(await admit(user,body));
    }
    check(url==='/api/admin/billing/settings','Unknown billing action.');
    return done(await settings(user,body));
  }
  if(isPost&&url.startsWith('/api/admin/onboardings'))throw new ApiError(410,'Use manual activation or student checkout.');
  if(['/api/auth/register','/api/auth/login','/api/auth/admin/login'].includes(url)&&campus()!=='main')throw new ApiError(403,'Use your verified Google account.');
  // -------------------------------------------------------------------------
  // Auth Routes (Student + Admin + Google Sign-In)
  // -------------------------------------------------------------------------
  if (req.method === 'GET' && url === '/api/auth/me') {
    try {
      const session = await getSessionFromRequest(req);
      const {activeProducts}=await getAdminBillingState();
      sendJson(res, 200, {
        lmsOnly:activeProducts.includes('LMS')&&!activeProducts.includes('Job Ready'),
        ok: true,
        user: session ? {...serializeUserForClient(session.user),
          products:req.sessionPortal==='admin'?activeProducts:undefined} : null,
        csrfToken: session ? session.csrfToken : null,
        googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if(url==='/api/auth/register'||url==='/api/auth/login')await assertWorkspaceProductAccess('Job Ready');
  if (req.method === 'POST' && url === '/api/auth/register') {
    try {
      checkAuthRateLimit(req, 'register');
      const body = await readJsonBody(req);
      const user = await registerStudentWithPassword(body);
      const session = await createSession(user.id);
      setAuthCookies(req, res, session);
      sendJson(res, 201, {
        ok: true,
        user: serializeUserForClient(user),
        csrfToken: session.csrfToken,
      });
    } catch (err) {
      handleRouteError(res, err, 'Registration failed.');
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/auth/login') {
    try {
      checkAuthRateLimit(req, 'student-login');
      const body = await readJsonBody(req);
      const user = await loginStudentWithPassword(body);
      const session = await createSession(user.id);
      setAuthCookies(req, res, session);
      sendJson(res, 200, {
        ok: true,
        user: serializeUserForClient(user),
        csrfToken: session.csrfToken,
      });
    } catch (err) {
      handleRouteError(res, err, 'Sign-in failed.');
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/auth/admin/login') {
    try {
      checkAuthRateLimit(req, 'admin-login');
      const body = await readJsonBody(req);
      const user = await loginSuperAdminWithPassword(body);
      const {activeProducts}=await getAdminBillingState();
      const session = await createSession(user.id,false,null,'admin');
      setAuthCookies(req, res, session);
      sendJson(res, 200, {
        ok: true,
        user: {...serializeUserForClient(user),products:activeProducts},
        csrfToken: session.csrfToken,
      });
    } catch (err) {
      handleRouteError(res, err, 'Admin sign-in failed.');
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/auth/google') {
    try {
      checkAuthRateLimit(req, 'google-auth');
      const body = await readJsonBody(req);
      const portal = ['admin','owner','learn','hub'].includes(body.portal)?body.portal:'student';
      const googleUser = await verifyGoogleIdToken(body.idToken, deps.verifyGoogleToken);
      const {user,session,choose}=await googleSession(googleUser,portal);
      setAuthCookies(req, res, session);
      sendJson(res, 200, {
        ok: true, portal:session.portal, choose:Boolean(choose),
        user: serializeUserForClient(user),
        csrfToken: session.csrfToken,
      });
    } catch (err) {
      handleRouteError(res, err, 'Google sign-in failed.');
    }
    return true;
  }

  if (req.method === 'GET' && url === '/api/auth/google/start') {
    try {
      checkAuthRateLimit(req, 'google-oauth-start');
      const target = parsedUrl.searchParams.get('portal');
      const portal = ['admin','owner','learn','hub'].includes(target) ? target : 'student';
      const redirectUri = `${getPublicBaseUrl(req)}/api/auth/google/callback`;
      const stateNonce = randomBytes(32).toString('hex');
      res.setHeader('Set-Cookie','jr_oauth_'+stateNonce+'='+campus()+'.'+portal+'.'+stateNonce+'; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=600'+(redirectUri.startsWith('https:')?'; Secure':''));
      const authUrl = buildGoogleOAuthUrl({ portal, redirectUri, state: stateNonce });
      sendRedirect(res, authUrl);
    } catch (err) {
      handleRouteError(res, err, 'Failed to start Google OAuth.');
    }
    return true;
  }

  if (req.method === 'GET' && url === '/api/auth/google/callback') {
    let portal = 'student';
    try {
      const stateRaw = parsedUrl.searchParams.get('state') || '{}';
      const stateObj = JSON.parse(stateRaw);
      portal = ['admin','owner','learn','hub'].includes(stateObj.portal) ? stateObj.portal : 'student';
    } catch {
      portal = 'student';
    }

    const errorParam = parsedUrl.searchParams.get('error');
    const loginPath = prefix()+(portal==='owner'?'/saas':portal === 'admin' ? '/admin/login' : portal==='learn'?'/learn':'/login');
    if (errorParam) {
      sendRedirect(res, `${loginPath}?error=${encodeURIComponent('Google sign-in was cancelled.')}`);
      return true;
    }

    try {
      const nonce=JSON.parse(parsedUrl.searchParams.get('state')||'{}').nonce;
      check(oauthKey(parsedUrl.searchParams.get('state'))&&parseCookies(req)['jr_oauth_'+nonce]===campus()+'.'+portal+'.'+nonce,'Restart Google sign-in.',403);
      const code = parsedUrl.searchParams.get('code');
      if (!code) throw new ApiError(400, 'Missing authorization code from Google.');
      const redirectUri = `${getPublicBaseUrl(req)}/api/auth/google/callback`;
      const googleUser = await (deps.exchangeGoogleCode||exchangeGoogleCode)({ code, redirectUri });
      const {session,choose}=await googleSession(googleUser,portal);
      setAuthCookies(req,res,session);
      res.setHeader('Set-Cookie',[...res.getHeader('Set-Cookie'),'jr_oauth_'+nonce+'=; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=0'+(redirectUri.startsWith('https:')?'; Secure':'')]);
      sendRedirect(res,prefix()+(session.portal==='owner'?'/saas':portal==='admin'?'/enter':session.portal==='learn'?(choose?'/learn?choose=1':'/learn'):'/'));
    } catch (err) {
      const msg = err instanceof ApiError?err.message:'Google sign-in failed. Please try again.';
      sendRedirect(res, `${loginPath}?error=${encodeURIComponent(msg)}`);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/auth/logout') {
    try {
      const session = await getSessionFromRequest(req);
      if (session) {
        verifyCsrfIfSession(req,session);
        await deleteSession(session.sessionToken,req.sessionPortal);
      }
      clearAuthCookies(req, res);
      sendJson(res, 200, { ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Resume Routes (also persist to Postgres if authenticated)
  // -------------------------------------------------------------------------
  if(req.sessionPortal==='student'&&url!=='/api/razorpay/webhook')await assertWorkspaceProductAccess('Job Ready');
  if (req.method === 'POST' && url === '/api/resume/import') {
    let step = 'upload_parse';
    try {
      const session = await requireAuth(req);
      const contentType = String(req.headers['content-type'] || '');
      let fileBuffer;
      let mimeType = '';
      let fileName = 'resume.pdf';
      let fieldName = 'file';

      if (contentType.toLowerCase().includes('multipart/form-data')) {
        const rawBuf = Buffer.isBuffer(req.body)
          ? req.body
          : await readRawBody(req, MAX_MULTIPART_BYTES);
        const extracted = extractMultipartFile(rawBuf, contentType);
        fileBuffer = extracted.buffer;
        mimeType = extracted.mimeType;
        fileName = extracted.fileName;
        fieldName = extracted.fieldName;
      } else {
        const body = await readJsonBody(req);
        if (!body.dataBase64) {
          throw new ApiError(400, 'Please upload a PDF file.');
        }
        fileBuffer = Buffer.from(String(body.dataBase64), 'base64');
        mimeType = String(body.mimeType || 'application/pdf');
        fileName = String(body.fileName || 'resume.pdf');
      }

      console.info('[PDF Import] Upload received:', {
        step: 'upload_parse',
        fieldName,
        fileSizeBytes: fileBuffer.length,
        mimeType: mimeType || 'unknown',
        isPdfExtension: fileName.toLowerCase().endsWith('.pdf'),
      });

      if (fileBuffer.length > MAX_PDF_BYTES) {
        throw new ApiError(413, 'File too large. Maximum PDF size is 2 MB.');
      }

      if (!fileName.toLowerCase().endsWith('.pdf') && !mimeType.toLowerCase().includes('pdf')) {
        throw new ApiError(400, 'Not a PDF. Please upload a valid .pdf file.');
      }

      step = 'process_pdf';
      const result = await importResumeFromPdfBuffer(fileBuffer, { mimeType, fileName });
      fileBuffer = null;

      if (session) {
        const saved = await queryOne('SELECT intake_json, career_aim FROM student_profiles WHERE user_id=$1',[session.user.id]);
        const previous = saved?.intake_json?.personal || {};
        for (const key of ['name','email','linkedin','github']) {
          if (!result.intake.personal[key]) result.intake.personal[key] = previous[key] || session.user[key] || '';
        }
        if (saved?.career_aim) result.intake.target.role = saved.career_aim;
        const resume = buildDraftResumeForAts(result.intake);
        result.atsReport = scoreResume(resume, result.intake);
        await saveStudentProfile(session.user.id, {
          resume, atsReport: result.atsReport,
          intake: result.intake,
          tokenDelta: result.meta?.tokenLog || null,
        });
      }

      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      console.error('[PDF Import] Request failed:', {
        step,
        status: err instanceof ApiError ? err.status : 500,
        error: err?.message || String(err),
      });
      handleRouteError(res, err, 'Failed to import PDF resume.');
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/razorpay/webhook') {
    try {
      const rawBuf = Buffer.isBuffer(req.body)?req.body:
        typeof req.body==='string'?Buffer.from(req.body):await readRawBody(req, 1024 * 1024);
      const signature = req.headers['x-razorpay-signature'] || '';
      const result = {ok:true,...await paymentEvent(rawBuf,signature,parsedUrl.searchParams.get('kind')==='wallet'?'wallet':'student')};
      sendJson(res, 200, result);
    } catch (err) {
      handleRouteError(res, err, 'Webhook verification failed.');
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/resume/generate') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const intake = body.intake || body;
      await assertResumeQuotaAvailable(session.user);
      const result = await generateAndOptimizeResume(intake, session.user.id, {
        bypassCache: body.regenerate === true,
      });
      await saveStudentProfile(session.user.id, {
        intake, resume:result.resume, atsReport:result.atsReport,
        tokenDelta:result.meta?.tokenLog||null,
      },session.user);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err, 'Unexpected server error while generating resume.');
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/resume/fix') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const userKey = session ? session.user.id : getClientUserKey(req, body.userId);
      const result = await fixResumeIssue({
        resume: body.resume,
        intake: body.intake,
        issueId: body.issueId,
        userInput: body.userInput || '',
        userKey,
      });
      if (session) {
        await saveStudentProfile(session.user.id, {
          intake: body.intake,
          resume: result.resume,
          atsReport: result.atsReport,
          tokenDelta: result.meta?.tokenLog || null,
        });
      }
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err, 'Failed to apply fix.');
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/resume/score') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      if (!body.resume || !body.intake) {
        throw new ApiError(400, 'Both resume and intake fields are required.');
      }
      const atsReport = scoreResume(body.resume, body.intake);
      if (session) {
        await saveStudentProfile(session.user.id, {
          intake: body.intake,
          resume: body.resume,
          atsReport,
        });
      }
      sendJson(res, 200, { ok: true, atsReport });
    } catch (err) {
      handleRouteError(res, err, 'Scoring failed.');
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Student Flow Routes (Authenticated)
  // -------------------------------------------------------------------------
  if (req.method === 'GET' && url === '/api/student/dashboard') {
    try {
      const session = await requireAuth(req);
      sendJson(res, 200, { ok: true, ...(await getStudentDashboardState(session.user.id)) });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/profile') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const state = await saveStudentProfile(session.user.id, body);
      sendJson(res, 200, { ok: true, ...state });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/job-preferences') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const prefs = await saveJobPreferences(session.user.id, body);
      sendJson(res, 200, { ok: true, ...prefs });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/analyze-resume') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const analysis = await analyzeResumeAndSuggest(session.user.id, body);
      sendJson(res, 200, { ok: true, ...analysis });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/mentor') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const result = await askAiMentor(session.user.id, body);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/aim-suggestions') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const result = await suggestAimRoles(session.user.id, body);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/onboarding/complete') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const state = await generateAimGapReport(session.user.id, {
        ...body,
        isRefresh: false,
      });
      sendJson(res, 200, { ok: true, ...state });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/gap-report/refresh') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const state = await generateAimGapReport(session.user.id, {
        ...body,
        bypassCache: Boolean(body?.bypassCache),
        isRefresh: true,
      });
      sendJson(res, 200, { ok: true, ...state });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/welcome-seen') {
    try {
      const session = await requireAuth(req);
      const result = await markWelcomePopupSeen(session.user.id);
      sendJson(res, 200, result);
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'GET' && url === '/api/student/weekly') {
    try {
      const session = await requireAuth(req);
      const weekly = await getWeeklyProgressState(session.user.id);
      sendJson(res, 200, { ok: true, ...weekly });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/weekly/toggle') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const weekly = await toggleWeeklyGoalTask(session.user.id, body);
      sendJson(res, 200, { ok: true, ...weekly });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/weekly/report') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const weekly = await generateWeeklyReport(session.user.id, body);
      sendJson(res, 200, { ok: true, ...weekly });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'GET' && url === '/api/student/subscription') {
    try {
      const session = await requireAuth(req);
      sendJson(res, 200, { ok: true, ...(await getSubscriptionState(session.user.id)) });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/subscription/checkout') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      checkAuthRateLimit(req,'checkout:'+session.user.id);
      const result = await checkoutSubscriptionPlan(session.user.id, body, deps.fetch);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/subscription/verify') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const result = await verifyRazorpaySubscriptionPayment(session.user.id, body,deps.fetch);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/study-guide') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const result = await generateStudyGuideFromTests(session.user.id, body);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'GET' && url === '/api/student/notifications') {
    try {
      const session = await requireAuth(req);
      const notifications = await listNotifications(session.user.id);
      sendJson(res, 200, {
        ok: true,
        notifications,
        unreadNotificationCount: notifications.filter((n) => !n.readAt).length,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/notifications/read') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const result = await markNotificationReadForUser(session.user.id, body?.id);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/notifications/read-all') {
    try {
      const session = await requireAuth(req);
      const result = await markAllNotificationsReadForUser(session.user.id);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method==='POST' && url==='/api/student/posters/like') {
    try{
      assertSameOriginRequest(req);
      const {user}=await requireRole(req,['student']);
      sendJson(res,200,{ok:true,...await setPosterLike(user.id,await readJsonBody(req))});
    }catch(e){handleRouteError(res,e)}
    return true;
  }
  if (req.method === 'GET' && url === '/api/posters') {
    try {
      const session = await requireAuth(req);
      sendJson(res, 200, { ok: true, posters: await listPosters(session.user.id) });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/career-aim') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const result = await evaluateCareerAim(session.user.id, body);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/career-aim/confirm') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const result = await confirmCareerAim(session.user.id, body);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if(req.method==='POST' && url==='/api/student/practice/analysis'){
    try{
      assertSameOriginRequest(req);
      const {user}=await requireRole(req,['student']);
      const {groupId}=await readJsonBody(req);
      const report=await analysePractice(user,deps.callLlm,groupId);
      sendJson(res,200,{ok:true,...report});
    }catch(err){handleRouteError(res,err)}
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/practice') {
    try {
      assertSameOriginRequest(req);
      const {user} = await requireRole(req,['student']);
      const attempt = await savePractice(user.id,await readJsonBody(req));
      sendJson(res,200,{ok:true,attempt});
    } catch (err) { handleRouteError(res,err); }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/quick-test/start') {
    try {
      const session = await requireAuth(req);
      const result = await startQuickTest(session.user.id);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/quick-test/submit') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const result = await submitQuickTest(session.user.id, body);
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // AI Mock Interview Routes (Practice Arena - JobReady Pro ₹400/mo)
  // -------------------------------------------------------------------------
  if (req.method === 'GET' && url === '/api/student/mock-interviews') {
    try {
      const session = await requireAuth(req);
      sendJson(res, 200, { ok: true, ...(await listMockInterviews(session.user)) });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/student/mock-interview/start') {
    try {
      assertSameOriginRequest(req);
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const result = await startMockInterview(
        session.user,
        body,
        deps.callLlm ? { callLlmFn: deps.callLlm } : undefined
      );
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  const mockMatch = /^\/api\/student\/mock-interview\/([0-9a-f-]{8,64})\/(turn|finish|abandon)$/i.exec(
    url
  );
  if (req.method === 'POST' && mockMatch) {
    const [, interviewId, action] = mockMatch;
    try {
      assertSameOriginRequest(req);
      const session = await requireAuth(req);
      const llmOpts = deps.callLlm ? { callLlmFn: deps.callLlm } : undefined;
      if (action === 'turn') {
        const body = await readJsonBody(req);
        sendJson(
          res,
          200,
          { ok: true, ...(await submitMockInterviewTurn(session.user, interviewId, body, llmOpts)) }
        );
      } else if (action === 'finish') {
        sendJson(
          res,
          200,
          { ok: true, ...(await finishMockInterview(session.user, interviewId, llmOpts)) }
        );
      } else {
        sendJson(res, 200, await abandonMockInterview(session.user, interviewId));
      }
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Jobs Routes (Authenticated)
  // -------------------------------------------------------------------------
  if (req.method === 'GET' && url === '/api/jobs/batches') {
    try {
      const session = await requireAuth(req);
      sendJson(res, 200, { ok: true, ...(await listBatchJobsForStudent(session.user.id)) });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/jobs/search') {
    sendJson(res,410,{ok:false,error:'External search has been retired. See your batch openings.'});
    return true;
  }

  if (req.method === 'POST' && url === '/api/jobs/apply') {
    try {
      const session = await requireAuth(req);
      const body = await readJsonBody(req);
      const application = await applyToJobForStudent(session.user.id, body);
      sendJson(res, 200, { ok: true, application });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Admin Routes (Server-side role guard: admin OR super_admin)
  // -------------------------------------------------------------------------
  if(req.method==='GET'&&url==='/api/admin/gmail/callback'){
    try{
      const session=await requireRole(req,['admin','super_admin']);
      await completeGmail(session,parsedUrl.searchParams);
      sendRedirect(res,prefix()+'/admin/profile?mail=connected');
    }catch{sendRedirect(res,prefix()+'/admin/profile?mail=error')}
    return true;
  }
  if((req.method==='GET'&&url==='/api/admin/profile')||
     (req.method==='POST'&&['/api/admin/profile','/api/admin/gmail/connect','/api/admin/gmail/disconnect'].includes(url))){
    try{
      if(req.method==='POST')assertSameOriginRequest(req);
      const session=await requireRole(req,['admin','super_admin']);
      const {user}=session;
      if(url.endsWith('/connect'))sendJson(res,200,{ok:true,url:await startGmail(session)});
      else {
        const profile=req.method==='GET'?await getAdminProfile(user):url.endsWith('/disconnect')?
          await disconnectGmail(user):await saveAdminProfile(user,await readJsonBody(req));
        sendJson(res,200,{ok:true,profile});
      }
    }catch(e){handleRouteError(res,e)}
    return true;
  }
  if (req.method === 'POST' && ['/api/student/invites/claim','/api/student/identity',
      '/api/admin/promote','/api/admin/invites','/api/admin/invites/revoke'].includes(url)) {
    try {
      assertSameOriginRequest(req);
      const roles = url.startsWith('/api/student/') ? ['student'] :
        url === '/api/admin/promote' ? ['super_admin'] : ['admin','super_admin'];
      const { user } = await requireRole(req,roles);
      const body = await readJsonBody(req);
      if (url.includes('/invites')) await assertWorkspaceProductAccess('Job Ready');
      let result;
      if (url === '/api/student/invites/claim') result = await claimInvite(user,body.token);
      if (url === '/api/student/identity') await editIdentity(user,body);
      if (url === '/api/admin/promote') await promoteAdmin(user,body.id);
      if (url === '/api/admin/invites'){
        await inTransaction(async()=>assertAdmission(await client(true)));
        result = await sendInvitation(user,body,deps.fetch);
      }
      if (url === '/api/admin/invites/revoke') await revokeInvite(user,body.id);
      sendJson(res,200,{ok:true,...result});
    } catch (err) { handleRouteError(res,err); }
    return true;
  }
  if (req.method==='GET' && url==='/api/admin/invites') {
    try {
      await requireRole(req,['admin','super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      sendJson(res,200,{ok:true,invites:await recentInvites()});
    } catch (err) { handleRouteError(res,err); }
    return true;
  }

  if (req.method === 'GET' && url === '/api/admin/dashboard') {
    try {
      const session = await requireRole(req, ['admin', 'super_admin']);
      const commerce=await billingView();
      sendJson(res, 200, { ok: true, ...(await getJobReadyAdminSnapshot(session.user)),commerce });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'GET' && url === '/api/admin/batches') {
    try {
      await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      sendJson(res, 200, { ok: true, batches: await syncAndListBatches() });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/admin/batches') {
    try {
      assertSameOriginRequest(req);
      const session = await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const body = await readJsonBody(req);
      await createAdminBatch(session.user, body?.name);
      const commerce=await billingView();
      sendJson(res, 200, { ok: true, ...(await getJobReadyAdminSnapshot(session.user)),commerce });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/admin/contact') {
    try {
      assertSameOriginRequest(req);
      const session = await requireRole(req, ['admin', 'super_admin']);
      const body = await readJsonBody(req);
      await submitAdminContactEnquiry(session.user, {
        product: body?.product,
        message: body?.message,
      });
      res.statusCode = 204;
      res.end();
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/admin/assistant') {
    try {
      assertSameOriginRequest(req);
      const session = await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const body = await readJsonBody(req);
      const result = await askAdminAssistant(
        session.user,
        body?.question,
        deps.callLlm ? { callLlmFn: deps.callLlm } : undefined
      );
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/admin/announcements') {
    try {
      assertSameOriginRequest(req);
      const session = await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const body = await readJsonBody(req);
      const result = await sendAdminAnnouncement(session.user, body);
      sendJson(res, 201, result);
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  // Admin: Onboarding + Razorpay Links & Offline Mark-Paid
  if (req.method === 'GET' && url === '/api/admin/onboardings') {
    try {
      await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const data = await listOnboardingPayments({
        search: parsedUrl.searchParams.get('search') || '',
        slot: parsedUrl.searchParams.get('slot') || 'all',
        status: parsedUrl.searchParams.get('status') || 'all',
      });
      sendJson(res, 200, { ok: true, ...data });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  // Admin: More Services Interest Requests & Super Admin AI Usage Panel
  if (req.method === 'POST' && url === '/api/admin/services/interest') {
    try {
      assertSameOriginRequest(req);
      const session = await requireRole(req, ['admin', 'super_admin']);
      const body = await readJsonBody(req);
      const result = await createServiceInterestRequest(session.user, body?.serviceName, body?.message);
      sendJson(res, 201, result);
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'GET' && url === '/api/admin/services/interest') {
    try {
      await requireRole(req, ['super_admin']);
      sendJson(res, 200, { ok: true, requests: await listServiceInterestRequests() });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'GET' && url === '/api/admin/ai-usage') {
    try {
      await requireRole(req, ['super_admin']);
      sendJson(res, 200, { ok: true, ...(await getAiUsageSummary()) });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'GET' && url === '/api/admin/students') {
    try {
      await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const students = await listStudentsForAdmin({
        search: parsedUrl.searchParams.get('search') || '',
        batch: parsedUrl.searchParams.get('batch') || 'all',
        status: parsedUrl.searchParams.get('status') || 'all',
      });
      sendJson(res, 200, { ok: true, students });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'GET' && url === '/api/admin/students/export') {
    try {
      await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const csv = await exportStudentsCsv();
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="jobready-students.csv"');
      res.end(csv);
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'PUT' && url.startsWith('/api/admin/students/') && url.endsWith('/batch')) {
    try {
      assertSameOriginRequest(req);
      const session = await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const studentId = decodeURIComponent(
        url.slice('/api/admin/students/'.length, -'/batch'.length)
      );
      const body = await readJsonBody(req);
      sendJson(res, 200, await updateStudentBatch(session.user, studentId, body.batch));
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'GET' && url.startsWith('/api/admin/students/')) {
    try {
      await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const studentId = decodeURIComponent(url.slice('/api/admin/students/'.length));
      sendJson(res, 200, { ok: true, student: await getStudentDetailForAdmin(studentId) });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'GET' && url === '/api/admin/jobs') {
    try {
      await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      sendJson(res, 200, { ok: true, jobs: await listAdminJobs() });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/admin/jobs') {
    try {
      assertSameOriginRequest(req);
      const session = await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const body = await readJsonBody(req);
      const job = await createAdminJob(session.user, body);
      sendJson(res, 201, { ok: true, job });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'PUT' && url.startsWith('/api/admin/jobs/')) {
    try {
      assertSameOriginRequest(req);
      const session = await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const jobId = decodeURIComponent(url.slice('/api/admin/jobs/'.length));
      const body = await readJsonBody(req);
      const job = await updateAdminJob(session.user, jobId, body);
      sendJson(res, 200, { ok: true, job });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'DELETE' && url.startsWith('/api/admin/jobs/')) {
    try {
      assertSameOriginRequest(req);
      const session = await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const jobId = decodeURIComponent(url.slice('/api/admin/jobs/'.length));
      sendJson(res, 200, await deleteAdminJob(session.user, jobId));
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Admin Posters CRUD (admin OR super_admin)
  // -------------------------------------------------------------------------
  if (req.method === 'GET' && url === '/api/admin/posters') {
    try {
      await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      sendJson(res, 200, { ok: true, posters: await listPosters() });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/admin/posters') {
    try {
      assertSameOriginRequest(req);
      const session = await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const body = await readJsonBody(req);
      const poster = await createPoster(session.user, body);
      sendJson(res, 201, { ok: true, poster });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'PUT' && url.startsWith('/api/admin/posters/')) {
    try {
      assertSameOriginRequest(req);
      const session = await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const posterId = decodeURIComponent(url.slice('/api/admin/posters/'.length));
      const body = await readJsonBody(req);
      const poster = await updatePoster(session.user, posterId, body);
      sendJson(res, 200, { ok: true, poster });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'DELETE' && url.startsWith('/api/admin/posters/')) {
    try {
      assertSameOriginRequest(req);
      const session = await requireRole(req, ['admin', 'super_admin']);
      await assertWorkspaceProductAccess('Job Ready');
      const posterId = decodeURIComponent(url.slice('/api/admin/posters/'.length));
      sendJson(res, 200, await deletePoster(session.user, posterId));
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Super Admin ONLY Routes (Server-side role guard: super_admin)
  // -------------------------------------------------------------------------
  if (req.method === 'GET' && url === '/api/admin/admins') {
    try {
      await requireRole(req, ['super_admin']);
      sendJson(res, 200, { ok: true, admins: await listAdmins() });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'POST' && url === '/api/admin/admins') {
    try {
      const session = await requireRole(req, ['super_admin']);
      const body = await readJsonBody(req);
      const admin = await addAdminByEmail(session.user, body.email);
      sendJson(res, 201, { ok: true, admin });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'DELETE' && url.startsWith('/api/admin/admins/')) {
    try {
      const session = await requireRole(req, ['super_admin']);
      const targetId = decodeURIComponent(url.slice('/api/admin/admins/'.length));
      sendJson(res, 200, await removeAdminById(session.user, targetId));
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  if (req.method === 'GET' && url === '/api/admin/audit-logs') {
    try {
      await requireRole(req, ['super_admin']);
      sendJson(res, 200, { ok: true, logs: await listAuditLogs() });
    } catch (err) {
      handleRouteError(res, err);
    }
    return true;
  }

  sendJson(res, 404, { ok: false, error: `Unknown API route: ${url}` });
  return true;
}
