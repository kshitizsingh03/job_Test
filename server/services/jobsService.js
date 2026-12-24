import {getPlanForUser} from '../lib/plans.js';
import { inTransaction,newId,queryAll,queryOne } from '../db.js';
import { ApiError } from '../lib/llm.js';
import { consumeJobApplyQuota } from './subscriptionService.js';

function asJson(val, fallback = null) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(String(val));
  } catch {
    return fallback;
  }
}

export async function listBatchJobsForStudent(userId) {
  const plan=getPlanForUser(await queryOne('SELECT * FROM users WHERE id=$1',[userId]));
  if(!plan.entitlements.jobPosts)return {adminPicks:[],sampleJob:null,applications:[]};
  const rows = await queryAll(`SELECT j.* FROM job_posts j
    JOIN admin_batches b ON j.batch=b.id::text AND b.workspace_id='default'
    JOIN users u ON lower(trim(u.batch))=lower(b.name)
    WHERE u.id=$1 AND u.role='student' AND u.active AND j.source='admin'
    ORDER BY j.created_at DESC`, [userId]);
  const apps = await queryAll(
    "SELECT * FROM job_applications WHERE user_id = $1 AND status <> 'demo' AND source NOT IN ('demo','ai_sample') ORDER BY created_at DESC",
    [userId]
  );

  const mapPost = (r) => ({
    id: r.id,
    batch: r.batch,
    title: r.title,
    company: r.company,
    location: r.location,
    salary: r.salary || 'Not disclosed',
    jobType: r.job_type,
    experienceLevel: r.experience_level,
    description: r.description,
    requiredSkills: asJson(r.required_skills_json, []),
    applyUrl: r.apply_url || '',
    source: r.source,
    createdAt: r.created_at,
  });

  const adminPicks = rows.map(mapPost);

  return {
    adminPicks,
    sampleJob:null,
    applications: apps,
  };
}

export async function applyToJobForStudent(userId,{jobId,note=''}) {
  if(!jobId)throw new ApiError(400,'Choose a current batch opening.');
  return inTransaction(async db=>{
    const one=async(sql,params)=>(await db.query(sql,params)).rows[0];
    const user=await one("SELECT * FROM users WHERE id=$1 AND active AND role='student' FOR UPDATE",[userId]);
    if(!user||!getPlanForUser(user).entitlements.jobPosts)
      throw new ApiError(403,'This plan does not include Job Ready job posts.');
    const post=await one(`SELECT j.* FROM job_posts j JOIN admin_batches b ON j.batch=b.id::text
      WHERE b.workspace_id='default' AND lower(trim($1))=lower(b.name)
      AND j.id::text=$2 AND j.source='admin' FOR SHARE`,[user.batch,String(jobId)]);
    if(!post)throw new ApiError(403,'This position is not open for your batch.');
    const previous=await one('SELECT id FROM job_applications WHERE user_id=$1 AND job_id=$2',[user.id,post.id]);
    if(!previous)await consumeJobApplyQuota(user,db);
    await db.query('UPDATE users SET last_active_at=now() WHERE id=$1',[user.id]);
    return one(`INSERT INTO job_applications (id,user_id,job_id,job_title,company,location,apply_url,source,status,note,created_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,'admin','applied',$8,now())
      ON CONFLICT(user_id,job_id) DO UPDATE SET note=excluded.note RETURNING *`,
      [newId(),user.id,post.id,post.title,post.company,post.location||'',post.apply_url||'',String(note||'')]);
  });
}
