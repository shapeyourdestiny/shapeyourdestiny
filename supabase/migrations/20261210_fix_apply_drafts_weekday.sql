-- Fix apply_assignment_drafts to work with per-weekday unique constraint
-- ========================================================================
-- The unique constraint on class_assignments is now (class_id, slot_type, COALESCE(weekday, ''))
-- so the ON CONFLICT clause must match this.

-- First, ensure we have a proper unique index that ON CONFLICT can reference
-- Drop and recreate to ensure it's correct
DROP INDEX IF EXISTS class_assignments_class_slot_weekday_idx;
CREATE UNIQUE INDEX class_assignments_class_slot_weekday_idx
ON class_assignments (class_id, slot_type, COALESCE(weekday, ''));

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
    -- Capture existing state for this slot (now including weekday)
    SELECT id, profile_id INTO v_existing
    FROM class_assignments
    WHERE class_id = v_draft.class_id
      AND slot_type = v_draft.slot_type
      AND COALESCE(weekday, '') = COALESCE(v_draft.weekday, '');

    -- Build before_state entry (now including weekday)
    v_before_state := v_before_state || jsonb_build_object(
      'class_id', v_draft.class_id,
      'slot_type', v_draft.slot_type,
      'weekday', v_draft.weekday,
      'previous_profile_id', v_existing.profile_id,
      'previous_assignment_id', v_existing.id,
      'action', v_draft.action
    );

    IF v_draft.action = 'remove' THEN
      -- Remove the assignment (now including weekday)
      DELETE FROM class_assignments
      WHERE class_id = v_draft.class_id
        AND slot_type = v_draft.slot_type
        AND COALESCE(weekday, '') = COALESCE(v_draft.weekday, '');
      v_removed := v_removed + 1;
    ELSE
      -- Assign: insert or update using the named unique index
      INSERT INTO class_assignments (class_id, slot_type, profile_id, weekday)
      VALUES (v_draft.class_id, v_draft.slot_type, v_draft.profile_id, v_draft.weekday)
      ON CONFLICT (class_id, slot_type, COALESCE(weekday, ''))
      DO UPDATE SET profile_id = EXCLUDED.profile_id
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

-- Also fix undo_assignment_batch to handle weekday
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
    -- First, remove current assignment for this slot (including weekday)
    DELETE FROM class_assignments
    WHERE class_id = (v_item->>'class_id')::UUID
      AND slot_type = v_item->>'slot_type'
      AND COALESCE(weekday, '') = COALESCE(v_item->>'weekday', '');
    v_removed := v_removed + 1;

    -- Then restore previous assignment if there was one
    IF v_item->>'previous_profile_id' IS NOT NULL THEN
      INSERT INTO class_assignments (class_id, slot_type, profile_id, weekday)
      VALUES (
        (v_item->>'class_id')::UUID,
        v_item->>'slot_type',
        (v_item->>'previous_profile_id')::UUID,
        NULLIF(v_item->>'weekday', '')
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

-- Grant execute permissions (re-grant to ensure they exist)
GRANT EXECUTE ON FUNCTION apply_assignment_drafts(UUID[], UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION undo_assignment_batch(UUID, UUID) TO authenticated;
