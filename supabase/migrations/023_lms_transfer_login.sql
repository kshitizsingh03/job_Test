-- Keep provenance separate from the canonical file owner, which can change on deletion.
ALTER TABLE lms_week ADD COLUMN imported_week uuid;
ALTER TABLE lms_item ADD COLUMN imported_item uuid;
CREATE UNIQUE INDEX lms_week_import ON lms_week(module_id,imported_week) WHERE imported_week IS NOT NULL;
CREATE UNIQUE INDEX lms_item_import ON lms_item(week_id,imported_item) WHERE imported_item IS NOT NULL;

CREATE TABLE lms_credential (
  email text PRIMARY KEY CHECK (email=lower(email)),
  password_hash text,
  pending_member uuid REFERENCES lms_member(id) ON DELETE SET NULL,
  code_hash text,
  valid_until timestamptz
);
ALTER TABLE lms_credential ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lms_credential FROM PUBLIC;
