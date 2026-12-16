-- 005_onboarding_razorpay_usage.sql: Paid student onboarding + Razorpay links,
-- More Services interest requests, LLM usage telemetry, and server resume quota columns.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS linked_onboarding_id uuid,
  ADD COLUMN IF NOT EXISTS paid_onboarding_slot text NOT NULL DEFAULT '';

ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS resume_gen_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS resume_gen_month text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS onboarding_payments (
  id uuid PRIMARY KEY,
  student_name text NOT NULL,
  student_email text NOT NULL,
  student_phone text NOT NULL DEFAULT '',
  program_slot text NOT NULL,
  amount_inr integer NOT NULL,
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled', 'expired')),
  razorpay_payment_link_id text NOT NULL DEFAULT '',
  razorpay_payment_url text NOT NULL DEFAULT '',
  razorpay_payment_id text NOT NULL DEFAULT '',
  paid_at timestamptz,
  linked_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by text NOT NULL DEFAULT 'admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_onboarding_payments_email ON onboarding_payments(LOWER(student_email));
CREATE INDEX IF NOT EXISTS idx_onboarding_payments_status ON onboarding_payments(status);
CREATE INDEX IF NOT EXISTS idx_onboarding_payments_link_id ON onboarding_payments(razorpay_payment_link_id);

CREATE TABLE IF NOT EXISTS service_interest_requests (
  id uuid PRIMARY KEY,
  admin_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  admin_email text NOT NULL,
  service_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_interest_created ON service_interest_requests(created_at DESC);

CREATE TABLE IF NOT EXISTS llm_usage_logs (
  id uuid PRIMARY KEY,
  route text NOT NULL DEFAULT '',
  model text NOT NULL DEFAULT '',
  tier text NOT NULL DEFAULT 'cheap',
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  total_tokens integer NOT NULL DEFAULT 0,
  cached boolean NOT NULL DEFAULT false,
  estimated_cost_inr numeric(10, 4) NOT NULL DEFAULT 0,
  success boolean NOT NULL DEFAULT true,
  error_message text NOT NULL DEFAULT '',
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_llm_usage_created ON llm_usage_logs(created_at DESC);

ALTER TABLE onboarding_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_interest_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE llm_usage_logs ENABLE ROW LEVEL SECURITY;
