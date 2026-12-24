import {resolveEffectivePlanId, PLAN_CATALOG} from '../lib/plans.js';
import { newId, query, queryAll, queryOne, recordAuditLog } from '../db.js';
import { ApiError, callLlm } from '../lib/llm.js';
import { revokeAllUserSessions } from '../lib/auth.js';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function asJson(val, fallback = null) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(String(val));
  } catch {
    return fallback;
  }
}

function computeActivityStatus(lastActiveAt) {
  const ts = new Date(lastActiveAt || 0).getTime();
  if (!Number.isFinite(ts) || ts <= 0) return 'inactive';
  return Date.now() - ts <= SEVEN_DAYS_MS ? 'active' : 'inactive';
}

function currentPlan(user) {
  const planId = resolveEffectivePlanId(user);
  return {planId, planName:planId === 'free' ? 'Free' : PLAN_CATALOG[planId].name};
}

async function getAllStudentRows() {
  const users = await queryAll(
    "SELECT * FROM users WHERE role = 'student' AND active ORDER BY created_at DESC"
  );
  const profiles = await queryAll('SELECT * FROM student_profiles');
  const attempts = await queryAll('SELECT * FROM test_attempts ORDER BY created_at DESC');
  const appCounts = await queryAll(
    "SELECT user_id, COUNT(*)::int AS cnt FROM job_applications WHERE status<>'demo' AND source NOT IN ('demo','ai_sample') GROUP BY user_id"
  );
  const aimProfiles = await queryAll('SELECT * FROM aim_profiles');
  const latestGaps = await queryAll(
    'SELECT DISTINCT ON (user_id) user_id, aim_role, readiness_score FROM gap_reports ORDER BY user_id, created_at DESC'
  );
  const goalStats = await queryAll(
    `SELECT user_id,
            COUNT(*)::int AS total_cnt,
            SUM(CASE WHEN completed THEN 1 ELSE 0 END)::int AS done_cnt
     FROM weekly_goals
     GROUP BY user_id`
  );

  const profilesByUser = new Map(profiles.map((p) => [p.user_id, p]));
  const aimsByUser = new Map(aimProfiles.map((a) => [a.user_id, a]));
  const gapsByUser = new Map(latestGaps.map((g) => [g.user_id, g]));
  const goalsByUser = new Map(goalStats.map((g) => [g.user_id, g]));

  const latestTestByUser = new Map();
  for (const attempt of attempts) {
    if (!latestTestByUser.has(attempt.user_id)) {
      latestTestByUser.set(attempt.user_id, attempt);
    }
  }

  const appCountsByUser = new Map(appCounts.map((row) => [row.user_id, row.cnt]));

  return users.map((u) => {
    const profile = profilesByUser.get(u.id);
    const aimProf = aimsByUser.get(u.id);
    const gapRow = gapsByUser.get(u.id);
    const goalStat = goalsByUser.get(u.id);
    const intake = asJson(profile?.intake_json, null);
    const resume = asJson(profile?.resume_json, null);
    const test = latestTestByUser.get(u.id);
    const appsCount = appCountsByUser.get(u.id) || 0;
    const status = computeActivityStatus(u.last_active_at);

    let resumeStatus = 'Not started';
    if (resume?.summary?.trim()) resumeStatus = 'Built';
    else if (intake?.personal?.name?.trim()) resumeStatus = 'Intake filled';

    const weeklyProgressPct =
      goalStat && goalStat.total_cnt > 0
        ? Math.round((Number(goalStat.done_cnt || 0) / Number(goalStat.total_cnt)) * 100)
        : 0;

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      ...currentPlan(u),
      photoUrl: u.photo_url || '',
      batch: u.batch || 'Unassigned',
      resumeStatus,
      atsScore: typeof profile?.ats_score === 'number' ? profile.ats_score : null,
      careerAim: aimProf?.aim_role || profile?.career_aim || intake?.target?.role || '',
      readinessScore: typeof gapRow?.readiness_score === 'number' ? gapRow.readiness_score : null,
      weeklyProgressPct,
      aimConfirmed: profile?.aim_confirmed === true,
      testScore: test ? test.score : null,
      jobsApplied: appsCount,
      lastActiveAt: u.last_active_at,
      createdAt: u.created_at,
      status,
    };
  });
}

export async function getAdminDashboardSummary() {
  const students = await getAllStudentRows();
  const activeStudents = students.filter((s) => s.status === 'active').length;
  const inactiveStudents = students.filter((s) => s.status === 'inactive').length;
  const resumesBuilt = students.filter((s) => s.resumeStatus === 'Built').length;
  const scored = students.filter((s) => typeof s.atsScore === 'number');
  const avgAts =
    scored.length > 0
      ? Math.round(scored.reduce((sum, s) => sum + s.atsScore, 0) / scored.length)
      : 0;
  const testsRow = await queryOne('SELECT COUNT(*)::int AS cnt FROM test_attempts');
  const appsRow = await queryOne("SELECT COUNT(*)::int AS cnt FROM job_applications WHERE status<>'demo' AND source NOT IN ('demo','ai_sample')");
  const testsTaken = testsRow?.cnt || 0;
  const applicationsCount = appsRow?.cnt || 0;

  const trackerRows =
    students.length > 0
      ? students.slice(0, 8).map((s) => ({
          id: s.id,
          name: s.name,
          email: s.email,
          batch: s.batch,
          resumeStatus: s.resumeStatus,
          atsScore: s.atsScore,
          careerAim: s.careerAim || 'Pending',
          testScore: s.testScore,
          jobsApplied: s.jobsApplied,
          status: s.status,
          isSample: false,
        }))
      : [];

  return {
    stats: {
      totalStudents: students.length,
      activeStudents,
      inactiveStudents,
      resumesBuilt,
      avgAts,
      testsTaken,
      applicationsCount,
    },
    trackerRows,
    hasRealStudents: students.length > 0,
  };
}

export async function listStudentsForAdmin({ search = '', batch = 'all', status = 'all' } = {}) {
  let rows = await getAllStudentRows();
  const q = String(search || '').trim().toLowerCase();
  if (q) {
    rows = rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.careerAim.toLowerCase().includes(q)
    );
  }
  if (batch && batch !== 'all') {
    rows = rows.filter((r) => r.batch === batch);
  }
  if (status && status !== 'all') {
    rows = rows.filter((r) => r.status === status);
  }
  return rows;
}

