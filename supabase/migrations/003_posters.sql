-- Admin-created posters & placement feed announcements

CREATE TABLE IF NOT EXISTS posters (
  id uuid PRIMARY KEY,
  batch text NOT NULL DEFAULT 'all' CHECK (batch IN ('all', 'batch1', 'batch2')),
  category text NOT NULL DEFAULT 'Hiring' CHECK (category IN ('Hiring', 'Resume', 'Interview', 'Skills')),
  tag text NOT NULL DEFAULT 'UPDATE',
  headline text NOT NULL,
  subhead text NOT NULL,
  caption text NOT NULL,
  cta_label text,
  cta_route text DEFAULT '/jobs',
  image_url text,
  bg_from text NOT NULL DEFAULT '#0A66C2',
  bg_to text NOT NULL DEFAULT '#064584',
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_posters_created_at ON posters (created_at DESC);

ALTER TABLE posters ENABLE ROW LEVEL SECURITY;
