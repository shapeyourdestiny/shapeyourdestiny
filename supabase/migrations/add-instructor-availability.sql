-- Instructor availability: One row per instructor
-- blocks stores weekly availability as JSONB: {"Mon": ["morning", "midday"], "Tue": ["after_school"], ...}
CREATE TABLE IF NOT EXISTS instructor_availability (
  profile_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  blocks JSONB NOT NULL DEFAULT '{}'::jsonb,
  max_classes_per_week INTEGER CHECK (max_classes_per_week IS NULL OR (max_classes_per_week >= 0 AND max_classes_per_week <= 20)),
  note TEXT CHECK (note IS NULL OR char_length(note) <= 300),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Instructor availability history: For email debouncing and audit trail
CREATE TABLE IF NOT EXISTS instructor_availability_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  before JSONB,
  after JSONB NOT NULL,
  changed_by UUID REFERENCES profiles(id), -- NULL = self, UUID = admin
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for efficient history lookups
CREATE INDEX IF NOT EXISTS instructor_availability_history_profile_changed_at_idx
  ON instructor_availability_history (profile_id, changed_at DESC);

-- Enable RLS
ALTER TABLE instructor_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE instructor_availability_history ENABLE ROW LEVEL SECURITY;

-- RLS Policies for instructor_availability
-- Instructors can read/update/insert their own row
CREATE POLICY "Users can view their own availability"
  ON instructor_availability
  FOR SELECT
  USING (auth.uid() = profile_id);

CREATE POLICY "Users can insert their own availability"
  ON instructor_availability
  FOR INSERT
  WITH CHECK (auth.uid() = profile_id);

CREATE POLICY "Users can update their own availability"
  ON instructor_availability
  FOR UPDATE
  USING (auth.uid() = profile_id)
  WITH CHECK (auth.uid() = profile_id);

-- Admins can read all availability
CREATE POLICY "Admins can view all availability"
  ON instructor_availability
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Admins can insert availability for anyone
CREATE POLICY "Admins can insert availability for anyone"
  ON instructor_availability
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Admins can update availability for anyone
CREATE POLICY "Admins can update any availability"
  ON instructor_availability
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- RLS Policies for instructor_availability_history
-- Users can read their own history
CREATE POLICY "Users can view their own availability history"
  ON instructor_availability_history
  FOR SELECT
  USING (auth.uid() = profile_id);

-- Admins can read all history
CREATE POLICY "Admins can view all availability history"
  ON instructor_availability_history
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- History is inserted via service role only (from server actions)
-- No INSERT/UPDATE policies for regular users on history table

COMMENT ON TABLE instructor_availability IS 'Stores weekly availability blocks for instructors';
COMMENT ON COLUMN instructor_availability.blocks IS 'JSONB object with day keys and array of time block IDs: {"Mon": ["morning", "midday"], ...}';
COMMENT ON COLUMN instructor_availability.max_classes_per_week IS 'Maximum classes the instructor wants per week (0-20)';
COMMENT ON COLUMN instructor_availability.note IS 'Optional note from instructor about availability (max 300 chars)';

COMMENT ON TABLE instructor_availability_history IS 'Audit trail for availability changes, used for email debouncing';
COMMENT ON COLUMN instructor_availability_history.changed_by IS 'Profile ID of admin who made change, NULL if self-service';
