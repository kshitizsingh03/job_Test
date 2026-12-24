ALTER TABLE sessions ADD COLUMN IF NOT EXISTS owner_verified boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS enrolment jsonb;
CREATE INDEX IF NOT EXISTS active_learners ON users(role) WHERE active;
