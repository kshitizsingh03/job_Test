-- 006_subscription_plans.sql: 3-tier monthly subscription plans (INR 150 / 300 / 400),
-- job/internship application monthly tracking, and personalized study guide storage.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS subscription_plan text NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS subscription_status text NOT NULL DEFAULT 'inactive',
  ADD COLUMN IF NOT EXISTS subscription_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz;

ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS job_apply_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS job_apply_month text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS study_guide_json jsonb;

CREATE TABLE IF NOT EXISTS subscription_orders (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id text NOT NULL,
  plan_name text NOT NULL,
  amount_inr integer NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'cancelled')),
  provider text NOT NULL DEFAULT 'demo',
  razorpay_order_id text NOT NULL DEFAULT '',
  razorpay_payment_id text NOT NULL DEFAULT '',
  period_days integer NOT NULL DEFAULT 30,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_subscription_orders_user ON subscription_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscription_orders_status ON subscription_orders(status);

ALTER TABLE subscription_orders ENABLE ROW LEVEL SECURITY;
