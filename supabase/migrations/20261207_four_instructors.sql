-- Allow up to 4 instructors per class
-- ====================================
-- 1. Update CHECK constraints on class_assignments, session_changes, assignment_drafts
-- 2. Add instructors_needed column to classes
-- 3. Backfill instructors_needed based on current filled slots

-- ============================================================================
-- 1. Update class_assignments CHECK constraint
-- ============================================================================
-- Drop the old constraint and add new one allowing instructor_3 and instructor_4
ALTER TABLE class_assignments DROP CONSTRAINT IF EXISTS class_assignments_slot_type_check;
ALTER TABLE class_assignments ADD CONSTRAINT class_assignments_slot_type_check
  CHECK (slot_type IN ('instructor_1', 'instructor_2', 'instructor_3', 'instructor_4', 'admin_review'));

-- ============================================================================
-- 2. Update session_changes CHECK constraint
-- ============================================================================
ALTER TABLE session_changes DROP CONSTRAINT IF EXISTS session_changes_slot_type_check;
ALTER TABLE session_changes ADD CONSTRAINT session_changes_slot_type_check
  CHECK (slot_type IN ('instructor_1', 'instructor_2', 'instructor_3', 'instructor_4'));

-- ============================================================================
-- 3. Update assignment_drafts CHECK constraint
-- ============================================================================
ALTER TABLE assignment_drafts DROP CONSTRAINT IF EXISTS assignment_drafts_slot_type_check;
ALTER TABLE assignment_drafts ADD CONSTRAINT assignment_drafts_slot_type_check
  CHECK (slot_type IN ('instructor_1', 'instructor_2', 'instructor_3', 'instructor_4'));

-- ============================================================================
-- 4. Add instructors_needed column to classes
-- ============================================================================
ALTER TABLE classes ADD COLUMN IF NOT EXISTS instructors_needed SMALLINT NOT NULL DEFAULT 1
  CHECK (instructors_needed BETWEEN 1 AND 4);

-- ============================================================================
-- 5. Backfill instructors_needed based on current filled slots
-- ============================================================================
-- Set instructors_needed to the count of currently filled instructor slots (minimum 1)
UPDATE classes c
SET instructors_needed = GREATEST(1, (
  SELECT COUNT(*)
  FROM class_assignments ca
  WHERE ca.class_id = c.id
    AND ca.slot_type IN ('instructor_1', 'instructor_2')
));
