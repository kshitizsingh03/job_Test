-- One program overview shared by its batches. Keep PDF bytes out of listing queries.
ALTER TABLE lms_program ADD COLUMN info jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE TABLE lms_brochure (
  program uuid PRIMARY KEY REFERENCES lms_program(id) ON DELETE CASCADE,
  filename text NOT NULL CHECK(length(filename) BETWEEN 1 AND 180),
  pdf bytea NOT NULL CHECK(octet_length(pdf) BETWEEN 12 AND 2097152),
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  published boolean NOT NULL DEFAULT false,
  updated timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE lms_brochure ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lms_brochure FROM PUBLIC;
