-- The first linked module uses the batch ID. Earlier week and lesson IDs stay intact.
ALTER TABLE lms_batch ADD COLUMN outline text NOT NULL DEFAULT '';
ALTER TABLE lms_program ADD COLUMN description text NOT NULL DEFAULT '';
CREATE TABLE lms_module (
  id uuid PRIMARY KEY,
  batch uuid NOT NULL REFERENCES lms_batch,
  name text NOT NULL,
  created timestamptz NOT NULL DEFAULT now(),
  UNIQUE(batch,id)
);
INSERT INTO lms_module(id,batch,name) SELECT id,id,name FROM lms_batch;
ALTER TABLE lms_module ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lms_module FROM PUBLIC;
ALTER TABLE lms_week ADD COLUMN module_id uuid;
UPDATE lms_week SET module_id=batch;
ALTER TABLE lms_week ALTER COLUMN module_id SET NOT NULL;
ALTER TABLE lms_week ADD FOREIGN KEY(batch,module_id) REFERENCES lms_module(batch,id);
ALTER TABLE lms_week ADD COLUMN description text NOT NULL DEFAULT '';
ALTER TABLE lms_item DROP CONSTRAINT lms_item_kind_check;
ALTER TABLE lms_item ADD CHECK(kind IN ('video','assignment','post','text','link','youtube','pdf','audio','image'));
ALTER TABLE lms_item ADD COLUMN url text;
ALTER TABLE lms_item ADD COLUMN source_id uuid REFERENCES lms_item(id);
ALTER TABLE lms_upload ADD COLUMN kind text NOT NULL DEFAULT 'video';
ALTER TABLE lms_item ADD COLUMN filename text;
ALTER TABLE lms_upload ADD COLUMN filename text;
