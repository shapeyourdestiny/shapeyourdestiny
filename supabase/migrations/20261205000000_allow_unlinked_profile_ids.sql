-- =============================================================================
-- MIGRATION: Allow Unlinked Profile IDs
-- =============================================================================
-- The profiles.id column currently has a foreign key constraint to auth.users.id
-- This prevents creating "unlinked" profiles (profiles created before sign-up).
--
-- Now that we have user_id column for the actual auth link, we can safely
-- drop the constraint on id. This allows profiles to be created with any UUID
-- and linked to auth users later via the user_id column.
-- =============================================================================

-- Drop the foreign key constraint on profiles.id
-- This allows creating profiles with any UUID, not just auth.users.id
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;

-- =============================================================================
-- NOTES
-- =============================================================================
-- After this migration:
-- - profiles.id can be any UUID (not tied to auth.users)
-- - profiles.user_id links to auth.users.id (nullable, set when user signs up)
-- - Existing profiles keep their current id values
-- =============================================================================