export async function updateStudentBatch(actor, studentId, batch) {
  const cleanInput = String(batch || '').trim();
  const batchRow = await queryOne(
    `SELECT id, name FROM admin_batches
     WHERE workspace_id = 'default' AND (id::text = $1 OR LOWER(name) = LOWER($1))
     LIMIT 1`,
    [cleanInput]
  );
  if (!batchRow) {
    throw new ApiError(400, 'Selected batch does not exist.');
  }
  const cleanBatch = batchRow.name;
  const student = await queryOne("SELECT * FROM users WHERE id = $1 AND role = 'student'", [studentId]);
  if (!student) throw new ApiError(404, 'Student not found.');

  await query(`WITH moved AS (
    UPDATE users SET batch=$1,batch_joined_at=CASE WHEN lower($1)='unassigned' THEN NULL ELSE now() END
    WHERE id=$2 AND role='student' RETURNING email)
    UPDATE batch_invitations SET revoked_at=now() WHERE email IN (SELECT lower(email) FROM moved)
    AND claimed_at IS NULL AND revoked_at IS NULL`, [cleanBatch,studentId]);
  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'STUDENT_BATCH_UPDATED',
    target: student.email,
    details: { previousBatch: student.batch, newBatch: cleanBatch, batchId: batchRow.id },
  });

  return { ok: true, id: studentId, batch: cleanBatch, batchId: batchRow.id };
}

export async function getStudentDetailForAdmin(studentId) {
  const user = await queryOne("SELECT * FROM users WHERE id = $1 AND role = 'student'", [studentId]);
  if (!user) throw new ApiError(404, 'Student not found.');

  const profile = await queryOne('SELECT * FROM student_profiles WHERE user_id = $1', [studentId]);
  const attempts = (
    await queryAll('SELECT * FROM test_attempts WHERE user_id = $1 ORDER BY created_at DESC', [
      studentId,
    ])
  ).map((a) => ({
    id: a.id,
    roleLabel: a.role_label,
    score: a.score,
    total: a.total,
    weakTopics: asJson(a.weak_topics_json, []),
    createdAt: a.created_at,
  }));
  const applications = await queryAll(
    "SELECT * FROM job_applications WHERE user_id = $1 AND status<>'demo' AND source NOT IN ('demo','ai_sample') ORDER BY created_at DESC",
    [studentId]
  );
  const aimProf = await queryOne('SELECT * FROM aim_profiles WHERE user_id = $1', [studentId]);
  const latestGap = await queryOne(
    'SELECT * FROM gap_reports WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
    [studentId]
  );
  const goalRow = await queryOne(
    `SELECT COUNT(*)::int AS total_cnt, SUM(CASE WHEN completed THEN 1 ELSE 0 END)::int AS done_cnt
     FROM weekly_goals WHERE user_id = $1`,
    [studentId]
  );
  const weeklyProgressPct =
    goalRow && goalRow.total_cnt > 0
      ? Math.round((Number(goalRow.done_cnt || 0) / Number(goalRow.total_cnt)) * 100)
      : 0;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    ...currentPlan(user),
    photoUrl: user.photo_url || '',
    batch: user.batch,
    status: computeActivityStatus(user.last_active_at),
    lastActiveAt: user.last_active_at,
    createdAt: user.created_at,
    intake: asJson(profile?.intake_json, null),
    resume: asJson(profile?.resume_json, null),
    atsReport: asJson(profile?.ats_report_json, null),
    atsScore: profile?.ats_score ?? null,
    careerAim: aimProf?.aim_role || profile?.career_aim || '',
    readinessScore: typeof latestGap?.readiness_score === 'number' ? latestGap.readiness_score : null,
    weeklyProgressPct,
    aimConfirmed: profile?.aim_confirmed === true,
    skillRoadmap: asJson(profile?.skill_roadmap_json, null),
    tokenUsage: asJson(profile?.token_usage_json, {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    }),
    testAttempts: attempts,
    applications,
  };
}

function escapeCsv(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportStudentsCsv() {
  const rows = await getAllStudentRows();
  const header = [
    'Name',
    'Email',
    'Batch',
    'Current plan',
    'Resume Status',
    'ATS Score',
    'Career Aim',
    'Test Score',
    'Jobs Applied',
    'Last Active',
    'Status',
  ];
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.name,
        r.email,
        r.batch,
        r.planName,
        r.resumeStatus,
        r.atsScore ?? '',
        r.careerAim,
        r.testScore !== null ? `${r.testScore}%` : '',
        r.jobsApplied,
        r.lastActiveAt,
        r.status,
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
import { getAudience } from './placementService.js';

function checkApplicationUrl(raw) {
  if (!raw) return;
  try {
    const url = new URL(raw);
    if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password) throw new Error();
  } catch { throw new ApiError(400, 'Enter a valid application link starting with https://.'); }
}
// ---------------------------------------------------------------------------

function mapAdminJob(r) {
  return {
    id: r.id,
    batch: r.batch,
    title: r.title,
    company: r.company,
    location: r.location,
    salary: r.salary || '',
    jobType: r.job_type,
    experienceLevel: r.experience_level,
    description: r.description,
    requiredSkills: asJson(r.required_skills_json, []),
    applyUrl: r.apply_url || '',
    source: r.source,
    createdBy: r.created_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function listAdminJobs() {
  const rows = await queryAll("SELECT * FROM job_posts WHERE source='admin' ORDER BY created_at DESC");
  return rows.map(mapAdminJob);
}

async function notifyJobAudience(id,batchName,title,company,location) {
  await query(`INSERT INTO notifications (id,user_id,kind,title,body,route,dedupe_key,created_at)
    SELECT gen_random_uuid(),id,'new_job',$1,$2,'/jobs',$3,now() FROM users
    WHERE role='student' AND active AND lower(trim(batch))=lower($4)`,
    ['New job posted · '+title,company+' · '+location,'job:'+id,batchName]);
}

export async function createAdminJob(actor, payload) {
  const audience = await getAudience(payload.batch);
  const batch = audience.id;
  checkApplicationUrl(payload.applyUrl);
  const title = String(payload?.title || '').trim();
  const company = String(payload?.company || '').trim();
  const location = String(payload?.location || '').trim() || 'India';
  const description = String(payload?.description || '').trim();

  if (!title || !company || !description) {
    throw new ApiError(400, 'Title, company, and description are required.');
  }

  const requiredSkills = Array.isArray(payload?.requiredSkills)
    ? payload.requiredSkills.map((s) => String(s).trim()).filter(Boolean)
    : String(payload?.requiredSkills || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  const id = newId();
  const now = new Date().toISOString();

  await query(
    `INSERT INTO job_posts (
      id, batch, title, company, location, salary, job_type, experience_level,
      description, required_skills_json, apply_url, source, created_by, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, 'admin', $12, $13, $14)`,
    [
      id,
      batch,
      title,
      company,
      location,
      String(payload?.salary || '').trim(),
      String(payload?.jobType || 'Full-time').trim(),
      String(payload?.experienceLevel || 'Entry level').trim(),
      description,
      JSON.stringify(requiredSkills),
      String(payload?.applyUrl || '').trim(),
      actor.email,
      now,
      now,
    ]
  );

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'JOB_POST_CREATED',
    target: `${title} (${company})`,
    details: { jobId: id, batch },
  });

  await notifyJobAudience(id,audience.name,title,company,location);
  const row = await queryOne('SELECT * FROM job_posts WHERE id = $1', [id]);
  return mapAdminJob(row);
}

export async function updateAdminJob(actor, jobId, payload) {
  const existing = await queryOne('SELECT * FROM job_posts WHERE id = $1', [jobId]);
  if (!existing) throw new ApiError(404, 'Job post not found.');

  const audience = await getAudience(payload.batch ?? existing.batch);
  const batch = audience.id;
  const title = String(payload?.title ?? existing.title).trim();
  const company = String(payload?.company ?? existing.company).trim();
  const location = String(payload?.location ?? existing.location).trim();
  const description = String(payload?.description ?? existing.description).trim();
  const salary = String(payload?.salary ?? existing.salary ?? '').trim();
  const jobType = String(payload?.jobType ?? existing.job_type).trim();
  const applyUrl = String(payload?.applyUrl ?? existing.apply_url ?? '').trim();
  if (!title || !description || !company) throw new ApiError(400,'Title, company and description are required.');
  checkApplicationUrl(applyUrl);

  const requiredSkills =
    payload?.requiredSkills !== undefined
      ? Array.isArray(payload.requiredSkills)
        ? payload.requiredSkills.map((s) => String(s).trim()).filter(Boolean)
        : String(payload.requiredSkills)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
      : asJson(existing.required_skills_json, []);

  const now = new Date().toISOString();
  await query(
    `UPDATE job_posts
     SET batch = $1, title = $2, company = $3, location = $4, salary = $5, job_type = $6,
         description = $7, required_skills_json = $8::jsonb, apply_url = $9, updated_at = $10
     WHERE id = $11`,
    [
      batch,
      title,
      company,
      location,
      salary,
      jobType,
      description,
      JSON.stringify(requiredSkills),
      applyUrl,
      now,
      jobId,
    ]
  );

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'JOB_POST_UPDATED',
    target: `${title} (${company})`,
    details: { jobId, batch },
  });

  if (batch!==existing.batch) {
    await query("DELETE FROM notifications WHERE kind='new_job' AND dedupe_key=$1",['job:'+jobId]);
    await notifyJobAudience(jobId,audience.name,title,company,location);
  }
  const updated = await queryOne('SELECT * FROM job_posts WHERE id = $1', [jobId]);
  return mapAdminJob(updated);
}

