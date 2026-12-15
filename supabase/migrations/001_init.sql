-- JobReady initial Supabase Postgres schema
-- Safe to re-run and compatible with Supabase GitHub integration

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('student', 'admin', 'super_admin')),
  password_hash text,
  google_sub text,
  photo_url text,
  batch text NOT NULL DEFAULT 'Batch 1 - Nov',
  added_by text,
  active boolean NOT NULL DEFAULT true,
  last_active_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS student_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  intake_json jsonb,
  resume_json jsonb,
  ats_report_json jsonb,
  ats_score integer,
  career_aim text,
  aim_confirmed boolean NOT NULL DEFAULT false,
  aim_questions_json jsonb,
  aim_recommendations_json jsonb,
  skill_roadmap_json jsonb,
  token_usage_json jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mcq_bank (
  id uuid PRIMARY KEY,
  role_key text NOT NULL UNIQUE,
  role_label text NOT NULL,
  questions_json jsonb NOT NULL,
  model text,
  tokens_used integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS test_attempts (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_label text NOT NULL,
  score integer NOT NULL,
  total integer NOT NULL,
  weak_topics_json jsonb NOT NULL,
  answers_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS job_posts (
  id uuid PRIMARY KEY,
  batch text NOT NULL CHECK (batch IN ('batch1', 'batch2')),
  title text NOT NULL,
  company text NOT NULL,
  location text NOT NULL,
  salary text,
  job_type text NOT NULL DEFAULT 'Full-time',
  experience_level text NOT NULL DEFAULT 'Entry level',
  description text NOT NULL,
  required_skills_json jsonb NOT NULL,
  apply_url text,
  source text NOT NULL CHECK (source IN ('admin', 'demo', 'ai_sample')),
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS job_search_cache (
  cache_key text PRIMARY KEY,
  results_json jsonb NOT NULL,
  tokens_used integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS job_applications (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id text NOT NULL,
  job_title text NOT NULL,
  company text NOT NULL,
  location text,
  apply_url text,
  source text NOT NULL DEFAULT 'real',
  status text NOT NULL CHECK (status IN ('applied', 'demo')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, job_id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_email text NOT NULL,
  actor_role text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  details_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS llm_cache (
  cache_key text PRIMARY KEY,
  kind text NOT NULL,
  response_json jsonb NOT NULL,
  model text,
  tokens_used integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for common query & filter patterns
CREATE INDEX IF NOT EXISTS idx_users_role_active ON users (role, active);
CREATE INDEX IF NOT EXISTS idx_users_batch ON users (batch);
CREATE INDEX IF NOT EXISTS idx_users_last_active ON users (last_active_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);
CREATE INDEX IF NOT EXISTS idx_test_attempts_user_id ON test_attempts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_posts_batch ON job_posts (batch, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_posts_source ON job_posts (source);
CREATE INDEX IF NOT EXISTS idx_job_applications_user_id ON job_applications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_applications_status ON job_applications (status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);

-- Enable Row Level Security on ALL tables with zero public policies
-- Server connects directly via DATABASE_URL (privileged pooler role)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE mcq_bank ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_search_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE llm_cache ENABLE ROW LEVEL SECURITY;
