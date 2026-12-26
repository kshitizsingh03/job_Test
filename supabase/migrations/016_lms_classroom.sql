-- Each campus gets its own upload reservations, private video parts and submissions.
ALTER TABLE lms_item ADD COLUMN inline_clip boolean NOT NULL DEFAULT false;
ALTER TABLE lms_upload ADD COLUMN inline_clip boolean NOT NULL DEFAULT false;
CREATE TABLE lms_clip_part (
  upload_id uuid REFERENCES lms_upload(id) ON DELETE CASCADE,
  item_id uuid REFERENCES lms_item(id) ON DELETE CASCADE,
  part integer NOT NULL CHECK(part >= 0),
  payload bytea NOT NULL CHECK(octet_length(payload) BETWEEN 1 AND 1048576),
  CHECK((upload_id IS NULL) <> (item_id IS NULL)),
  UNIQUE (upload_id,part), UNIQUE (item_id,part)
);
CREATE TABLE lms_submission (
  member uuid REFERENCES lms_member(id) ON DELETE CASCADE,
  item uuid REFERENCES lms_item(id) ON DELETE CASCADE,
  answer text NOT NULL CHECK(length(answer) BETWEEN 1 AND 4000),
  submitted timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (member,item)
);
CREATE INDEX lms_submission_item ON lms_submission(item);
ALTER TABLE lms_submission ENABLE ROW LEVEL SECURITY;
ALTER TABLE lms_clip_part ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lms_submission,lms_clip_part FROM PUBLIC;