export async function deleteAdminJob(actor, jobId) {
  const existing = await queryOne('SELECT * FROM job_posts WHERE id = $1', [jobId]);
  if (!existing) throw new ApiError(404, 'Job post not found.');

  await query('DELETE FROM job_posts WHERE id = $1', [jobId]);
  await query("DELETE FROM notifications WHERE kind='new_job' AND dedupe_key=$1",['job:'+jobId]);

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'JOB_POST_DELETED',
    target: `${existing.title} (${existing.company})`,
    details: { jobId, batch: existing.batch },
  });

  return { ok: true, deletedId: jobId };
}

// ---------------------------------------------------------------------------
// Super Admin Management & Audit Logs
// ---------------------------------------------------------------------------

export async function listAdmins() {
  const rows = await queryAll(
    `SELECT id, name, email, role, photo_url, added_by, active, last_active_at, created_at
     FROM users
     WHERE role IN ('admin', 'super_admin')
     ORDER BY CASE WHEN role = 'super_admin' THEN 0 ELSE 1 END, created_at DESC`
  );
  return rows.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    photoUrl: u.photo_url || '',
    addedBy: u.added_by || 'system',
    active: u.active === true,
    lastActiveAt: u.last_active_at,
    createdAt: u.created_at,
  }));
}

export async function addAdminByEmail(actor, email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new ApiError(400, 'Please enter a valid Google email address.');
  }

  const existing = await queryOne('SELECT * FROM users WHERE email = $1', [cleanEmail]);
  const now = new Date().toISOString();

  if (existing) {
    if (existing.role === 'super_admin') {
      throw new ApiError(400, 'This account is already the super admin.');
    }
    if (existing.role === 'admin' && existing.active === true) {
      throw new ApiError(409, 'This email is already an admin.');
    }

    const prevRole = existing.role;
    await query(
      `UPDATE users
       SET role = 'admin', password_hash = NULL, active = true, added_by = $1, last_active_at = $2
       WHERE id = $3`,
      [actor.email, now, existing.id]
    );

    await revokeAllUserSessions(existing.id);
    await recordAuditLog({
      actorUserId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: prevRole === 'student' ? 'ADMIN_PROMOTED' : 'ADMIN_ADDED',
      target: cleanEmail,
      details: { previousRole: prevRole, newRole: 'admin' },
    });

    const admins = await listAdmins();
    return admins.find((a) => a.email === cleanEmail);
  }

  const id = newId();
  const displayName = cleanEmail.split('@')[0] || 'Admin';
  await query(
    `INSERT INTO users (id, email, name, role, batch, added_by, active, last_active_at, created_at)
     VALUES ($1, $2, $3, 'admin', 'Admin', $4, true, $5, $6)`,
    [id, cleanEmail, displayName, actor.email, now, now]
  );

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'ADMIN_ADDED',
    target: cleanEmail,
    details: { newRole: 'admin', signInMethod: 'google' },
  });

  const admins = await listAdmins();
  return admins.find((a) => a.id === id);
}

export async function removeAdminById(actor, targetUserId) {
  const target = await queryOne('SELECT * FROM users WHERE id = $1', [targetUserId]);
  if (!target) throw new ApiError(404, 'Admin user not found.');

  if (target.role === 'super_admin') {
    throw new ApiError(403, 'Super admin cannot be removed or demoted.');
  }
  if (target.role !== 'admin') {
    throw new ApiError(400, 'User is not an admin.');
  }

  await query("UPDATE users SET role = 'student',active=false WHERE id = $1", [targetUserId]);
  await revokeAllUserSessions(targetUserId);

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'ADMIN_REMOVED',
    target: target.email,
    details: { previousRole: 'admin', newRole: 'student', sessionsRevoked: true },
  });

  return { ok: true, removedEmail: target.email };
}

export async function listAuditLogs(limit = 100) {
  const rows = await queryAll(
    'SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1',
    [limit]
  );
  return rows.map((row) => ({
    id: row.id,
    actorEmail: row.actor_email,
    actorRole: row.actor_role,
    action: row.action,
    target: row.target,
    details: asJson(row.details_json, {}),
    createdAt: row.created_at,
  }));
}

// ---------------------------------------------------------------------------
// Posters / Feed Announcements CRUD (Admin & Super Admin)
// ---------------------------------------------------------------------------

