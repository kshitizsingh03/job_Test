-- Add student job preferences (Role 1, Role 2, Location 1, Location 2) and 12-hour job search window tracking

ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS preferred_roles_json jsonb,
  ADD COLUMN IF NOT EXISTS preferred_locations_json jsonb,
  ADD COLUMN IF NOT EXISTS job_search_requested_at timestamptz;
