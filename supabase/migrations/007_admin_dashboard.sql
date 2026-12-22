-- 007_admin_dashboard.sql: Job Ready Admin Dashboard tables
-- Batches, workspace billing & product entitlements, daily student activity/views, and contact enquiries.
-- Safe, idempotent, RLS enabled with zero public policies (server connects via DATABASE_URL).

CREATE TABLE IF NOT EXISTS admin_batches (
  id uuid PRIMARY KEY,
  workspace_id text NOT NULL DEFAULT 'default',
  name text NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_batches_workspace_name_lower
  ON admin_batches (workspace_id, LOWER(name));

CREATE TABLE IF NOT EXISTS workspace_billing (
  workspace_id text PRIMARY KEY,
  credit_paise bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS workspace_products (
  id uuid PRIMARY KEY,
  workspace_id text NOT NULL DEFAULT 'default',
  product_name text NOT NULL CHECK (product_name IN ('LMS', 'Job Ready', 'CRM', 'CMS', 'Custom software')),
  status text NOT NULL DEFAULT 'locked' CHECK (status IN ('active', 'locked', 'expired', 'cancelled')),
  product_url text NOT NULL DEFAULT '',
  purchased_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, product_name)
);

CREATE INDEX IF NOT EXISTS idx_workspace_products_lookup
  ON workspace_products (workspace_id, status);

CREATE TABLE IF NOT EXISTS student_daily_activity (
  activity_date date NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  page_views integer NOT NULL DEFAULT 1,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (activity_date, user_id)
);

CREATE INDEX IF NOT EXISTS idx_student_daily_activity_date
  ON student_daily_activity (activity_date DESC);

ALTER TABLE service_interest_requests
  ADD COLUMN IF NOT EXISTS message text NOT NULL DEFAULT '';

ALTER TABLE admin_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_billing ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_daily_activity ENABLE ROW LEVEL SECURITY;

-- Baseline idempotent workspace defaults (do not overwrite existing records)
INSERT INTO workspace_billing (workspace_id, credit_paise, updated_at)
VALUES ('default', 0, now())
ON CONFLICT (workspace_id) DO NOTHING;

INSERT INTO workspace_products (id, workspace_id, product_name, status, product_url, purchased_at, created_at, updated_at)
VALUES (
  '00000000-0000-4000-8000-000000000101',
  'default',
  'Job Ready',
  'active',
  '/admin',
  now(),
  now(),
  now()
)
ON CONFLICT (workspace_id, product_name) DO NOTHING;

INSERT INTO admin_batches (id, workspace_id, name, created_at)
VALUES
  ('00000000-0000-4000-8000-000000000201', 'default', 'Batch 1 - Nov', now()),
  ('00000000-0000-4000-8000-000000000202', 'default', 'Batch 2 - Dec', now())
ON CONFLICT (workspace_id, LOWER(name)) DO NOTHING;
