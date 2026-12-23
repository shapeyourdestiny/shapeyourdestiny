-- Add additional note types for history logging
-- Types: attendance, classes, account, observations
-- This migration updates the type constraint

ALTER TABLE instructor_notes
  DROP CONSTRAINT IF EXISTS instructor_notes_type_check;

ALTER TABLE instructor_notes
  ADD CONSTRAINT instructor_notes_type_check
  CHECK (type IN (
    'review', 'pay', 'training', 'communication', 'behavior',
    'disciplinary', 'recognition', 'availability',
    'attendance', 'classes', 'account', 'observations'
  ));

-- Note: 'observations' is an alias for general admin notes
-- 'attendance' is for days out / subs
-- 'classes' is for assignment changes
-- 'account' is for invite/join/archive/restore events
