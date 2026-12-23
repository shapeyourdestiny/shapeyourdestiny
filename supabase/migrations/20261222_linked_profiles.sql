-- Linked Profiles
-- ===============
-- Allow two profiles to be linked as the same person (e.g., admin + instructor accounts).
-- This is for display and duplicate detection only - NOT for permissions or RLS.

-- Add linked_profile_id column
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS linked_profile_id uuid REFERENCES profiles(id);

-- Index for efficient lookups
CREATE INDEX IF NOT EXISTS idx_profiles_linked ON profiles(linked_profile_id)
  WHERE linked_profile_id IS NOT NULL;

-- Link Heather's two accounts (admin and instructor)
-- Look up by email via auth.users
DO $$
DECLARE
  admin_profile_id uuid;
  instructor_profile_id uuid;
BEGIN
  -- Find admin profile (heather@shapeyourdestiny.co)
  SELECT p.id INTO admin_profile_id
  FROM profiles p
  JOIN auth.users u ON (p.id = u.id OR p.user_id = u.id)
  WHERE u.email = 'heather@shapeyourdestiny.co'
  LIMIT 1;

  -- Find instructor profile (swearheather@gmail.com)
  SELECT p.id INTO instructor_profile_id
  FROM profiles p
  JOIN auth.users u ON (p.id = u.id OR p.user_id = u.id)
  WHERE u.email = 'swearheather@gmail.com'
  LIMIT 1;

  -- If both exist, link them (bidirectional)
  IF admin_profile_id IS NOT NULL AND instructor_profile_id IS NOT NULL THEN
    UPDATE profiles SET linked_profile_id = instructor_profile_id WHERE id = admin_profile_id;
    UPDATE profiles SET linked_profile_id = admin_profile_id WHERE id = instructor_profile_id;
    RAISE NOTICE 'Linked profiles: admin=% instructor=%', admin_profile_id, instructor_profile_id;
  ELSE
    RAISE WARNING 'Could not find both Heather profiles. Admin: %, Instructor: %', admin_profile_id, instructor_profile_id;
  END IF;
END $$;