function mapPoster(r) {
  return {
    id: r.id,
    batch: r.batch || 'all',
    category: r.category || 'Hiring',
    tag: r.tag || 'UPDATE',
    headline: r.headline,
    subhead: r.subhead,
    caption: r.caption,
    likes: Number(r.like_count||0),
    liked: !!r.liked,
    ctaLabel: r.cta_label || '',
    ctaRoute: r.cta_route || '/jobs',
    imageUrl: r.image_url || '',
    bgFrom: r.bg_from || '#0A66C2',
    bgTo: r.bg_to || '#064584',
    createdBy: r.created_by || 'Admin',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

const posterAudience=`(p.batch='all' OR (p.batch='batch1' AND lower(u.batch)='batch 1 - nov')
    OR (p.batch='batch2' AND lower(u.batch)='batch 2 - dec'))`;
export async function listPosters(studentId = null) {
  const rows=await queryAll(`SELECT p.*,
    (SELECT COUNT(*)::int FROM poster_likes l WHERE l.poster_id=p.id) AS like_count,
    EXISTS(SELECT 1 FROM poster_likes l WHERE l.poster_id=p.id AND l.user_id=$1::uuid) AS liked
    FROM posters p LEFT JOIN users u ON u.id=$1::uuid
    WHERE $1::uuid IS NULL OR (u.active AND ${posterAudience}) ORDER BY p.created_at DESC`,[studentId]);
  return rows.map(mapPoster);
}

export async function setPosterLike(userId,{id,liked}){
  if(typeof liked!=='boolean')throw new ApiError(400,'Choose Like or Unlike.');
  const post=await queryOne(`SELECT p.id FROM posters p JOIN users u ON u.id=$1
    WHERE p.id::text=$2 AND u.role='student' AND u.active AND ${posterAudience}`,[userId,String(id)]);
  if(!post)throw new ApiError(404,'This update is no longer available.');
  await query(liked?'INSERT INTO poster_likes(poster_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING':
    'DELETE FROM poster_likes WHERE poster_id=$1 AND user_id=$2',[post.id,userId]);
  return queryOne('SELECT COUNT(*)::int AS likes,COALESCE(bool_or(user_id=$2),false) AS liked FROM poster_likes WHERE poster_id=$1',[post.id,userId]);
}

export async function createPoster(actor, payload) {
  const headline = String(payload?.headline || '').trim();
  const subhead = String(payload?.subhead || '').trim() || headline;
  const caption = String(payload?.caption || '').trim() || subhead;
  if (!headline) {
    throw new ApiError(400, 'Poster headline is required.');
  }

  const batch = ['all', 'batch1', 'batch2'].includes(payload?.batch) ? payload.batch : 'all';
  const category = ['Hiring', 'Resume', 'Interview', 'Skills'].includes(payload?.category)
    ? payload.category
    : 'Hiring';
  const tag = String(payload?.tag || category.toUpperCase()).trim().slice(0, 24);
  const id = newId();
  const now = new Date().toISOString();

  await query(
    `INSERT INTO posters (
      id, batch, category, tag, headline, subhead, caption,
      cta_label, cta_route, image_url, bg_from, bg_to, created_by, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
    [
      id,
      batch,
      category,
      tag,
      headline,
      subhead,
      caption,
      String(payload?.ctaLabel || '').trim(),
      String(payload?.ctaRoute || '/jobs').trim(),
      String(payload?.imageUrl || '').trim(),
      String(payload?.bgFrom || '#0A66C2').trim(),
      String(payload?.bgTo || '#064584').trim(),
      actor.email,
      now,
      now,
    ]
  );

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'POSTER_CREATED',
    target: headline,
    details: { posterId: id, batch, category },
  });

  const created = await queryOne('SELECT * FROM posters WHERE id = $1', [id]);
  return mapPoster(created);
}

export async function updatePoster(actor, posterId, payload) {
  const existing = await queryOne('SELECT * FROM posters WHERE id = $1', [posterId]);
  if (!existing) throw new ApiError(404, 'Poster not found.');

  const headline = String(payload?.headline ?? existing.headline).trim();
  const subhead = String(payload?.subhead ?? existing.subhead).trim();
  const caption = String(payload?.caption ?? existing.caption).trim();
  const batch = ['all', 'batch1', 'batch2'].includes(payload?.batch)
    ? payload.batch
    : existing.batch;
  const category = ['Hiring', 'Resume', 'Interview', 'Skills'].includes(payload?.category)
    ? payload.category
    : existing.category;
  const now = new Date().toISOString();

  await query(
    `UPDATE posters
     SET batch = $1, category = $2, tag = $3, headline = $4, subhead = $5, caption = $6,
         cta_label = $7, cta_route = $8, image_url = $9, bg_from = $10, bg_to = $11, updated_at = $12
     WHERE id = $13`,
    [
      batch,
      category,
      String(payload?.tag ?? existing.tag).trim(),
      headline,
      subhead,
      caption,
      String(payload?.ctaLabel ?? existing.cta_label ?? '').trim(),
      String(payload?.ctaRoute ?? existing.cta_route ?? '/jobs').trim(),
      String(payload?.imageUrl ?? existing.image_url ?? '').trim(),
      String(payload?.bgFrom ?? existing.bg_from).trim(),
      String(payload?.bgTo ?? existing.bg_to).trim(),
      now,
      posterId,
    ]
  );

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'POSTER_UPDATED',
    target: headline,
    details: { posterId, batch, category },
  });

  const updated = await queryOne('SELECT * FROM posters WHERE id = $1', [posterId]);
  return mapPoster(updated);
}

export async function deletePoster(actor, posterId) {
  const existing = await queryOne('SELECT * FROM posters WHERE id = $1', [posterId]);
  if (!existing) throw new ApiError(404, 'Poster not found.');

  await query('DELETE FROM posters WHERE id = $1', [posterId]);
  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'POSTER_DELETED',
    target: existing.headline,
    details: { posterId },
  });

  return { ok: true, deletedId: posterId };
}

/**
 * Admin / super_admin sends an announcement notification to all students or a selected batch.
 */
export async function sendAdminAnnouncement(actor, { batch = 'all', title = '', body = '', route = '/' } = {}) {
  const cleanTitle = String(title || '').trim();
  const cleanBody = String(body || '').trim();
  if (!cleanTitle) {
    throw new ApiError(400, 'Announcement title is required.');
  }

  let targets;
  if (batch && batch !== 'all') {
    targets = await queryAll(
      "SELECT id FROM users WHERE role = 'student' AND active = true AND batch = $1",
      [batch]
    );
  } else {
    targets = await queryAll("SELECT id FROM users WHERE role = 'student' AND active = true");
  }

  const nowIso = new Date().toISOString();
  for (const st of targets) {
    await query(
      `INSERT INTO notifications (id, user_id, kind, title, body, route, created_at)
       VALUES ($1, $2, 'announcement', $3, $4, $5, $6)`,
      [newId(), st.id, cleanTitle, cleanBody, route || '/', nowIso]
    );
  }

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'ANNOUNCEMENT_SENT',
    target: cleanTitle,
    details: { batch, recipientCount: targets.length },
  });

  return { ok: true, recipientCount: targets.length, title: cleanTitle, batch };
}

/**
 * More Services ("AI LMS Portal", "CRM", "AI Email Blast", "AI Chatbot") & Membership Enquiries:
 * Logs admin interest cleanly in Postgres without pretending the add-on is live.
 */
export async function createServiceInterestRequest(actor, serviceName, message = '') {
  const cleanName = String(serviceName || '').trim();
  const allowed = new Set([
    'LMS',
    'Job Ready',
    'CRM',
    'CMS',
    'Custom software',
    'Custom Software',
    'AI LMS Portal',
    'AI Email Blast',
    'AI Chatbot',
  ]);
  if (!allowed.has(cleanName)) {
    throw new ApiError(400, 'Unsupported service name.');
  }
  const normalizedName = cleanName === 'Custom Software' ? 'Custom software' : cleanName;
  const cleanMsg = String(message || '').trim().slice(0, 2000);

  const id = newId();
  const nowIso = new Date().toISOString();
  await query(
    `INSERT INTO service_interest_requests (id, admin_user_id, admin_email, service_name, message, created_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, actor.id, actor.email, normalizedName, cleanMsg, nowIso]
  );

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'SERVICE_INTEREST_REQUESTED',
    target: normalizedName,
    details: { requestId: id, hasMessage: Boolean(cleanMsg) },
  });

  return {
    ok: true,
    id,
    serviceName: normalizedName,
    adminEmail: actor.email,
    message: cleanMsg,
    createdAt: nowIso,
  };
}

