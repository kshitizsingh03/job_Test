-- A practice record contains generated prompts and outcomes only.
CREATE TABLE lms_interview_round (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member uuid NOT NULL REFERENCES lms_member ON DELETE CASCADE,
  week uuid NOT NULL REFERENCES lms_week ON DELETE CASCADE,
  questions jsonb NOT NULL CHECK (jsonb_array_length(questions)=3),
  outcomes jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_array_length(outcomes)<=3),
  created timestamptz NOT NULL DEFAULT now(),
  finished timestamptz
);
CREATE INDEX lms_round_history ON lms_interview_round(member,week,finished DESC);
ALTER TABLE lms_interview_round ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lms_interview_round FROM PUBLIC;
