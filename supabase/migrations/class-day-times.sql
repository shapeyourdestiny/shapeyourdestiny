-- Per-Day Class Times
-- ====================
-- Allows classes to have different start/end times on different days.
-- For example, a class could run Tuesday 12:00-2:00 PM and Thursday 3:30-5:30 PM.

-- Per-day times (optional). NULL = every day uses classes.time/end_time
-- Shape: {"Tue": {"time": "12:00pm", "end_time": "2:00pm"}, "Thu": {"time": "3:30pm", "end_time": "5:30pm"}}
ALTER TABLE classes ADD COLUMN IF NOT EXISTS day_times JSONB;

-- Time change tracking table
-- Records when class times are changed, for notification purposes
CREATE TABLE IF NOT EXISTS class_time_changes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  change_id UUID NOT NULL DEFAULT gen_random_uuid(),
  old_times JSONB NOT NULL,  -- {time, end_time, day_times}
  new_times JSONB NOT NULL,  -- {time, end_time, day_times}
  effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT now(),
  created_by UUID REFERENCES profiles(id)
);

CREATE INDEX IF NOT EXISTS idx_class_time_changes_class_id ON class_time_changes(class_id);
CREATE INDEX IF NOT EXISTS idx_class_time_changes_change_id ON class_time_changes(change_id);

-- Instructor acknowledgments for time changes
-- Tracks who has been notified and who has acknowledged
CREATE TABLE IF NOT EXISTS class_time_change_acks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  change_id UUID NOT NULL,
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  acknowledged_at TIMESTAMPTZ,
  notified_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(class_id, change_id, profile_id)
);

CREATE INDEX IF NOT EXISTS idx_class_time_change_acks_profile_id ON class_time_change_acks(profile_id);
CREATE INDEX IF NOT EXISTS idx_class_time_change_acks_class_change ON class_time_change_acks(class_id, change_id);

-- RLS policies
ALTER TABLE class_time_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE class_time_change_acks ENABLE ROW LEVEL SECURITY;

-- Admins can read/write all time changes
CREATE POLICY "Admins can manage time changes" ON class_time_changes
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- Instructors can read time changes for their assigned classes
CREATE POLICY "Instructors can read time changes for their classes" ON class_time_changes
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM class_assignments
      WHERE class_assignments.class_id = class_time_changes.class_id
      AND class_assignments.profile_id = auth.uid()
    )
  );

-- Instructors can read their own acks
CREATE POLICY "Instructors can read own acks" ON class_time_change_acks
  FOR SELECT USING (profile_id = auth.uid());

-- Instructors can update their own acks (to acknowledge)
CREATE POLICY "Instructors can update own acks" ON class_time_change_acks
  FOR UPDATE USING (profile_id = auth.uid());

-- Admins can read all acks
CREATE POLICY "Admins can read all acks" ON class_time_change_acks
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- Admins can insert acks (when creating notifications)
CREATE POLICY "Admins can insert acks" ON class_time_change_acks
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );
