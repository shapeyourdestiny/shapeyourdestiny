-- Migration: Convert availability to "hours you can teach" model
--
-- New format (hours): {"Mon": [{"start":"06:45","end":"17:30"}], "Tue": [{"start":"13:00","end":"17:30"}]}
-- A day that is missing = not available that day.
--
-- Sources converted:
--   - blocks: each picked block becomes a range (adjacent blocks merge)
--   - unavailable: the window (6:45-17:30) minus those ranges
--
-- Times are stored as 24-hour HH:MM.
-- Idempotent: safe to run multiple times

-- Step 1: Add the hours column if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'instructor_availability'
    AND column_name = 'hours'
  ) THEN
    ALTER TABLE instructor_availability
    ADD COLUMN hours JSONB NOT NULL DEFAULT '{}'::jsonb;

    COMMENT ON COLUMN instructor_availability.hours IS
      'JSONB object with available time ranges per day. Keys are day abbreviations (Mon-Sat). '
      'Values are arrays of {start, end} objects with 24-hour HH:MM times. '
      'A missing day means not available that day. '
      'Example: {"Mon": [{"start":"06:45","end":"17:30"}], "Tue": [{"start":"13:00","end":"17:30"}]}';
  END IF;
END $$;

-- Step 2: Convert existing data to hours format
DO $$
DECLARE
  r RECORD;
  new_hours JSONB;
  day_key TEXT;
  converted_blocks INT := 0;
  converted_unavailable INT := 0;
  -- Window: 6:45 AM to 5:30 PM
  window_start INT := 405;  -- 6:45 = 6*60+45
  window_end INT := 1050;   -- 17:30 = 17*60+30
  -- Block times (in minutes from midnight)
  morning_start INT := 480;    -- 8:00
  morning_end INT := 690;      -- 11:30
  midday_start INT := 690;     -- 11:30
  midday_end INT := 870;       -- 14:30
  afternoon_start INT := 870;  -- 14:30
  afternoon_end INT := 1080;   -- 18:00 (clipped to window)
