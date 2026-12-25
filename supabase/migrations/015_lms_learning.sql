-- Preserve all earlier items and map them to the first week of their own batch.
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS verified_email text;
ALTER TABLE lms_program ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE lms_program ADD COLUMN IF NOT EXISTS cover text;
-- The catalogue reads this cache key without fetching image bytes.
ALTER TABLE lms_program ADD COLUMN IF NOT EXISTS cover_version text GENERATED ALWAYS AS (md5(cover)) STORED;
ALTER TABLE lms_batch ADD COLUMN IF NOT EXISTS fee integer NOT NULL DEFAULT 0 CHECK(fee >= 0);
ALTER TABLE lms_member ADD COLUMN IF NOT EXISTS fee integer NOT NULL DEFAULT 0 CHECK(fee >= 0);
CREATE INDEX IF NOT EXISTS lms_login ON lms_member(lower(email));

CREATE TABLE IF NOT EXISTS lms_week (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch uuid NOT NULL REFERENCES lms_batch,
  position integer NOT NULL CHECK(position > 0),
  name text NOT NULL,
  UNIQUE(batch, position), UNIQUE(batch,id)
);
INSERT INTO lms_week(batch,position,name)
  SELECT DISTINCT batch,1,'Getting started' FROM lms_item WHERE kind <> 'post'
  ON CONFLICT DO NOTHING;
ALTER TABLE lms_item ADD COLUMN IF NOT EXISTS week_id uuid;
ALTER TABLE lms_upload ADD COLUMN IF NOT EXISTS week_id uuid;
ALTER TABLE lms_item ADD COLUMN IF NOT EXISTS seconds integer;
ALTER TABLE lms_upload ADD COLUMN IF NOT EXISTS seconds integer;
ALTER TABLE lms_upload ADD COLUMN IF NOT EXISTS body text NOT NULL DEFAULT '';
UPDATE lms_item i SET week_id=w.id FROM lms_week w
  WHERE i.batch=w.batch AND i.kind <> 'post' AND w.position=1 AND i.week_id IS NULL;
ALTER TABLE lms_item ADD CONSTRAINT lms_item_week FOREIGN KEY(batch,week_id) REFERENCES lms_week(batch,id);
ALTER TABLE lms_upload ADD CONSTRAINT lms_upload_week FOREIGN KEY(batch,week_id) REFERENCES lms_week(batch,id);
CREATE INDEX IF NOT EXISTS lms_week_items ON lms_item(batch,week_id,created);
CREATE TABLE IF NOT EXISTS lms_receipt (
  id uuid PRIMARY KEY, member uuid NOT NULL REFERENCES lms_member,
  amount integer NOT NULL CHECK(amount > 0),
  method text NOT NULL CHECK(method IN ('UPI','Cash','Bank transfer','Card')),
  reference text NOT NULL, actor uuid NOT NULL,
  created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lms_receipts ON lms_receipt(member,created DESC);
CREATE UNIQUE INDEX IF NOT EXISTS lms_receipt_reference ON lms_receipt(method,lower(reference)) WHERE reference<>'';
CREATE TABLE IF NOT EXISTS lms_mail (
  id uuid PRIMARY KEY, member uuid NOT NULL REFERENCES lms_member,
  actor uuid NOT NULL, provider_id text NOT NULL, sent timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lms_mail_member ON lms_mail(member,sent DESC);
ALTER TABLE lms_week ENABLE ROW LEVEL SECURITY;
ALTER TABLE lms_receipt ENABLE ROW LEVEL SECURITY;
ALTER TABLE lms_mail ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lms_week,lms_receipt,lms_mail FROM PUBLIC;
