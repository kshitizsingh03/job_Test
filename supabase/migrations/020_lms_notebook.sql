-- Existing learner sessions may continue studying. A fresh Google login enables switching.
ALTER TABLE lms_session ADD COLUMN google_sub text;
CREATE TABLE lms_transcript (
  item uuid PRIMARY KEY REFERENCES lms_item ON DELETE CASCADE,
  transcript text NOT NULL CHECK(length(transcript) BETWEEN 1 AND 180000),
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  summary text,
  processing_until timestamptz
);
CREATE TABLE lms_sticky (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member uuid NOT NULL REFERENCES lms_member ON DELETE CASCADE,
  week uuid NOT NULL REFERENCES lms_week ON DELETE CASCADE,
  colour text NOT NULL CHECK(colour IN ('lemon','mint','rose','sky')),
  body text NOT NULL CHECK(length(body) BETWEEN 1 AND 500),
  created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lms_sticky_page ON lms_sticky(member,week,created);
ALTER TABLE lms_transcript ENABLE ROW LEVEL SECURITY;
ALTER TABLE lms_sticky ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lms_transcript,lms_sticky FROM PUBLIC;

-- The optional offline caption worker claims only completed, published lessons.
ALTER TABLE lms_item ADD COLUMN caption_retry_at timestamptz;
