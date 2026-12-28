-- Historical unscoped sessions stay invalid. Users sign in again after deployment.
ALTER TABLE sessions ADD COLUMN portal text CHECK (portal IN ('student','admin','owner'));
-- A learner need not have a Job Ready account, and can also be a campus admin.
CREATE TABLE lms_session (
  token_hash text PRIMARY KEY, csrf_token text NOT NULL,
  email text NOT NULL, expires_at timestamptz NOT NULL
);
CREATE INDEX lms_expiry ON lms_session(expires_at);
ALTER TABLE lms_member ADD COLUMN suspended boolean NOT NULL DEFAULT false;
CREATE TABLE lms_note (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member uuid NOT NULL REFERENCES lms_member ON DELETE CASCADE,
  title text NOT NULL, body text NOT NULL, updated timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lms_notes ON lms_note(member,updated DESC);
CREATE TABLE lms_discussion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member uuid NOT NULL REFERENCES lms_member ON DELETE CASCADE,
  kind text NOT NULL CHECK(kind IN ('community','peer','mentor')),
  parent uuid REFERENCES lms_discussion ON DELETE CASCADE,
  body text NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lms_messages ON lms_discussion(member,created DESC);
ALTER TABLE lms_session ENABLE ROW LEVEL SECURITY;
ALTER TABLE lms_note ENABLE ROW LEVEL SECURITY;
ALTER TABLE lms_discussion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lms_session,lms_note,lms_discussion FROM PUBLIC;
ALTER TABLE lms_discussion ADD COLUMN instructor_reply text;
ALTER TABLE lms_member ADD COLUMN study_goal text NOT NULL DEFAULT '';
