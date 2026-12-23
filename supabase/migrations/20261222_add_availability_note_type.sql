-- Add 'availability' type to instructor_notes for auto-generated availability change entries
-- This migration:
-- 1. Adds 'availability' to the allowed types
-- 2. Backfills existing availability history into instructor_notes

-- Step 1: Drop and recreate the type constraint to include 'availability'
ALTER TABLE instructor_notes
  DROP CONSTRAINT IF EXISTS instructor_notes_type_check;

ALTER TABLE instructor_notes
  ADD CONSTRAINT instructor_notes_type_check
  CHECK (type IN ('review', 'pay', 'training', 'communication', 'behavior', 'disciplinary', 'recognition', 'availability'));

-- Step 2: Backfill existing availability history into instructor_notes
-- Only insert entries that don't already exist (using changed_at as dedup key in details)
INSERT INTO instructor_notes (
  profile_id,
  type,
  title,
  note_date,
  body,
  details,
  created_at,
  created_by
)
SELECT
  h.profile_id,
  'availability'::text,
  'Availability change'::text,
  h.changed_at::date,
  NULL::text,
  jsonb_build_object(
    'before', h.before,
    'after', h.after,
    'changed_at', h.changed_at,
    'auto_generated', true
  ),
  h.changed_at,
  COALESCE(h.changed_by, h.profile_id) -- If self-service, use instructor as creator
FROM instructor_availability_history h
WHERE NOT EXISTS (
  SELECT 1 FROM instructor_notes n
  WHERE n.profile_id = h.profile_id
    AND n.type = 'availability'
    AND (n.details->>'changed_at')::timestamptz = h.changed_at
)
ORDER BY h.changed_at;

-- Note: Run this query after migration to see how many were backfilled:
-- SELECT COUNT(*) FROM instructor_notes WHERE type = 'availability' AND details->>'auto_generated' = 'true';
