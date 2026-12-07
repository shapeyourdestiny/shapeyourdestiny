-- Safe class deletion: add archived_at column and fix FK constraints
-- Migration: 20261205_safe_class_delete

-- Add archived_at column to classes for soft-delete/archive functionality
ALTER TABLE classes ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

-- Add index for archived classes (to filter them out efficiently)
CREATE INDEX IF NOT EXISTS idx_classes_archived ON classes(archived_at) WHERE archived_at IS NOT NULL;

-- Fix session_reviews foreign key: explicitly restrict deletion
-- Drop existing FK and re-add with ON DELETE RESTRICT
-- This prevents deleting classes that have session reviews (would lose instructor feedback)
DO $$
BEGIN
  -- Check if the constraint exists before trying to drop it
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'session_reviews_class_id_fkey'
    AND table_name = 'session_reviews'
  ) THEN
    ALTER TABLE session_reviews DROP CONSTRAINT session_reviews_class_id_fkey;
  END IF;
END $$;

ALTER TABLE session_reviews ADD CONSTRAINT session_reviews_class_id_fkey
  FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE RESTRICT;

-- Add comment explaining the archive pattern
COMMENT ON COLUMN classes.archived_at IS 'When set, class is hidden from current views but preserved for payroll/history. Set to timestamp when archived, NULL when active.';