export async function listServiceInterestRequests() {
  const rows = await queryAll(
    'SELECT * FROM service_interest_requests ORDER BY created_at DESC LIMIT 50'
  );
  return rows.map((r) => ({
    id: r.id,
    adminEmail: r.admin_email,
    serviceName: r.service_name,
    message: r.message || '',
    createdAt: r.created_at,
  }));
}

/**
 * Super-admin AI Usage telemetry summary: calls today, tokens, INR cost today & this month, last 20 calls.
 */
export async function getAiUsageSummary() {
  const todayStats = await queryOne(
    `SELECT
       COUNT(*)::int AS calls_today,
       COALESCE(SUM(total_tokens), 0)::int AS tokens_today,
       COALESCE(SUM(estimated_cost_inr), 0)::float AS cost_today_inr,
       COALESCE(SUM(CASE WHEN cached THEN 1 ELSE 0 END), 0)::int AS cached_today
     FROM llm_usage_logs
     WHERE created_at >= date_trunc('day', NOW())`
  );

  const monthStats = await queryOne(
    `SELECT
       COUNT(*)::int AS calls_month,
       COALESCE(SUM(total_tokens), 0)::int AS tokens_month,
       COALESCE(SUM(estimated_cost_inr), 0)::float AS cost_month_inr
     FROM llm_usage_logs
     WHERE created_at >= date_trunc('month', NOW())`
  );

  const recentRows = await queryAll(
    'SELECT * FROM llm_usage_logs ORDER BY created_at DESC LIMIT 20'
  );

  return {
    callsToday: Number(todayStats?.calls_today || 0),
    tokensToday: Number(todayStats?.tokens_today || 0),
    costTodayInr: Number((todayStats?.cost_today_inr || 0).toFixed(2)),
    cachedTodayCount: Number(todayStats?.cached_today || 0),
    callsMonth: Number(monthStats?.calls_month || 0),
    tokensMonth: Number(monthStats?.tokens_month || 0),
    costMonthInr: Number((monthStats?.cost_month_inr || 0).toFixed(2)),
    recentCalls: recentRows.map((r) => ({
      id: r.id,
      route: r.route,
      model: r.model,
      tier: r.tier,
      inputTokens: Number(r.input_tokens || 0),
      outputTokens: Number(r.output_tokens || 0),
      totalTokens: Number(r.total_tokens || 0),
      cached: r.cached === true,
      estimatedCostInr: Number(Number(r.estimated_cost_inr || 0).toFixed(4)),
      success: r.success !== false,
      errorMessage: r.error_message || '',
      createdAt: r.created_at,
    })),
  };
}

// ---------------------------------------------------------------------------
// Job Ready Admin Dashboard Workspace (Batches, Membership Billing, 730d History)
// ---------------------------------------------------------------------------

export const WORKSPACE_PRODUCTS = ['LMS', 'Job Ready', 'CRM', 'CMS', 'Custom software'];
const DEFAULT_WORKSPACE_ID = 'default';

function toIstDate(ts) {
  if (!ts) return null;
  const d = ts instanceof Date ? ts : new Date(ts);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(d);
}

function shiftIstDate(todayIst, deltaDays) {
  const d = new Date(`${todayIst}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function isSafeProductUrl(url) {
  return typeof url === 'string' && (/^\/(?![/\\])/.test(url) || /^https:\/\//.test(url));
}

export async function getAdminBillingState(workspaceId = DEFAULT_WORKSPACE_ID) {
  const billingRow = await queryOne(
    'SELECT credit_paise FROM workspace_billing WHERE workspace_id = $1',
    [workspaceId]
  );

  const productRows = await queryAll(
    `SELECT product_name, product_url
     FROM workspace_products
     WHERE workspace_id = $1
       AND status = 'active'
       AND (expires_at IS NULL OR expires_at > NOW())`,
    [workspaceId]
  );

  const activeSet = new Set();
  const productLinks = {};
  for (const row of productRows) {
    if (WORKSPACE_PRODUCTS.includes(row.product_name)) {
      activeSet.add(row.product_name);
      if (row.product_name !== 'Job Ready' && isSafeProductUrl(row.product_url)) {
        productLinks[row.product_name] = row.product_url;
      }
    }
  }

  return {
    creditPaise: Number(billingRow?.credit_paise || 0),
    activeProducts: WORKSPACE_PRODUCTS.filter((p) => activeSet.has(p)),
    productLinks,
  };
}

export async function assertWorkspaceProductAccess(
  productName,
  workspaceId = DEFAULT_WORKSPACE_ID
) {
  const billing = await getAdminBillingState(workspaceId);
  if (!billing.activeProducts.includes(productName)) {
    throw new ApiError(
      403,
      `${productName} is locked. An active ${productName} membership is required.`
    );
  }
  return billing;
}

export async function syncAndListBatches(workspaceId = DEFAULT_WORKSPACE_ID) {
  const studentBatchRows = await queryAll(
    `SELECT DISTINCT TRIM(batch) AS batch_name
     FROM users
     WHERE role = 'student' AND active AND TRIM(COALESCE(batch, '')) <> ''`
  );

  for (const row of studentBatchRows) {
    const name = String(row.batch_name || '').trim();
    if (!name) continue;
    await query(
      `INSERT INTO admin_batches (id, workspace_id, name, created_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (workspace_id, LOWER(name)) DO NOTHING`,
      [newId(), workspaceId, name]
    );
  }

  const rows = await queryAll(
    `SELECT id, name, created_at
     FROM admin_batches
     WHERE workspace_id = $1
     ORDER BY created_at ASC, name ASC`,
    [workspaceId]
  );

  return rows.map((r) => ({ id: r.id, name: r.name }));
}

export async function createAdminBatch(actor, rawName, workspaceId = DEFAULT_WORKSPACE_ID) {
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  if (!name || name.toLowerCase() === 'unassigned' || name.length > 60 || /[\x00-\x1f]/.test(name)) {
    throw new ApiError(400, 'Please enter a valid batch name (max 60 characters).');
  }

  const existing = await queryOne(
    `SELECT id FROM admin_batches
     WHERE workspace_id = $1 AND LOWER(name) = LOWER($2)
     LIMIT 1`,
    [workspaceId, name]
  );
  if (existing) {
    throw new ApiError(409, 'This batch already exists.');
  }

  const id = newId();
  const nowIso = new Date().toISOString();
  await query(
    `INSERT INTO admin_batches (id, workspace_id, name, created_by, created_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, workspaceId, name, actor.id, nowIso]
  );

  await recordAuditLog({
    actorUserId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: 'BATCH_CREATED',
    target: name,
    details: { batchId: id, workspaceId },
  });

  return { id, name };
}

export async function submitAdminContactEnquiry(actor, { product, message }) {
  const cleanProduct = String(product || '').trim();
  const cleanMessage = typeof message === 'string' ? message.trim() : '';
  if (!WORKSPACE_PRODUCTS.includes(cleanProduct) || !cleanMessage || cleanMessage.length > 2000) {
    throw new ApiError(400, 'Please select a valid product and enter a message.');
  }
  return createServiceInterestRequest(actor, cleanProduct, cleanMessage);
}

function formatInrAmount(amountInr = 0) {
  return Number(amountInr || 0).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  });
}

