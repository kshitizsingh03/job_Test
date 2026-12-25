-- One set of tables in each Job Ready campus schema. No public policies.
CREATE TABLE IF NOT EXISTS lms_program (
  id uuid PRIMARY KEY, name text NOT NULL, art smallint NOT NULL,
  created timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS lms_program_name ON lms_program(lower(name));
CREATE TABLE IF NOT EXISTS lms_batch (
  id uuid PRIMARY KEY, program uuid NOT NULL REFERENCES lms_program,
  name text NOT NULL, start_date date NOT NULL, tutor text NOT NULL DEFAULT '',
  created timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS lms_batch_name ON lms_batch(program,lower(name));
CREATE TABLE IF NOT EXISTS lms_item (
  id uuid PRIMARY KEY, batch uuid NOT NULL REFERENCES lms_batch,
  kind text NOT NULL CHECK (kind IN ('video','assignment','post')),
  name text NOT NULL, body text NOT NULL DEFAULT '', due date,
  published boolean NOT NULL DEFAULT true, mime text, bytes bigint, object_key text,
  created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lms_items ON lms_item(batch,kind,published);
CREATE INDEX IF NOT EXISTS lms_catalogue ON lms_item(kind,created DESC);
CREATE TABLE IF NOT EXISTS lms_member (
  id uuid PRIMARY KEY, batch uuid NOT NULL REFERENCES lms_batch,
  name text NOT NULL, email text NOT NULL, enrolled date NOT NULL,
  last_seen timestamptz, certificate uuid UNIQUE, issued timestamptz,
  created timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS lms_enrolled ON lms_member(batch,lower(email));
CREATE INDEX IF NOT EXISTS lms_by_date ON lms_member(enrolled DESC);
CREATE TABLE IF NOT EXISTS lms_credit (
  member uuid NOT NULL REFERENCES lms_member ON DELETE CASCADE,
  item uuid NOT NULL REFERENCES lms_item ON DELETE CASCADE,
  logged timestamptz NOT NULL DEFAULT now(), actor uuid,
  PRIMARY KEY(member,item)
);
CREATE INDEX IF NOT EXISTS lms_events ON lms_credit(logged);
CREATE INDEX IF NOT EXISTS lms_by_item ON lms_credit(item);
ALTER TABLE lms_program ENABLE ROW LEVEL SECURITY;
ALTER TABLE lms_batch ENABLE ROW LEVEL SECURITY;
ALTER TABLE lms_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE lms_member ENABLE ROW LEVEL SECURITY;
ALTER TABLE lms_credit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lms_program,lms_batch,lms_item,lms_member,lms_credit FROM PUBLIC;
CREATE TABLE IF NOT EXISTS lms_upload (
  id uuid PRIMARY KEY, batch uuid NOT NULL REFERENCES lms_batch, actor uuid NOT NULL,
  name text NOT NULL, published boolean NOT NULL, mime text NOT NULL, bytes bigint NOT NULL,
  expires timestamptz NOT NULL DEFAULT now()+interval '2 hours'
);
ALTER TABLE lms_upload ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lms_upload FROM PUBLIC;
