-- 008_mock_interviews.sql: AI Mock Interview sessions & monthly quota tracking

ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS mock_interview_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS mock_interview_month text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS mock_interviews (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  interview_type text NOT NULL CHECK (interview_type IN ('technical', 'hr', 'weak_points', 'resume', 'jd')),
  target_role text NOT NULL,
  difficulty text NOT NULL DEFAULT 'standard',
  mode text NOT NULL DEFAULT 'text' CHECK (mode IN ('text', 'voice')),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned')),
  max_questions integer NOT NULL DEFAULT 6,
  current_question integer NOT NULL DEFAULT 1,
  jd_excerpt text NOT NULL DEFAULT '',
  transcript_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  evaluation_json jsonb,
  overall_score integer,
  weak_topics_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  duration_seconds integer NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_mock_interviews_user_created
  ON mock_interviews(user_id, started_at DESC);

ALTER TABLE mock_interviews ENABLE ROW LEVEL SECURITY;