function formatMetricCount(n = 0) {
  return Number(n || 0).toLocaleString('en-IN');
}

export function isAdminAssistantEnabled() {
  return Boolean(
    (process.env.LLM_API_KEY || '').trim() &&
      (process.env.LLM_BASE_URL || '').trim() &&
      (process.env.LLM_MODEL || '').trim()
  );
}

function buildAuthorizedReports({
  userRows = [],
  billing,
  onboardingOrderStats = [],
  subscriptionOrderStats = [],
  testAggregate = null,
  leadStats = [],
}) {
  const reports = {};

  // 1. Payments (onboarding_payments + subscription_orders)
  let totalPaymentRows = 0;
  let paidInr = 0;
  let pendingInr = 0;
  let onboardingPaid = 0;
  let onboardingPending = 0;
  let subPaid = 0;
  let subPending = 0;

  for (const r of onboardingOrderStats) {
    const cnt = Number(r.cnt || 0);
    const amt = Number(r.total_inr || 0);
    totalPaymentRows += cnt;
    if (r.status === 'paid') {
      paidInr += amt;
      onboardingPaid += cnt;
    } else if (r.status === 'pending') {
      pendingInr += amt;
      onboardingPending += cnt;
    }
  }
  for (const r of subscriptionOrderStats) {
    const cnt = Number(r.cnt || 0);
    const amt = Number(r.total_inr || 0);
    totalPaymentRows += cnt;
    if (r.status === 'paid') {
      paidInr += amt;
      subPaid += cnt;
    } else if (r.status === 'pending') {
      pendingInr += amt;
      subPending += cnt;
    }
  }

  reports.payments = totalPaymentRows
    ? [
        ['Payment records', formatMetricCount(totalPaymentRows)],
        ['Paid collections', formatInrAmount(paidInr)],
        ['Pending amount', formatInrAmount(pendingInr)],
        ['Onboarding paid / pending', `${formatMetricCount(onboardingPaid)} / ${formatMetricCount(onboardingPending)}`],
        ['Subscription paid / pending', `${formatMetricCount(subPaid)} / ${formatMetricCount(subPending)}`],
      ]
    : [];

  // 2. Sales (strictly from paid onboarding + subscription orders, never workspace credits)
  const paidOrdersCount = onboardingPaid + subPaid;
  let onboardingPaidInr = 0;
  let subPaidInr = 0;
  for (const r of onboardingOrderStats) {
    if (r.status === 'paid') onboardingPaidInr += Number(r.total_inr || 0);
  }
  for (const r of subscriptionOrderStats) {
    if (r.status === 'paid') subPaidInr += Number(r.total_inr || 0);
  }

  reports.sales = paidOrdersCount
    ? [
        ['Paid orders', formatMetricCount(paidOrdersCount)],
        ['Total sales', formatInrAmount(onboardingPaidInr + subPaidInr)],
        ['Onboarding sales', formatInrAmount(onboardingPaidInr)],
        ['Subscription sales', formatInrAmount(subPaidInr)],
      ]
    : [];

  // 3. Memberships (student subscription status + onboarding slots + workspace active products)
  const activeSubs = userRows.filter((u) => u.subscription_status === 'active').length;
  const onboardedSlots = userRows.filter((u) => String(u.paid_onboarding_slot || '').trim()).length;
  reports.memberships =
    userRows.length || billing.activeProducts.length
      ? [
          ['Active workspace products', formatMetricCount(billing.activeProducts.length)],
          ['Active student subscriptions', formatMetricCount(activeSubs)],
          ['Paid onboarding slots', formatMetricCount(onboardedSlots)],
          ['Total active learners', formatMetricCount(userRows.length)],
        ]
      : [];

  // 4. Tests (test_attempts)
  const testCnt = Number(testAggregate?.cnt || 0);
  reports.tests = testCnt
    ? [
        ['Total attempts', formatMetricCount(testCnt)],
        ['Students tested', formatMetricCount(testAggregate?.users_cnt || 0)],
        ['Average score', `${Math.round(Number(testAggregate?.avg_pct || 0))}%`],
      ]
    : [];

  // 5. Leads / Enquiries (service_interest_requests)
  const totalLeads = leadStats.reduce((sum, r) => sum + Number(r.cnt || 0), 0);
  reports.leads = totalLeads
    ? [
        ['Total enquiries', formatMetricCount(totalLeads)],
        ...leadStats
          .slice(0, 6)
          .map((r) => [String(r.service_name || 'Service'), formatMetricCount(r.cnt)]),
      ]
    : [];

  return reports;
}

const ASSISTANT_RATE_WINDOW_MS = 5 * 60 * 1000;
const ASSISTANT_RATE_LIMIT = 20;
const assistantRateBuckets = new Map();

function checkAssistantRateLimit(actorKey) {
  const now = Date.now();
  const prev = assistantRateBuckets.get(actorKey) || [];
  const recent = prev.filter((ts) => now - ts < ASSISTANT_RATE_WINDOW_MS);
  if (recent.length >= ASSISTANT_RATE_LIMIT) {
    throw new ApiError(429, 'Too many AI requests. Please wait a few minutes.');
  }
  recent.push(now);
  assistantRateBuckets.set(actorKey, recent);
}

