-- Assignment Drafts Table
-- Stores draft instructor assignments before they are applied

CREATE TABLE assignment_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  slot_type TEXT NOT NULL CHECK (slot_type IN ('instructor_1', 'instructor_2')),
  profile_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (class_id, slot_type)
);

-- Index for efficient lookups
CREATE INDEX idx_assignment_drafts_class_id ON assignment_drafts(class_id);
CREATE INDEX idx_assignment_drafts_profile_id ON assignment_drafts(profile_id);

-- RLS: admins only
ALTER TABLE assignment_drafts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage drafts" ON assignment_drafts
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
  );

-- Assignment batches table for undo functionality
CREATE TABLE assignment_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  applied_by UUID REFERENCES profiles(id),
  applied_at TIMESTAMPTZ DEFAULT now(),
  assignment_ids UUID[] NOT NULL,
  undone_at TIMESTAMPTZ,
  undone_by UUID REFERENCES profiles(id)
);

-- RLS for batches
ALTER TABLE assignment_batches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage batches" ON assignment_batches
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
  );
