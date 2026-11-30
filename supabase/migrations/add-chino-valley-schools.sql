-- Add any missing Chino Valley USD schools from the two soccer schedules.
-- Paste into the Supabase SQL Editor and run. Safe to run more than once:
-- it only adds schools that aren't there, and only fills in blank addresses.
-- It never deletes or renames anything.

-- STEP 1 (optional): preview. Run just this SELECT first to see what will happen.
WITH d AS (SELECT id, name FROM districts WHERE name ILIKE '%chino%'),
list(name, address) AS (VALUES
  ('Levi H. Dickey Elementary',     '2840 S. Parco Avenue, Ontario, CA 91761'),
  ('Edwin Rhodes Elementary',       '6655 Schaefer Avenue, Chino, CA 91710'),
  ('Liberty Elementary',            '2730 S. Bon View Avenue, Ontario, CA 91761'),
  ('Newman Elementary',             '2730 S. Bon View Avenue, Ontario, CA 91761'),
  ('Cal Aero Preserve Academy',     '15850 Main St., Chino, CA 91708'),
  ('Legacy Elementary',             '16450 E. Preserve Loop, Chino, CA 91708'),
  ('Butterfield Ranch Elementary',  '6350 Mystic Canyon Drive, Chino Hills, CA 91709'),
  ('Chaparral Elementary',          '4849 Bird Farm Road, Chino Hills, CA 91709'),
  ('Glenmeade Elementary',          '15000 Whirlaway Lane, Chino Hills, CA 91709'),
  ('Country Springs Elementary',    '14145 Village Center Drive, Chino Hills, CA 91709'),
  ('Eagle Canyon Elementary',       '13435 Eagle Canyon Drive, Chino Hills, CA 91709'),
  ('E. J. Marshall Elementary',     '12045 Telephone Avenue, Chino, CA 91710'),
  ('Cattle Elementary',             '13590 Cypress Ave, Chino, CA 91710'),
  ('Cortez Elementary',             '12750 Carissa Ave, Chino, CA 91710'),
  ('Borba Elementary',              '4980 Riverside Dr, Chino, CA 91710'),
  ('Dickson Elementary',            '3930 Pamela Dr, Chino, CA 91710'),
  ('Oak Ridge Elementary',          '15452 Valle Vista Dr, Chino Hills, CA 91709'),
  ('Wickman Elementary',            '16250 Pinehurst Dr, Chino Hills, CA 91709'),
  ('Ramona Junior High School',     '4575 Walnut Ave, Chino, CA 91710')
)
SELECT (SELECT string_agg(name, ', ') FROM d) AS district_found,
       l.name AS school,
       CASE WHEN s.id IS NULL THEN 'WILL ADD'
            WHEN s.address IS NULL OR s.address = '' THEN 'exists, will add address'
            ELSE 'already there' END AS what_happens,
       s.name AS current_name
FROM list l
LEFT JOIN schools s
  ON s.district_id IN (SELECT id FROM d)
 AND regexp_replace(lower(s.name), '[^a-z]|elementary|school|junior|high|jr', '', 'g')
   = regexp_replace(lower(l.name), '[^a-z]|elementary|school|junior|high|jr', '', 'g')
ORDER BY what_happens DESC, l.name;


-- STEP 2: add them. Run this block.
DO $$
DECLARE
  dist_id UUID;
  dist_count INT;
  added INT;
  filled INT;
BEGIN
  SELECT count(*) INTO dist_count FROM districts WHERE name ILIKE '%chino%';
  IF dist_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly 1 district with "chino" in its name, found %. Fix the name match and run again.', dist_count;
  END IF;
  SELECT id INTO dist_id FROM districts WHERE name ILIKE '%chino%';

  CREATE TEMP TABLE _list(name TEXT, address TEXT) ON COMMIT DROP;
  INSERT INTO _list VALUES
    ('Levi H. Dickey Elementary',     '2840 S. Parco Avenue, Ontario, CA 91761'),
    ('Edwin Rhodes Elementary',       '6655 Schaefer Avenue, Chino, CA 91710'),
    ('Liberty Elementary',            '2730 S. Bon View Avenue, Ontario, CA 91761'),
    ('Newman Elementary',             '2730 S. Bon View Avenue, Ontario, CA 91761'),
    ('Cal Aero Preserve Academy',     '15850 Main St., Chino, CA 91708'),
    ('Legacy Elementary',             '16450 E. Preserve Loop, Chino, CA 91708'),
    ('Butterfield Ranch Elementary',  '6350 Mystic Canyon Drive, Chino Hills, CA 91709'),
    ('Chaparral Elementary',          '4849 Bird Farm Road, Chino Hills, CA 91709'),
    ('Glenmeade Elementary',          '15000 Whirlaway Lane, Chino Hills, CA 91709'),
    ('Country Springs Elementary',    '14145 Village Center Drive, Chino Hills, CA 91709'),
    ('Eagle Canyon Elementary',       '13435 Eagle Canyon Drive, Chino Hills, CA 91709'),
    ('E. J. Marshall Elementary',     '12045 Telephone Avenue, Chino, CA 91710'),
    ('Cattle Elementary',             '13590 Cypress Ave, Chino, CA 91710'),
    ('Cortez Elementary',             '12750 Carissa Ave, Chino, CA 91710'),
    ('Borba Elementary',              '4980 Riverside Dr, Chino, CA 91710'),
    ('Dickson Elementary',            '3930 Pamela Dr, Chino, CA 91710'),
    ('Oak Ridge Elementary',          '15452 Valle Vista Dr, Chino Hills, CA 91709'),
    ('Wickman Elementary',            '16250 Pinehurst Dr, Chino Hills, CA 91709'),
    ('Ramona Junior High School',     '4575 Walnut Ave, Chino, CA 91710');

  -- fill blank addresses on schools that already exist
  UPDATE schools s SET address = l.address
  FROM _list l
  WHERE s.district_id = dist_id
    AND (s.address IS NULL OR s.address = '')
    AND regexp_replace(lower(s.name), '[^a-z]|elementary|school|junior|high|jr', '', 'g')
      = regexp_replace(lower(l.name), '[^a-z]|elementary|school|junior|high|jr', '', 'g');
  GET DIAGNOSTICS filled = ROW_COUNT;

  -- add the missing ones
  INSERT INTO schools (district_id, name, address)
  SELECT dist_id, l.name, l.address
  FROM _list l
  WHERE NOT EXISTS (
    SELECT 1 FROM schools s
    WHERE s.district_id = dist_id
      AND regexp_replace(lower(s.name), '[^a-z]|elementary|school|junior|high|jr', '', 'g')
        = regexp_replace(lower(l.name), '[^a-z]|elementary|school|junior|high|jr', '', 'g')
  );
  GET DIAGNOSTICS added = ROW_COUNT;

  RAISE NOTICE 'Added % schools, filled % addresses.', added, filled;
END $$;
