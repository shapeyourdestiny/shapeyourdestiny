-- Draft Removals Extension
-- Extends assignment_drafts to support both assign and remove actions
-- Adds atomic apply/undo with state preservation

-- Add action column for assign vs remove
ALTER TABLE assignment_drafts
  ADD COLUMN IF NOT EXISTS action TEXT NOT NULL DEFAULT 'assign'
  CHECK (action IN ('assign', 'remove'));

-- Make profile_id nullable (null when action='remove')
ALTER TABLE assignment_drafts
  ALTER COLUMN profile_id DROP NOT NULL;

-- Add constraint: profile_id required for 'assign', null for 'remove'
ALTER TABLE assignment_drafts DROP CONSTRAINT IF EXISTS assignment_drafts_action_profile_check;
ALTER TABLE assignment_drafts
  ADD CONSTRAINT assignment_drafts_action_profile_check
  CHECK (
    (action = 'assign' AND profile_id IS NOT NULL) OR
    (action = 'remove' AND profile_id IS NULL)
  );

-- Add updated_at for "last changed" tracking
ALTER TABLE assignment_drafts
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Auto-update trigger for updated_at
CREATE OR REPLACE FUNCTION update_assignment_drafts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS assignment_drafts_updated_at_trigger ON assignment_drafts;
CREATE TRIGGER assignment_drafts_updated_at_trigger
  BEFORE UPDATE ON assignment_drafts
  FOR EACH ROW EXECUTE FUNCTION update_assignment_drafts_updated_at();

-- Store before state for proper undo
ALTER TABLE assignment_batches
  ADD COLUMN IF NOT EXISTS before_state JSONB DEFAULT '[]';

-- RPC: Atomic apply with state capture
-- Processes drafts and captures the before-state for each class/slot for undo
CREATE OR REPLACE FUNCTION apply_assignment_drafts(
  p_draft_ids UUID[],
  p_applied_by UUID
) RETURNS TABLE (batch_id UUID, applied_count INT, removed_count INT) AS $$
DECLARE
  v_batch_id UUID;
  v_before_state JSONB := '[]'::JSONB;
  v_applied_ids UUID[] := '{}';
  v_draft RECORD;
  v_existing RECORD;
  v_new_id UUID;
  v_applied INT := 0;
  v_removed INT := 0;
BEGIN
  -- Create batch record first
  INSERT INTO assignment_batches (applied_by, assignment_ids, before_state)
  VALUES (p_applied_by, '{}', '[]') RETURNING id INTO v_batch_id;

  -- Process each draft in order
  FOR v_draft IN
    SELECT * FROM assignment_drafts
    WHERE id = ANY(p_draft_ids)
    ORDER BY created_at
  LOOP
    -- Capture existing state for this slot
    SELECT id, profile_id INTO v_existing
    FROM class_assignments
    WHERE class_id = v_draft.class_id AND slot_type = v_draft.slot_type;

    -- Build before_state entry
    v_before_state := v_before_state || jsonb_build_object(
      'class_id', v_draft.class_id,
      'slot_type', v_draft.slot_type,
      'previous_profile_id', v_existing.profile_id,
      'previous_assignment_id', v_existing.id,
      'action', v_draft.action
    );

    IF v_draft.action = 'remove' THEN
      -- Remove the assignment
      DELETE FROM class_assignments
      WHERE class_id = v_draft.class_id AND slot_type = v_draft.slot_type;
      v_removed := v_removed + 1;
    ELSE
      -- Assign: insert or update
      INSERT INTO class_assignments (class_id, slot_type, profile_id)
      VALUES (v_draft.class_id, v_draft.slot_type, v_draft.profile_id)
      ON CONFLICT (class_id, slot_type) DO UPDATE SET profile_id = EXCLUDED.profile_id
      RETURNING id INTO v_new_id;

      v_applied_ids := array_append(v_applied_ids, v_new_id);
      v_applied := v_applied + 1;
    END IF;
  END LOOP;

  -- Update batch with final state
  UPDATE assignment_batches
  SET assignment_ids = v_applied_ids, before_state = v_before_state
  WHERE id = v_batch_id;

  -- Delete the processed drafts
  DELETE FROM assignment_drafts WHERE id = ANY(p_draft_ids);

  RETURN QUERY SELECT v_batch_id, v_applied, v_removed;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RPC: Undo with state restoration
-- Restores the exact state before the batch was applied
CREATE OR REPLACE FUNCTION undo_assignment_batch(p_batch_id UUID, p_undone_by UUID)
RETURNS TABLE (restored_count INT, removed_count INT) AS $$
DECLARE
  v_batch RECORD;
  v_item JSONB;
  v_restored INT := 0;
  v_removed INT := 0;
BEGIN
  -- Fetch the batch
  SELECT * INTO v_batch FROM assignment_batches WHERE id = p_batch_id;

  IF v_batch IS NULL THEN
    RAISE EXCEPTION 'Batch not found';
  END IF;

  IF v_batch.undone_at IS NOT NULL THEN
    RAISE EXCEPTION 'Already undone';
  END IF;

  -- Restore each slot to its previous state
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_batch.before_state)
  LOOP
    -- First, remove current assignment for this slot
    DELETE FROM class_assignments
    WHERE class_id = (v_item->>'class_id')::UUID
      AND slot_type = v_item->>'slot_type';
    v_removed := v_removed + 1;

    -- Then restore previous assignment if there was one
    IF v_item->>'previous_profile_id' IS NOT NULL THEN
      INSERT INTO class_assignments (class_id, slot_type, profile_id)
      VALUES (
        (v_item->>'class_id')::UUID,
        v_item->>'slot_type',
        (v_item->>'previous_profile_id')::UUID
      );
      v_restored := v_restored + 1;
    END IF;
  END LOOP;

  -- Mark batch as undone
  UPDATE assignment_batches
  SET undone_at = now(), undone_by = p_undone_by
  WHERE id = p_batch_id;

  RETURN QUERY SELECT v_restored, v_removed;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION apply_assignment_drafts(UUID[], UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION undo_assignment_batch(UUID, UUID) TO authenticated;
