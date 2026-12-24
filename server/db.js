import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { ApiError } from './lib/llm.js';

const { Pool } = pg;

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'supabase', 'migrations');


import { AsyncLocalStorage } from 'node:async_hooks';
const scope = new AsyncLocalStorage();
export const campus = () => scope.getStore()?.slug || 'main';
export const prefix = () => campus()==='main'?'':'/c/'+campus();
export function inCampus(slug, work) {
  if(typeof slug!=='string'||!/^[a-z][a-z0-9_]{2,30}$/.test(slug)||slug==='control') throw new ApiError(400,'Invalid workspace.');
  return scope.run({slug},work);
}
export async function provisionSchema(slug){
  if(campus()!==slug || slug==='main') throw new ApiError(409,'Reserved workspace.');
  const db=scope.getStore().db;
  await db.query('CREATE SCHEMA "jr_'+slug+'"');
  await db.query('SET LOCAL search_path TO "jr_'+slug+'"');
  await db.query('CREATE TABLE schema_migrations(filename text PRIMARY KEY, applied_at timestamptz DEFAULT now())');
  for(const file of fs.readdirSync(MIGRATIONS_DIR).filter(f=>f.endsWith('.sql')&&!f.endsWith('_platform.sql')).sort()){
    const sql=fs.readFileSync(path.join(MIGRATIONS_DIR,file),'utf8');
    if(db.exec)await db.exec(sql);else await db.query(sql);
    await db.query('INSERT INTO schema_migrations(filename) VALUES($1)',[file]);
  }
}
let poolInstance = null;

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
    ssl: shouldUseSsl(connectionString)
      ? (process.env.PG_CA_PEM
          ? { rejectUnauthorized: true, ca: process.env.PG_CA_PEM.replace(/\\n/g, '\n') }
          : { rejectUnauthorized: false })
      : false,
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
}

export async function closePool() {
  if (poolInstance) {
    try {
      await poolInstance.end?.();
    } catch {
      // ignore close errors
    }
    poolInstance = null;
  }
}

export async function inTransaction(work) {
  const pool=getPool();
  if(scope.getStore()?.db)return work(scope.getStore().db);
  const run=async db=>{
    const slug=campus();
    if(slug!=='main')await db.query('SET LOCAL search_path TO "jr_'+slug+'"');
    return scope.run({slug,db},()=>work(db));
  };
  if(!pool.connect)return pool.transaction(run); // Local PGlite tests
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const result=await run(client);
    await client.query('COMMIT');
    return result;
  }catch(error){
    await client.query('ROLLBACK').catch(()=>{});
    throw error;
  }finally{client.release()}
}

export async function query(sql, params = []) {
  const pool = getPool();
  if(scope.getStore()?.db)return scope.getStore().db.query(sql,params);
  if(campus()!=='main')return inTransaction(db=>db.query(sql,params));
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
    throw new ApiError(503,'Database migration files missing from deployment.');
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
      await client.query('LOCK TABLE schema_migrations IN EXCLUSIVE MODE');
      if((await client.query('SELECT 1 FROM schema_migrations WHERE filename=$1',[filename])).rows.length){
        await client.query('COMMIT');skipped.push(filename);continue;
      }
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
