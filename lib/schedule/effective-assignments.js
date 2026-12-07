/**
 * Effective Assignments Helper
 *
 * Merges confirmed assignments with draft assignments to get the "effective" state
 * of class assignments. This allows the UI to show what the schedule would look like
 * if all drafts were applied.
 */

import { slotsForClass } from "./slots.js";

/**
 * Slot state types:
 * - 'confirmed': Has a confirmed assignment, no draft changes
 * - 'draft-new': Empty slot with a draft assignment (adding new)
 * - 'draft-replace': Has confirmed, but draft replaces with different person
 * - 'draft-remove': Has confirmed, but draft removes the person
 * - 'empty': No assignment and no draft
 *
 * @typedef {Object} SlotState
 * @property {string|null} profileId - Current effective profile ID (null if empty/removing)
 * @property {Object|null} profile - Profile object { id, full_name, color }
 * @property {'confirmed'|'draft-new'|'draft-replace'|'draft-remove'|'empty'} status
 * @property {string|null} draftId - Draft ID if there's a draft for this slot
 * @property {string|null} previousProfileId - Profile ID being replaced (for draft-replace/remove)
 * @property {Object|null} previousProfile - Previous profile object (for draft-replace/remove)
 * @property {string|null} createdBy - Who created the draft
 * @property {string|null} updatedAt - When the draft was last updated
 */

/**
 * Get effective assignments for all classes by merging confirmed assignments with drafts.
 *
 * @param {Array} classes - Array of class objects with assignments
 * @param {Array} drafts - Array of draft objects from assignment_drafts table
 * @returns {Map<string, { instructor_1: SlotState, instructor_2: SlotState }>}
 */
export function getEffectiveAssignments(classes, drafts) {
  const result = new Map();

  // Build draft lookup by class_id + slot_type
  const draftMap = new Map();
  for (const draft of drafts) {
    const key = `${draft.class_id}:${draft.slot_type}`;
    draftMap.set(key, draft);
  }

  for (const cls of classes) {
    const classState = {};
    const slots = slotsForClass(cls);
    for (const slot of slots) {
      classState[slot] = buildSlotState(cls, slot, draftMap);
    }
    result.set(cls.id, classState);
  }

  return result;
}

/**
 * Build slot state for a single slot.
 */
function buildSlotState(cls, slotType, draftMap) {
  // Find confirmed assignment for this slot
  const confirmed = cls.assignments?.find((a) => a.slotType === slotType || a.slot_type === slotType);
  const confirmedProfile = confirmed?.profile || confirmed?.profiles || null;
  const confirmedProfileId = confirmedProfile?.id || null;

  // Find draft for this slot
  const draftKey = `${cls.id}:${slotType}`;
  const draft = draftMap.get(draftKey);

  // No draft case
  if (!draft) {
    if (confirmedProfileId) {
      return {
        profileId: confirmedProfileId,
        profile: confirmedProfile,
        status: "confirmed",
        draftId: null,
        previousProfileId: null,
        previousProfile: null,
        createdBy: null,
        updatedAt: null,
      };
    }
    return {
      profileId: null,
      profile: null,
      status: "empty",
      draftId: null,
      previousProfileId: null,
      previousProfile: null,
      createdBy: null,
      updatedAt: null,
    };
  }

  // Draft exists - determine status
  const draftAction = draft.action || "assign";
  const draftProfileId = draft.profile_id;
  const draftProfile = draft.profile || null;

  if (draftAction === "remove") {
    // Removing someone
    return {
      profileId: null, // Will be empty after apply
      profile: null,
      status: "draft-remove",
      draftId: draft.id,
      previousProfileId: confirmedProfileId,
      previousProfile: confirmedProfile,
      createdBy: draft.created_by,
      updatedAt: draft.updated_at,
    };
  }

  // Assign action
  if (confirmedProfileId && confirmedProfileId !== draftProfileId) {
    // Replacing someone
    return {
      profileId: draftProfileId,
      profile: draftProfile,
      status: "draft-replace",
      draftId: draft.id,
      previousProfileId: confirmedProfileId,
      previousProfile: confirmedProfile,
      createdBy: draft.created_by,
      updatedAt: draft.updated_at,
    };
  }

  if (!confirmedProfileId) {
    // Adding to empty slot
    return {
      profileId: draftProfileId,
      profile: draftProfile,
      status: "draft-new",
      draftId: draft.id,
      previousProfileId: null,
      previousProfile: null,
      createdBy: draft.created_by,
      updatedAt: draft.updated_at,
    };
  }

  // Draft assigns same person as confirmed (redundant but possible)
  return {
    profileId: confirmedProfileId,
    profile: confirmedProfile,
    status: "confirmed",
    draftId: draft.id,
    previousProfileId: null,
    previousProfile: null,
    createdBy: draft.created_by,
    updatedAt: draft.updated_at,
  };
}

