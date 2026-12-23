-- New signups wait for an explicit assignment. Keep legacy job audiences intact.
ALTER TABLE users ALTER COLUMN batch SET DEFAULT 'Unassigned';
ALTER TABLE job_posts DROP CONSTRAINT IF EXISTS job_posts_batch_check;
UPDATE job_posts j SET batch=b.id::text FROM admin_batches b
WHERE b.workspace_id='default' AND lower(b.name)=CASE j.batch
  WHEN 'batch1' THEN 'batch 1 - nov' WHEN 'batch2' THEN 'batch 2 - dec' END;
CREATE TABLE IF NOT EXISTS batch_invitations (
  id uuid PRIMARY KEY,
  batch_id uuid NOT NULL REFERENCES admin_batches(id) ON DELETE CASCADE,
  email text NOT NULL,
  token_hash text UNIQUE NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  claimed_at timestamptz,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_batch_invites_email ON batch_invitations(email);
ALTER TABLE batch_invitations ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_invite_per_email
  ON batch_invitations (email) WHERE claimed_at IS NULL AND revoked_at IS NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS batch_joined_at timestamptz;