BEGIN
  -- Process rows that have blocks data but no hours yet
  FOR r IN
    SELECT profile_id, blocks, unavailable
    FROM instructor_availability
    WHERE (blocks IS NOT NULL AND blocks != '{}'::jsonb)
      AND (hours IS NULL OR hours = '{}'::jsonb)
  LOOP
    new_hours := '{}'::jsonb;

    -- Convert blocks to hours
    FOR day_key IN SELECT unnest(ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) LOOP
      DECLARE
        day_blocks JSONB := r.blocks -> day_key;
        block_array TEXT[];
        has_morning BOOLEAN := false;
        has_midday BOOLEAN := false;
        has_afternoon BOOLEAN := false;
        ranges JSONB := '[]'::jsonb;
        range_start INT := NULL;
        range_end INT := NULL;
      BEGIN
        IF day_blocks IS NOT NULL AND day_blocks != 'null'::jsonb THEN
          SELECT array_agg(value::text) INTO block_array
          FROM jsonb_array_elements_text(day_blocks);

          IF block_array IS NOT NULL AND array_length(block_array, 1) > 0 THEN
            has_morning := 'morning' = ANY(block_array);
            has_midday := 'midday' = ANY(block_array);
            has_afternoon := 'after_school' = ANY(block_array);

            -- Build merged ranges
            IF has_morning THEN
              range_start := morning_start;
              range_end := morning_end;
            END IF;

            IF has_midday THEN
              IF range_start IS NULL THEN
                range_start := midday_start;
                range_end := midday_end;
              ELSIF range_end = midday_start THEN
                -- Adjacent, merge
                range_end := midday_end;
              ELSE
                -- Gap, save current range and start new
                ranges := ranges || jsonb_build_array(jsonb_build_object(
                  'start', lpad((range_start / 60)::text, 2, '0') || ':' || lpad((range_start % 60)::text, 2, '0'),
                  'end', lpad((range_end / 60)::text, 2, '0') || ':' || lpad((range_end % 60)::text, 2, '0')
                ));
                range_start := midday_start;
                range_end := midday_end;
              END IF;
            END IF;

            IF has_afternoon THEN
              IF range_start IS NULL THEN
                range_start := afternoon_start;
                range_end := LEAST(afternoon_end, window_end);
              ELSIF range_end = afternoon_start THEN
                -- Adjacent, merge
                range_end := LEAST(afternoon_end, window_end);
              ELSE
                -- Gap, save current range and start new
                ranges := ranges || jsonb_build_array(jsonb_build_object(
                  'start', lpad((range_start / 60)::text, 2, '0') || ':' || lpad((range_start % 60)::text, 2, '0'),
                  'end', lpad((range_end / 60)::text, 2, '0') || ':' || lpad((range_end % 60)::text, 2, '0')
                ));
                range_start := afternoon_start;
                range_end := LEAST(afternoon_end, window_end);
              END IF;
            END IF;

            -- Save final range
            IF range_start IS NOT NULL THEN
              ranges := ranges || jsonb_build_array(jsonb_build_object(
                'start', lpad((range_start / 60)::text, 2, '0') || ':' || lpad((range_start % 60)::text, 2, '0'),
                'end', lpad((range_end / 60)::text, 2, '0') || ':' || lpad((range_end % 60)::text, 2, '0')
              ));
            END IF;

            IF jsonb_array_length(ranges) > 0 THEN
              new_hours := new_hours || jsonb_build_object(day_key, ranges);
            END IF;
          END IF;
        END IF;
      END;
    END LOOP;

    IF new_hours != '{}'::jsonb THEN
      UPDATE instructor_availability SET hours = new_hours WHERE profile_id = r.profile_id;
      converted_blocks := converted_blocks + 1;
    END IF;
  END LOOP;

  -- Process rows that have unavailable data but no hours yet
  FOR r IN
    SELECT profile_id, unavailable
    FROM instructor_availability
    WHERE (unavailable IS NOT NULL AND unavailable != '{}'::jsonb)
      AND (hours IS NULL OR hours = '{}'::jsonb)
  LOOP
    new_hours := '{}'::jsonb;

    FOR day_key IN SELECT unnest(ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']) LOOP
      DECLARE
        day_unavail JSONB := r.unavailable -> day_key;
        ranges JSONB := '[]'::jsonb;
        unavail_ranges JSONB;
        i INT;
        prev_end INT := window_start;
        curr_start INT;
        curr_end INT;
      BEGIN
        IF day_unavail IS NULL THEN
          -- No unavailable data = available all day
          ranges := jsonb_build_array(jsonb_build_object(
            'start', '06:45',
            'end', '17:30'
          ));
        ELSIF day_unavail = '"all_day"'::jsonb OR day_unavail::text = '"all_day"' THEN
          -- All day unavailable = not available (skip this day)
          NULL;
        ELSIF jsonb_typeof(day_unavail) = 'array' THEN
          -- Calculate available times as window minus unavailable ranges
          unavail_ranges := day_unavail;

          -- Sort unavailable ranges by start time (simple approach: iterate in order)
          FOR i IN 0..jsonb_array_length(unavail_ranges) - 1 LOOP
            curr_start := (
              CAST(split_part((unavail_ranges -> i ->> 'start'), ':', 1) AS INT) * 60 +
              CAST(split_part((unavail_ranges -> i ->> 'start'), ':', 2) AS INT)
            );
            curr_end := (
              CAST(split_part((unavail_ranges -> i ->> 'end'), ':', 1) AS INT) * 60 +
              CAST(split_part((unavail_ranges -> i ->> 'end'), ':', 2) AS INT)
            );

            -- If there's a gap before this unavailable period, it's available
            IF curr_start > prev_end THEN
              ranges := ranges || jsonb_build_array(jsonb_build_object(
                'start', lpad((prev_end / 60)::text, 2, '0') || ':' || lpad((prev_end % 60)::text, 2, '0'),
                'end', lpad((curr_start / 60)::text, 2, '0') || ':' || lpad((curr_start % 60)::text, 2, '0')
              ));
            END IF;
            prev_end := GREATEST(prev_end, curr_end);
          END LOOP;

          -- If there's time after the last unavailable period
          IF prev_end < window_end THEN
            ranges := ranges || jsonb_build_array(jsonb_build_object(
              'start', lpad((prev_end / 60)::text, 2, '0') || ':' || lpad((prev_end % 60)::text, 2, '0'),
              'end', '17:30'
            ));
          END IF;
        ELSE
          -- Unknown format, treat as available all day
          ranges := jsonb_build_array(jsonb_build_object(
            'start', '06:45',
            'end', '17:30'
          ));
        END IF;

        IF jsonb_array_length(ranges) > 0 THEN
          new_hours := new_hours || jsonb_build_object(day_key, ranges);
        END IF;
      END;
    END LOOP;

    IF new_hours != '{}'::jsonb THEN
      UPDATE instructor_availability SET hours = new_hours WHERE profile_id = r.profile_id;
      converted_unavailable := converted_unavailable + 1;
    END IF;
  END LOOP;

  RAISE NOTICE 'Converted % rows from blocks, % rows from unavailable', converted_blocks, converted_unavailable;
END $$;

-- Step 3: Update comments
COMMENT ON TABLE instructor_availability IS
  'Stores weekly availability for instructors. The hours column contains when they CAN teach. '
  'A missing day means they are not available that day.';
COMMENT ON COLUMN instructor_availability.blocks IS
  'DEPRECATED: Legacy format storing available time blocks. Use hours column instead.';
COMMENT ON COLUMN instructor_availability.unavailable IS
  'DEPRECATED: Legacy format storing unavailable time ranges. Use hours column instead.';
