-- Keep already archived data intact without reserving the old program names.
DROP INDEX lms_program_name;
CREATE UNIQUE INDEX lms_program_name ON lms_program(lower(name)) WHERE deleted_at IS NULL;

-- Keep payment and send records independent of the deleted enrolment.
ALTER TABLE lms_receipt ALTER COLUMN member DROP NOT NULL,
  DROP CONSTRAINT lms_receipt_member_fkey,
  ADD FOREIGN KEY (member) REFERENCES lms_member(id) ON DELETE SET NULL;
ALTER TABLE lms_mail ALTER COLUMN member DROP NOT NULL,
  DROP CONSTRAINT lms_mail_member_fkey,
  ADD FOREIGN KEY (member) REFERENCES lms_member(id) ON DELETE SET NULL;

-- A reused file may outlive the item that originally owned it.
ALTER TABLE lms_item ADD COLUMN disk_key uuid;
CREATE INDEX lms_item_source ON lms_item(source_id) WHERE source_id IS NOT NULL;

-- Physical deletion runs after commit. Jobs survive a storage outage or restart.
CREATE TABLE lms_media_cleanup (
  id uuid PRIMARY KEY,
  object_key text,
  ready_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE lms_media_cleanup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lms_media_cleanup FROM PUBLIC;
