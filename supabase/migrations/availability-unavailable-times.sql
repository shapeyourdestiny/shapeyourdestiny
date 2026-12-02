-- Migration: Convert availability from "available blocks" to "unavailable time ranges"
--
-- Old format (blocks):   {"Mon": ["morning", "midday"], "Tue": ["after_school"]}
-- New format (unavailable): {"Mon": "all_day"} or {"Tue": [{"start":"09:00","end":"13:00"}]}
--
-- The new model assumes instructors are AVAILABLE by default, and they mark times
-- they CAN'T work. This is more intuitive for instructors.
--
-- Time block reference (for conversion):
--   morning:      08:00 - 11:30
--   midday:       11:30 - 14:30
--   after_school: 14:30 - 18:00
--   Day range:    07:00 - 19:00
--
-- Idempotent: safe to run multiple times

-- Step 1: Add the new column if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'instructor_availability'
    AND column_name = 'unavailable'
  ) THEN
    ALTER TABLE instructor_availability
    ADD COLUMN unavailable JSONB NOT NULL DEFAULT '{}'::jsonb;

    COMMENT ON COLUMN instructor_availability.unavailable IS
      'JSONB object with unavailable time ranges. Keys are day abbreviations (Mon-Sat). '
      'Values are either "all_day" or an array of {start, end} objects with 24-hour HH:MM times. '
      'Example: {"Tue": [{"start":"09:00","end":"13:00"}], "Fri": "all_day"}';
  END IF;
END $$;

-- Step 2: Convert existing block data to unavailable ranges
-- Only run if we have data to convert and haven't already converted
DO $$
DECLARE
  r RECORD;
  new_unavailable JSONB;
  day_key TEXT;
  day_blocks JSONB;
  block_array TEXT[];
  unavailable_ranges JSONB;
  has_morning BOOLEAN;
  has_midday BOOLEAN;
  has_after_school BOOLEAN;
BEGIN
  -- Skip if no rows have blocks data
  IF NOT EXISTS (SELECT 1 FROM instructor_availability WHERE blocks != '{}'::jsonb) THEN
    RAISE NOTICE 'No block data to convert';
    RETURN;
  END IF;

  -- Process each instructor's availability
  FOR r IN SELECT profile_id, blocks FROM instructor_availability WHERE blocks != '{}'::jsonb LOOP
    new_unavailable := '{}'::jsonb;

    -- Process each day
    FOR day_key IN SELECT unnest(ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) LOOP
      day_blocks := r.blocks -> day_key;

      IF day_blocks IS NULL OR day_blocks = 'null'::jsonb THEN
        -- No availability set for this day = unavailable all day
        new_unavailable := new_unavailable || jsonb_build_object(day_key, 'all_day');
      ELSE
        -- Parse which blocks are available
        SELECT array_agg(value::text) INTO block_array
        FROM jsonb_array_elements_text(day_blocks);

        IF block_array IS NULL OR array_length(block_array, 1) = 0 THEN
          -- Empty array = unavailable all day
          new_unavailable := new_unavailable || jsonb_build_object(day_key, 'all_day');
        ELSE
          has_morning := 'morning' = ANY(block_array);
          has_midday := 'midday' = ANY(block_array);
          has_after_school := 'after_school' = ANY(block_array);

          -- Build unavailable ranges based on what's NOT available
          unavailable_ranges := '[]'::jsonb;

          IF NOT has_morning AND NOT has_midday AND NOT has_after_school THEN
            -- Nothing available = all day unavailable
            new_unavailable := new_unavailable || jsonb_build_object(day_key, 'all_day');
          ELSIF has_morning AND has_midday AND has_after_school THEN
            -- All blocks available = nothing unavailable (skip this day)
            NULL;
          ELSE
            -- Partial availability - build unavailable ranges
            -- Morning: 07:00-11:30, Midday: 11:30-14:30, After School: 14:30-19:00

            IF NOT has_morning THEN
              unavailable_ranges := unavailable_ranges || jsonb_build_array(
                jsonb_build_object('start', '07:00', 'end', '11:30')
              );
            END IF;

            IF NOT has_midday THEN
              unavailable_ranges := unavailable_ranges || jsonb_build_array(
                jsonb_build_object('start', '11:30', 'end', '14:30')
              );
            END IF;

            IF NOT has_after_school THEN
              unavailable_ranges := unavailable_ranges || jsonb_build_array(
                jsonb_build_object('start', '14:30', 'end', '19:00')
              );
            END IF;

            IF jsonb_array_length(unavailable_ranges) > 0 THEN
              new_unavailable := new_unavailable || jsonb_build_object(day_key, unavailable_ranges);
            END IF;
          END IF;
        END IF;
      END IF;
    END LOOP;

    -- Update the row with converted data
    UPDATE instructor_availability
    SET unavailable = new_unavailable
    WHERE profile_id = r.profile_id;

  END LOOP;

  RAISE NOTICE 'Converted % availability records', (SELECT COUNT(*) FROM instructor_availability WHERE blocks != '{}'::jsonb);
END $$;

-- Step 3: Update comments
COMMENT ON TABLE instructor_availability IS
  'Stores weekly unavailability for instructors. By default, instructors are available; '
  'this table stores when they CANNOT work.';
COMMENT ON COLUMN instructor_availability.blocks IS
  'DEPRECATED: Legacy format storing available time blocks. Use unavailable column instead.';
