-- Add Softball program
-- =====================
-- Update CHECK constraints on classes.program and program_off_days.program
-- to include 'softball' alongside 'wellness' and 'soccer'

-- ============================================================================
-- 1. Update classes.program CHECK constraint
-- ============================================================================
-- Drop the existing constraint (auto-generated name from inline CHECK)
ALTER TABLE classes DROP CONSTRAINT IF EXISTS classes_program_check;
ALTER TABLE classes ADD CONSTRAINT classes_program_check
  CHECK (program IN ('wellness', 'soccer', 'softball'));

-- ============================================================================
-- 2. Update program_off_days.program CHECK constraint
-- ============================================================================
ALTER TABLE program_off_days DROP CONSTRAINT IF EXISTS program_off_days_program_check;
ALTER TABLE program_off_days ADD CONSTRAINT program_off_days_program_check
  CHECK (program IN ('wellness', 'soccer', 'softball'));
