-- =============================================================================
-- Instructor Program Rates
-- =============================================================================
-- Per-program pay rates for instructors. Replaces the single rate_per_class
-- from instructor_pay_rates with program-specific rates.
--
-- Rate lookup for a session:
-- 1. Newest instructor_program_rates row for profile+program with effective_date <= session date
-- 2. Fall back to pay notes (details.rate_to with effective_date)
-- 3. Fall back to instructor_pay_rates.rate_per_class
-- =============================================================================

CREATE TABLE IF NOT EXISTS instructor_program_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  program text NOT NULL,  -- Key from lib/programs.js or 'training'
  rate numeric(8,2) NOT NULL,
  unit text NOT NULL DEFAULT 'class' CHECK (unit IN ('class', 'hour')),
  effective_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES profiles(id)
);

-- Index for efficient rate lookups
CREATE INDEX IF NOT EXISTS idx_instructor_program_rates_lookup
  ON instructor_program_rates(profile_id, program, effective_date DESC);

-- Enable RLS
ALTER TABLE instructor_program_rates ENABLE ROW LEVEL SECURITY;

-- Admin-only policies matching instructor_pay_rates
DROP POLICY IF EXISTS "Admins can read program rates" ON instructor_program_rates;
DROP POLICY IF EXISTS "Admins can insert program rates" ON instructor_program_rates;
DROP POLICY IF EXISTS "Admins can update program rates" ON instructor_program_rates;
DROP POLICY IF EXISTS "Admins can delete program rates" ON instructor_program_rates;

CREATE POLICY "Admins can read program rates" ON instructor_program_rates
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE (p.user_id = auth.uid() OR p.id = auth.uid())
      AND p.role = 'admin'
    )
  );

CREATE POLICY "Admins can insert program rates" ON instructor_program_rates
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE (p.user_id = auth.uid() OR p.id = auth.uid())
      AND p.role = 'admin'
    )
  );

CREATE POLICY "Admins can update program rates" ON instructor_program_rates
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE (p.user_id = auth.uid() OR p.id = auth.uid())
      AND p.role = 'admin'
    )
  );

CREATE POLICY "Admins can delete program rates" ON instructor_program_rates
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE (p.user_id = auth.uid() OR p.id = auth.uid())
      AND p.role = 'admin'
    )
  );

-- =============================================================================
-- Done! Note about keeping instructor_pay_rates:
-- The existing instructor_pay_rates table is kept as a fallback for instructors
-- without program-specific rates. It can be deprecated in the future once all
-- instructors have program rates set.
-- =============================================================================
