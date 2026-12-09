-- Per-weekday instructor assignments
-- ==================================
-- Allow different instructors on different days of the week for the same class.
-- For example: Jose teaches Tuesdays, Dan teaches Thursdays.

-- ============================================================================
-- 1. Add weekday column to class_assignments
-- ============================================================================
-- NULL means "every day this class runs" (backward compatible)
-- A value like 'Tue' means "only on Tuesdays"
ALTER TABLE class_assignments
ADD COLUMN IF NOT EXISTS weekday TEXT DEFAULT NULL
CHECK (weekday IS NULL OR weekday IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'));

-- ============================================================================
-- 2. Drop old unique constraint and add new one including weekday
-- ============================================================================
-- The old constraint was (class_id, slot_type)
-- The new constraint is (class_id, slot_type, weekday) with NULLS NOT DISTINCT
-- This allows one assignment per slot per day, while NULL weekday means all days

-- First drop the old constraint (try different possible names)
ALTER TABLE class_assignments DROP CONSTRAINT IF EXISTS class_assignments_class_id_slot_type_key;
ALTER TABLE class_assignments DROP CONSTRAINT IF EXISTS class_assignments_pkey;
ALTER TABLE class_assignments DROP CONSTRAINT IF EXISTS unique_class_slot;

-- Add new unique constraint
-- COALESCE weekday to empty string for uniqueness so NULL is treated as a specific value
CREATE UNIQUE INDEX IF NOT EXISTS class_assignments_class_slot_weekday_idx
ON class_assignments (class_id, slot_type, COALESCE(weekday, ''));

-- ============================================================================
-- 3. Add weekday column to assignment_drafts (for consistency)
-- ============================================================================
ALTER TABLE assignment_drafts
ADD COLUMN IF NOT EXISTS weekday TEXT DEFAULT NULL
CHECK (weekday IS NULL OR weekday IN ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'));

-- Drop old constraint and add new one
ALTER TABLE assignment_drafts DROP CONSTRAINT IF EXISTS assignment_drafts_class_id_slot_type_key;

CREATE UNIQUE INDEX IF NOT EXISTS assignment_drafts_class_slot_weekday_idx
ON assignment_drafts (class_id, slot_type, COALESCE(weekday, ''));

-- ============================================================================
-- 4. Comment explaining usage
-- ============================================================================
COMMENT ON COLUMN class_assignments.weekday IS
'Day of week this assignment applies to. NULL means all days the class runs. E.g., "Tue" means only Tuesdays.';

COMMENT ON COLUMN assignment_drafts.weekday IS
'Day of week this draft assignment applies to. NULL means all days the class runs.';
