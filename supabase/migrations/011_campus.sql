-- One shared, one-time balance for this single-workspace installation.
CREATE TABLE IF NOT EXISTS workspace_mail (
  workspace_id text PRIMARY KEY,
  remaining integer NOT NULL DEFAULT 100 CHECK (remaining >= 0)
);
INSERT INTO workspace_mail(workspace_id) VALUES ('default') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS admin_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  company text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  contact_email text NOT NULL DEFAULT '',
  sender text NOT NULL DEFAULT 'platform' CHECK (sender IN ('platform','gmail')),
  gmail_email text,
  gmail_token text,
  oauth_state text,
  oauth_expires timestamptz
);

ALTER TABLE batch_invitations ADD COLUMN IF NOT EXISTS student_name text;
ALTER TABLE batch_invitations ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE batch_invitations ADD COLUMN IF NOT EXISTS college text;
ALTER TABLE batch_invitations ADD COLUMN IF NOT EXISTS stream text;
CREATE TABLE IF NOT EXISTS invitation_mail (
  request_id uuid PRIMARY KEY,
  admin_id uuid REFERENCES users(id) ON DELETE SET NULL,
  invite_id uuid NOT NULL,
  sender text NOT NULL,
  provider_id text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS poster_likes (
  poster_id uuid REFERENCES posters(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  liked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poster_id,user_id)
);
CREATE TABLE IF NOT EXISTS practice_analysis (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  result_key text NOT NULL,
  report jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE workspace_mail ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitation_mail ENABLE ROW LEVEL SECURITY;
ALTER TABLE poster_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE practice_analysis ENABLE ROW LEVEL SECURITY;