export async function askAdminAssistant(actor, question, { callLlmFn = callLlm } = {}) {
  await assertWorkspaceProductAccess('Job Ready');
  if (!isAdminAssistantEnabled()) {
    throw new ApiError(503, 'Live AI is not configured on this server.');
  }

  const cleanQuestion = String(question || '').trim();
  if (!cleanQuestion || cleanQuestion.length > 400) {
    throw new ApiError(400, 'Please enter a shorter question.');
  }

  const actorKey = String(actor?.id || actor?.email || 'admin');
  checkAssistantRateLimit(actorKey);

  const snapshot = await getJobReadyAdminSnapshot(actor);
  const cutoff15 = shiftIstDate(snapshot.today, -14);
  let activeToday = 0;
  let signups15d = 0;
  let enrolments15d = 0;
  let views15d = 0;

  for (const b of snapshot.batches) {
    for (const day of snapshot.history[b.id] || []) {
      if (day.date === snapshot.today) {
        activeToday += Number(day.active || 0);
      }
      if (day.date >= cutoff15 && day.date <= snapshot.today) {
        signups15d += Number(day.signups || 0);
        enrolments15d += Number(day.enrolments || 0);
        views15d += Number(day.views || 0);
      }
    }
  }

  // Strictly aggregate totals and batch counts — never send student PII/emails/names to external LLM
  const totals = {
    today: snapshot.today,
    students: snapshot.students.length,
    enrolledStudents: snapshot.students.filter((s) => Boolean(s.enrolled)).length,
    activeToday,
    signups15d,
    enrolments15d,
    views15d,
    batchSizes: snapshot.batches.map((b) => ({
      name: b.name,
      students: snapshot.students.filter((s) => s.batchId === b.id).length,
    })),
  };

  const result = await callLlmFn({
    systemPrompt:
      'You are an analytics assistant for the Job Ready admin workspace. Answer concisely using ONLY the aggregate metrics provided. Never invent figures or request student PII.',
    userPrompt: JSON.stringify({ question: cleanQuestion, totals }),
    maxTokens: 350,
    temperature: 0.2,
    jsonMode: false,
    tier: 'cheap',
    route: '/api/admin/assistant',
    userId: actor?.id || null,
  });

  const answer = String(result?.text || '').trim();
  if (!answer) {
    throw new ApiError(502, 'AI assistant returned an empty response. Please try again.');
  }
  return { answer };
}