/**
 * Check if a class is currently running (has started but not ended).
 *
 * @param {Object} cls - Class object with start_date and end_date
 * @param {string} today - Today's date in YYYY-MM-DD format
 * @returns {boolean}
 */
export function isClassRunning(cls, today) {
  if (!cls.start_date) return false;

  const startDate = cls.start_date;
  const endDate = cls.end_date;

  // Class hasn't started yet
  if (startDate > today) return false;

  // Class has started
  if (endDate) {
    // Has explicit end date
    return endDate >= today;
  }

  // No end date - assume still running if started within reasonable time
  // (This is a fallback; classes should have computed end dates)
  return true;
}

/**
 * Group drafts by instructor for the send modal.
 *
 * @param {Array} drafts - Array of draft objects
 * @param {Object} classMap - Map of class_id to class object
 * @returns {Map<string, { profile: Object, drafts: Array, addedCount: number, removedCount: number }>}
 */
export function groupDraftsByInstructor(drafts, classMap) {
  const result = new Map();

  for (const draft of drafts) {
    const cls = classMap[draft.class_id];
    if (!cls) continue;

    const action = draft.action || "assign";

    if (action === "assign" && draft.profile_id) {
      // This instructor is being assigned
      const profileId = draft.profile_id;
      if (!result.has(profileId)) {
        result.set(profileId, {
          profile: draft.profile,
          drafts: [],
          addedCount: 0,
          removedCount: 0,
        });
      }
      const entry = result.get(profileId);
      entry.drafts.push({ ...draft, cls, type: "added" });
      entry.addedCount++;
    }

    // For replacements, also track the person being removed
    if (action === "assign") {
      // Check if there's a confirmed assignment being replaced
      const confirmed = cls.assignments?.find(
        (a) => (a.slotType === draft.slot_type || a.slot_type === draft.slot_type) &&
               a.profile?.id !== draft.profile_id
      );
      if (confirmed?.profile?.id) {
        const removedProfileId = confirmed.profile.id;
        if (!result.has(removedProfileId)) {
          result.set(removedProfileId, {
            profile: confirmed.profile,
            drafts: [],
            addedCount: 0,
            removedCount: 0,
          });
        }
        const entry = result.get(removedProfileId);
        entry.drafts.push({
          ...draft,
          cls,
          type: "removed",
          replacedBy: draft.profile,
        });
        entry.removedCount++;
      }
    }

    if (action === "remove") {
      // Find who is being removed
      const confirmed = cls.assignments?.find(
        (a) => a.slotType === draft.slot_type || a.slot_type === draft.slot_type
      );
      if (confirmed?.profile?.id) {
        const removedProfileId = confirmed.profile.id;
        if (!result.has(removedProfileId)) {
          result.set(removedProfileId, {
            profile: confirmed.profile,
            drafts: [],
            addedCount: 0,
            removedCount: 0,
          });
        }
        const entry = result.get(removedProfileId);
        entry.drafts.push({ ...draft, cls, type: "removed", replacedBy: null });
        entry.removedCount++;
      }
    }
  }

  return result;
}

/**
 * Calculate summary stats for drafts.
 *
 * @param {Array} drafts - Array of draft objects
 * @param {Object} classMap - Map of class_id to class object
 * @returns {{ added: number, removed: number, instructors: number, stillOpen: number }}
 */
export function getDraftStats(drafts, classMap) {
  let added = 0;
  let removed = 0;
  const instructorIds = new Set();
  let stillOpen = 0;

  for (const draft of drafts) {
    const cls = classMap[draft.class_id];
    if (!cls) continue;

    const action = draft.action || "assign";

    if (action === "assign") {
      added++;
      if (draft.profile_id) {
        instructorIds.add(draft.profile_id);
      }

      // Check if replacing someone
      const confirmed = cls.assignments?.find(
        (a) => (a.slotType === draft.slot_type || a.slot_type === draft.slot_type) &&
               a.profile?.id !== draft.profile_id
      );
      if (confirmed?.profile?.id) {
        removed++;
        instructorIds.add(confirmed.profile.id);
      }
    } else if (action === "remove") {
      removed++;
      const confirmed = cls.assignments?.find(
        (a) => a.slotType === draft.slot_type || a.slot_type === draft.slot_type
      );
      if (confirmed?.profile?.id) {
        instructorIds.add(confirmed.profile.id);
      }
    }
  }

  // Count classes that still need instructors after drafts
  // This would need the full class list, simplified here
  stillOpen = 0;

  return {
    added,
    removed,
    instructors: instructorIds.size,
    stillOpen,
  };
}
