-- Add tracking columns to invite_codes table
ALTER TABLE invite_codes
ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS canceled_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS canceled_by UUID REFERENCES profiles(id);

-- Create index for efficient status filtering
CREATE INDEX IF NOT EXISTS idx_invite_codes_status
ON invite_codes(used_by, canceled_at, expires_at);

-- Update existing used codes to have used_at set (best effort: use sent_at or created_at as fallback)
UPDATE invite_codes
SET used_at = COALESCE(sent_at, created_at)
WHERE used_by IS NOT NULL AND used_at IS NULL;