export async function getJobReadyAdminSnapshot(adminUser) {
  const today = toIstDate(new Date());
  const billing = await getAdminBillingState(DEFAULT_WORKSPACE_ID);

  const user = {
    name: adminUser?.name || null,
    email: adminUser?.email || '',
    picture: adminUser?.photoUrl || null,
    role: adminUser?.role || 'admin',
  };

  if (!billing.activeProducts.includes('Job Ready')) {
    return {
      user,
      creditPaise: billing.creditPaise,
      purchases: billing.activeProducts,
      productLinks: billing.productLinks,
      today,
      batches: [],
      students: [],
      history: {},
      stats: null,
      trackerRows: [],
      hasRealStudents: false,
    };
  }

  const batches = await syncAndListBatches(DEFAULT_WORKSPACE_ID);
  const fallbackBatchId = batches[0]?.id || 'default';
  const batchIdByLowerName = new Map(batches.map((b) => [b.name.toLowerCase(), b.id]));

  const [
    userRows,
    profileRows,
    aimRows,
    firstGapRows,
    paidOnboardingRows,
    paidSubRows,
    activityRows,
    testAttemptRows,
    jobAppRows,
    llmUsageRows,
    onboardingOrderStats,
    subscriptionOrderStats,
    testAggregate,
    leadStats,
  ] = await Promise.all([
    queryAll(
      `SELECT id, name, email, batch, batch_joined_at, active, linked_onboarding_id, enrolment,
              paid_onboarding_slot, subscription_plan, subscription_status,
              subscription_started_at, subscription_expires_at, last_active_at, created_at,
              (SELECT json_build_object('phone',i.phone,'college',i.college,'stream',i.stream)
               FROM batch_invitations i WHERE i.email=lower(users.email) AND i.claimed_at IS NOT NULL
               ORDER BY i.claimed_at DESC LIMIT 1) AS onboarding
       FROM users
       WHERE role = 'student' AND active = true
       ORDER BY created_at DESC`
    ),
    queryAll('SELECT user_id, ats_score, career_aim, intake_json, resume_json FROM student_profiles'),
    queryAll('SELECT user_id, aim_role, created_at FROM aim_profiles'),
    queryAll(
      `SELECT user_id, MIN(created_at) AS first_gap_at, MAX(readiness_score) AS readiness_score
       FROM gap_reports
       GROUP BY user_id`
    ),
    queryAll(
      `SELECT linked_user_id, LOWER(student_email) AS student_email, paid_at
       FROM onboarding_payments
       WHERE status = 'paid' AND paid_at IS NOT NULL`
    ),
    queryAll(
      `SELECT DISTINCT ON (user_id) user_id, id, plan_id, provider, amount_inr, paid_at,
              MIN(paid_at) OVER (PARTITION BY user_id) AS first_sub_at
       FROM subscription_orders
       WHERE provider IS DISTINCT FROM 'instant_checkout' AND status = 'paid' AND paid_at IS NOT NULL
       ORDER BY user_id, paid_at DESC, created_at DESC, id DESC`
    ),
    queryAll(
      `SELECT activity_date::text AS activity_date, user_id, page_views
       FROM student_daily_activity
       WHERE activity_date >= $1::date`,
      [shiftIstDate(today, -730)]
    ),
    queryAll(
      `SELECT user_id, created_at
       FROM test_attempts
       WHERE created_at >= (NOW() - INTERVAL '731 days')`
    ),
    queryAll(
      `SELECT user_id, created_at
       FROM job_applications
       WHERE status<>'demo' AND source NOT IN ('demo','ai_sample') AND created_at >= (NOW() - INTERVAL '731 days')`
    ),
    queryAll(
      `SELECT user_id, created_at
       FROM llm_usage_logs
       WHERE user_id IS NOT NULL AND created_at >= (NOW() - INTERVAL '731 days')`
    ),
    queryAll(
      `SELECT status, COUNT(*)::int AS cnt, COALESCE(SUM(amount_inr), 0)::bigint AS total_inr
       FROM onboarding_payments
       GROUP BY status`
    ),
    queryAll(
      `SELECT status, COUNT(*)::int AS cnt, COALESCE(SUM(amount_inr), 0)::bigint AS total_inr
       FROM subscription_orders
       WHERE provider IS DISTINCT FROM 'instant_checkout'
       GROUP BY status`
    ),
    queryOne(
      `SELECT COUNT(*)::int AS cnt,
              COUNT(DISTINCT user_id)::int AS users_cnt,
              COALESCE(AVG(CASE WHEN total > 0 THEN (score::float * 100.0) / total END), 0) AS avg_pct
       FROM test_attempts`
    ),
    queryAll(
      `SELECT service_name, COUNT(*)::int AS cnt
       FROM service_interest_requests
       GROUP BY service_name
       ORDER BY cnt DESC`
    ),
  ]);

  const profileByUser = new Map(profileRows.map((p) => [p.user_id, p]));
  const aimByUser = new Map(aimRows.map((a) => [a.user_id, a]));
  const gapByUser = new Map(firstGapRows.map((g) => [g.user_id, g]));
  const subByUser = new Map(paidSubRows.map((s) => [s.user_id, s]));

  const onboardingByUser = new Map();
  const onboardingByEmail = new Map();
  for (const ob of paidOnboardingRows) {
    if (ob.linked_user_id && !onboardingByUser.has(ob.linked_user_id)) {
      onboardingByUser.set(ob.linked_user_id, ob.paid_at);
    }
    if (ob.student_email && !onboardingByEmail.has(ob.student_email)) {
      onboardingByEmail.set(ob.student_email, ob.paid_at);
    }
  }

  const studentBatchById = new Map();
  const students = userRows.map((u) => {
    const batchKey = String(u.batch || '').trim().toLowerCase();
    const batchId = batchIdByLowerName.get(batchKey) || fallbackBatchId;
    studentBatchById.set(u.id, batchId);

    const profile = profileByUser.get(u.id);
    const aim = aimByUser.get(u.id);
    const gap = gapByUser.get(u.id);
    const sub = subByUser.get(u.id);
    // Count current access, including legacy paid programmes. A lapsed order is not current revenue.
    const {planId,planName} = currentPlan(u);
    const monthly = resolveEffectivePlanId({...u, linked_onboarding_id:null}) !== 'free';
    const receipt = monthly && sub?.plan_id === planId && ['manual','razorpay'].includes(sub.provider) ? sub : null;
    const quote = u.enrolment?.manualQuote;
    const listPrice = receipt && quote?.orderId === receipt.id ? quote.listPriceInr : null;

    const candidateEnrolDates = [
      u.batch_joined_at,
      onboardingByUser.get(u.id),
      onboardingByEmail.get(String(u.email || '').toLowerCase()),
      sub?.first_sub_at,
      u.subscription_status === 'active' ? u.subscription_started_at : null,
      gap?.first_gap_at,
    ]
      .map((ts) => toIstDate(ts))
      .filter(Boolean)
      .sort();

    const signedUp = toIstDate(u.created_at) || today;
    const enrolled = candidateEnrolDates[0] || null;
    const lastActive = toIstDate(u.last_active_at);

    return {
      id: u.id,
      name: u.name || u.email.split('@')[0],
      email: u.email,
      onboarding:u.enrolment||u.onboarding,
      planId,
      planName,
      planExpiresAt:monthly ? u.subscription_expires_at : null,
      paidAmountInr:receipt?.amount_inr ?? null,
      discountInr:listPrice == null ? null : listPrice - receipt.amount_inr,
      paidAt:receipt?.paid_at ?? null,
      batchId,
      signedUp,
      enrolled,
      lastActive,
      atsScore: typeof profile?.ats_score === 'number' ? profile.ats_score : null,
      careerAim: aim?.aim_role || profile?.career_aim || '',
      readinessScore: typeof gap?.readiness_score === 'number' ? Number(gap.readiness_score) : null,
    };
  });

  const cutoffDate = shiftIstDate(today, -729);
  const dayMapByBatch = new Map(batches.map((b) => [b.id, new Map()]));

  const ensureDay = (batchId, date) => {
    let batchMap = dayMapByBatch.get(batchId);
    if (!batchMap) {
      batchMap = new Map();
      dayMapByBatch.set(batchId, batchMap);
    }
    let row = batchMap.get(date);
    if (!row) {
      row = { date, signups: 0, active: 0, views: 0, enrolments: 0 };
      batchMap.set(date, row);
    }
    return row;
  };

  for (const s of students) {
    if (s.signedUp >= cutoffDate && s.signedUp <= today) {
      ensureDay(s.batchId, s.signedUp).signups += 1;
    }
    if (s.enrolled && s.enrolled >= cutoffDate && s.enrolled <= today) {
      ensureDay(s.batchId, s.enrolled).enrolments += 1;
    }
  }

  // Deduplicate active student per calendar day in Asia/Kolkata and aggregate views
  const explicitViewsByDateUser = new Map();
  const fallbackEventsByDateUser = new Map();

  const recordActiveEvent = (date, userId, count = 1) => {
    if (!date || date < cutoffDate || date > today || !studentBatchById.has(userId)) return;
    const key = `${date}|${userId}`;
    fallbackEventsByDateUser.set(key, (fallbackEventsByDateUser.get(key) || 0) + count);
  };

  for (const row of activityRows) {
    const date = String(row.activity_date || '').slice(0, 10);
    if (date < cutoffDate || date > today || !studentBatchById.has(row.user_id)) continue;
    const key = `${date}|${row.user_id}`;
    explicitViewsByDateUser.set(key, Math.max(1, Number(row.page_views || 1)));
  }

  for (const s of students) {
    if (s.lastActive) recordActiveEvent(s.lastActive, s.id, 1);
    recordActiveEvent(s.signedUp, s.id, 1);
  }
  for (const g of firstGapRows) {
    recordActiveEvent(toIstDate(g.first_gap_at), g.user_id, 1);
  }
  for (const t of testAttemptRows) {
    recordActiveEvent(toIstDate(t.created_at), t.user_id, 1);
  }
  for (const a of jobAppRows) {
    recordActiveEvent(toIstDate(a.created_at), a.user_id, 1);
  }
  for (const l of llmUsageRows) {
    recordActiveEvent(toIstDate(l.created_at), l.user_id, 1);
  }

  const allActiveKeys = new Set([
    ...explicitViewsByDateUser.keys(),
    ...fallbackEventsByDateUser.keys(),
  ]);

  for (const key of allActiveKeys) {
    const [date, userId] = key.split('|');
    const batchId = studentBatchById.get(userId);
    if (!batchId) continue;
    const dayRow = ensureDay(batchId, date);
    dayRow.active += 1;
    dayRow.views += explicitViewsByDateUser.get(key) ?? fallbackEventsByDateUser.get(key) ?? 1;
  }

  const history = {};
  for (const b of batches) {
    const batchMap = dayMapByBatch.get(b.id) || new Map();
    history[b.id] = Array.from(batchMap.values()).sort((a, bRow) =>
      a.date.localeCompare(bRow.date)
    );
  }

  const legacySummary = await getAdminDashboardSummary();
  const reports = buildAuthorizedReports({
    userRows,
    billing,
    onboardingOrderStats,
    subscriptionOrderStats,
    testAggregate,
    leadStats,
  });

  return {
    user,
    creditPaise: billing.creditPaise,
    purchases: billing.activeProducts,
    productLinks: billing.productLinks,
    today,
    batches,
    students,
    history,
    reports,
    aiEnabled: billing.activeProducts.includes('Job Ready') && isAdminAssistantEnabled(),
    ...legacySummary,
  };
}
