import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { ApiError } from './lib/llm.js';

const { Pool } = pg;

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'supabase', 'migrations');

export const SEEDED_DEMO_JOB_ID = '00000000-0000-4000-8000-000000000001';
export const SEEDED_AI_SAMPLE_JOB_ID = '00000000-0000-4000-8000-000000000002';

let poolInstance = null;
let seededOnce = false;

export function validateDbEnv() {
  if (!(process.env.DATABASE_URL || '').trim()) {
    throw new ApiError(
      503,
      'Missing required environment variable(s): DATABASE_URL. Please set your Supabase Postgres pooler URL in .env on the server.'
    );
  }
}

function shouldUseSsl(connectionString) {
  const lower = String(connectionString || '').toLowerCase();
  if (lower.includes('sslmode=disable')) return false;
  if (lower.includes('localhost') || lower.includes('127.0.0.1')) return false;
  return true;
}

export function getPool() {
  if (poolInstance) return poolInstance;
  validateDbEnv();

  const connectionString = process.env.DATABASE_URL.trim();
  const pool = new Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX || 5),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : false,
  });

  pool.on('error', (err) => {
    console.error('[DB] Unexpected Postgres pool error:', {
      code: err?.code,
      message: err?.message,
    });
  });

  poolInstance = pool;
  return poolInstance;
}

export function setPoolForTests(customPool) {
  poolInstance = customPool;
  seededOnce = false;
}

export async function closePool() {
  if (poolInstance) {
    try {
      await poolInstance.end?.();
    } catch {
      // ignore close errors
    }
    poolInstance = null;
    seededOnce = false;
  }
}

export async function query(sql, params = []) {
  const pool = getPool();
  return pool.query(sql, params);
}

export async function queryOne(sql, params = []) {
  const res = await query(sql, params);
  return res.rows?.[0] || null;
}

export async function queryAll(sql, params = []) {
  const res = await query(sql, params);
  return res.rows || [];
}

export async function checkDbReachable() {
  if (!poolInstance && !(process.env.DATABASE_URL || '').trim()) {
    return false;
  }
  try {
    await query('SELECT 1 AS ok');
    return true;
  } catch (err) {
    console.error('[DB] Reachability check failed:', {
      code: err?.code,
      message: err?.message,
    });
    return false;
  }
}

/**
 * Applies pending SQL files from supabase/migrations/ safely and idempotently.
 */
export async function runMigrations(migrationsDir = MIGRATIONS_DIR) {
  const pool = getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  if (!fs.existsSync(migrationsDir)) {
    return { applied: [], skipped: [] };
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const existingRows = await queryAll('SELECT filename FROM schema_migrations');
  const alreadyApplied = new Set(existingRows.map((r) => r.filename));

  const applied = [];
  const skipped = [];

  for (const filename of files) {
    if (alreadyApplied.has(filename)) {
      skipped.push(filename);
      continue;
    }

    const sql = fs.readFileSync(path.join(migrationsDir, filename), 'utf8');
    const client = pool.connect ? await pool.connect() : pool;
    const shouldRelease = Boolean(pool.connect && client.release);
    try {
      await client.query('BEGIN');
      if (typeof client.exec === 'function' && !pool.connect) {
        await client.exec(sql);
      } else {
        await client.query(sql);
      }
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING', [
        filename,
      ]);
      await client.query('COMMIT');
      applied.push(filename);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      if (shouldRelease) client.release();
    }
  }

  return { applied, skipped };
}

/**
 * Seeds only missing baseline sample job posts (Batch 1 demo + AI-generated sample).
 * Safe to re-run repeatedly.
 */
export async function seedMissingData() {
  if (seededOnce) return;

  const existingCountRow = await queryOne('SELECT COUNT(*)::int AS cnt FROM job_posts');
  if (!existingCountRow || existingCountRow.cnt === 0) {
    const now = new Date().toISOString();
    const insertSql = `
      INSERT INTO job_posts (
        id, batch, title, company, location, salary, job_type, experience_level,
        description, required_skills_json, apply_url, source, created_by, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, $13, $14, $15)
      ON CONFLICT (id) DO NOTHING
    `;

    await query(insertSql, [
      SEEDED_DEMO_JOB_ID,
      'batch1',
      'Junior Software Engineer (Demo Drive)',
      'SkillFlow Partner Labs',
      'Bengaluru, India',
      'INR 6.0 - 8.0 LPA',
      'Full-time',
      'Entry level',
      'Sample demo job listing for testing the application workflow. Build REST APIs and React dashboards with our engineering team.',
      JSON.stringify(['JavaScript', 'React', 'Node.js', 'SQL', 'Git']),
      '',
      'demo',
      'system',
      now,
      now,
    ]);

    await query(insertSql, [
      SEEDED_AI_SAMPLE_JOB_ID,
      'batch1',
      'Associate Full Stack Developer (AI-generated sample)',
      'NovaStack Technologies',
      'Hyderabad / Remote',
      'INR 5.5 - 7.5 LPA',
      'Full-time',
      'Entry level',
      'AI-generated sample listing illustrating typical MNC fresher expectations: TypeScript frontends, Node.js services, and SQL databases.',
      JSON.stringify(['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'REST APIs']),
      '',
      'ai_sample',
      'system',
      now,
      now,
    ]);
  }

  // Ensure configured co-admin email has admin role unless explicitly removed via audit log
  const coAdminEmail = 'vedantt457@gmail.com';
  const removedRow = await queryOne(
    "SELECT id FROM audit_logs WHERE action = 'ADMIN_REMOVED' AND LOWER(target) = $1 LIMIT 1",
    [coAdminEmail]
  );
  if (!removedRow) {
    const existingCoAdmin = await queryOne('SELECT * FROM users WHERE LOWER(email) = $1', [
      coAdminEmail,
    ]);
    const now = new Date().toISOString();
    if (!existingCoAdmin) {
      await query(
        `INSERT INTO users (id, email, name, role, batch, added_by, active, last_active_at, created_at)
         VALUES ($1, $2, $3, 'admin', 'Admin', 'system', true, $4, $5)`,
        [newId(), coAdminEmail, 'Vedant (Admin)', now, now]
      );
    } else if (existingCoAdmin.role === 'student') {
      await query(
        `UPDATE users SET role = 'admin', active = true, added_by = 'system', last_active_at = $1 WHERE id = $2`,
        [now, existingCoAdmin.id]
      );
    }
  }

  seededOnce = true;
}

export function newId() {
  return crypto.randomUUID();
}

export async function recordAuditLog({
  actorUserId = null,
  actorEmail,
  actorRole,
  action,
  target,
  details = {},
}) {
  await query(
    `INSERT INTO audit_logs (id, actor_user_id, actor_email, actor_role, action, target, details_json, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
    [
      newId(),
      actorUserId || null,
      String(actorEmail || 'system'),
      String(actorRole || 'system'),
      String(action),
      String(target),
      JSON.stringify(details || {}),
      new Date().toISOString(),
    ]
  );
}
