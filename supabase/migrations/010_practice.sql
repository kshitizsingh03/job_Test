CREATE TABLE IF NOT EXISTS practice_runs (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  track text NOT NULL CHECK (track IN ('aptitude','cs','company','coding')),
  score integer NOT NULL CHECK (score BETWEEN 0 AND 100),
  duration_seconds integer NOT NULL,
  review jsonb NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id,id)
);
ALTER TABLE practice_runs ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_practice_completed ON practice_runs(user_id,completed_at DESC);

-- Retire only the two untouched, empty, system-created example cohorts.
-- Keep any cohort with even one student, invitation or real job.
DELETE FROM admin_batches b
WHERE b.workspace_id='default' AND b.created_by IS NULL AND (
  (b.id='00000000-0000-4000-8000-000000000201' AND b.name='Batch 1 - Nov') OR
  (b.id='00000000-0000-4000-8000-000000000202' AND b.name='Batch 2 - Dec'))
AND NOT EXISTS (SELECT 1 FROM users u WHERE lower(trim(u.batch))=lower(b.name))
AND NOT EXISTS (SELECT 1 FROM job_posts j WHERE j.batch=b.id::text AND j.source='admin')
AND NOT EXISTS (SELECT 1 FROM batch_invitations i WHERE i.batch_id=b.id);
