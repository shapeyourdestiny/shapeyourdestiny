/**
 * Effective Assignments Helper
 *
 * Merges confirmed assignments with draft assignments to get the "effective" state
 * of class assignments. This allows the UI to show what the schedule would look like
 * if all drafts were applied.
 *
 * Supports per-weekday assignments: an instructor can be assigned to specific days
 * (e.g., Jose on Mon, Dan on Wed) for the same slot.
 */

import { slotsForClass } from "./slots.js";
import { getTimeForDay, getEndTimeForDay, parseTimeToMinutes } from "./class-times.js";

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
 * @property {string|null} weekday - Which day this assignment is for (null = all days)
 */

/**
 * Get effective assignments for all classes by merging confirmed assignments with drafts.
 * Now supports per-weekday assignments - each slot can have multiple assignments for different days.
 *
 * @param {Array} classes - Array of class objects with assignments
 * @param {Array} drafts - Array of draft objects from assignment_drafts table
 * @returns {Map<string, Object>} Map of class_id to slot states
 *   For backward compatibility, each slot has a "primary" state (first found or ALL days)
 *   Full per-weekday data is in the "byWeekday" sub-object
 */
export function getEffectiveAssignments(classes, drafts) {
  const result = new Map();

  // Build draft lookup by class_id + slot_type + weekday
  const draftMap = new Map();
  for (const draft of drafts) {
    const weekdayKey = draft.weekday || "ALL";
    const key = `${draft.class_id}:${draft.slot_type}:${weekdayKey}`;
    draftMap.set(key, draft);
  }

  for (const cls of classes) {
    const classState = {};
    const slots = slotsForClass(cls);

    for (const slot of slots) {
      // Get all assignments for this slot (may have multiple weekdays)
      const slotAssignments = (cls.assignments || []).filter(
        (a) => a.slotType === slot || a.slot_type === slot
      );

      // Build per-weekday states
      const byWeekday = {};
      const classDays = cls.days || [];

      // Check each weekday + ALL
      const weekdaysToCheck = ["ALL", ...classDays];

      for (const weekday of weekdaysToCheck) {
        const state = buildSlotStateForWeekday(cls, slot, weekday, slotAssignments, draftMap);
        if (state.status !== "empty" || weekday === "ALL") {
          byWeekday[weekday] = state;
        }
      }

      // For backward compatibility, pick the "primary" state
      // Priority: ALL > first day with assignment
      let primaryState = byWeekday["ALL"];
      if (!primaryState || primaryState.status === "empty") {
        for (const day of classDays) {
          if (byWeekday[day] && byWeekday[day].status !== "empty") {
            primaryState = byWeekday[day];
            break;
          }
        }
      }
      if (!primaryState) {
        primaryState = byWeekday["ALL"] || {
          profileId: null,
          profile: null,
          status: "empty",
          draftId: null,
          previousProfileId: null,
          previousProfile: null,
          createdBy: null,
          updatedAt: null,
          weekday: null,
        };
      }

      // Store both primary and byWeekday
      classState[slot] = {
        ...primaryState,
        byWeekday,
      };
    }
    result.set(cls.id, classState);
  }

  return result;
}

/**
 * Build slot state for a specific weekday.
 */
function buildSlotStateForWeekday(cls, slotType, weekday, slotAssignments, draftMap) {
  const isAll = weekday === "ALL";

  // Find confirmed assignment for this slot + weekday
  const confirmed = slotAssignments.find((a) => {
    const aWeekday = a.weekday || "ALL";
    return aWeekday === weekday || (isAll && !a.weekday);
  });
  const confirmedProfile = confirmed?.profile || confirmed?.profiles || null;
  const confirmedProfileId = confirmedProfile?.id || null;

  // Find draft for this slot + weekday
  const draftKey = `${cls.id}:${slotType}:${weekday}`;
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
        weekday: isAll ? null : weekday,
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
      weekday: isAll ? null : weekday,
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
      weekday: isAll ? null : weekday,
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
      weekday: isAll ? null : weekday,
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
      weekday: isAll ? null : weekday,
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
    weekday: isAll ? null : weekday,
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
      // Need to match slot_type AND weekday
      const confirmed = cls.assignments?.find(
        (a) => (a.slotType === draft.slot_type || a.slot_type === draft.slot_type) &&
               (a.weekday || null) === (draft.weekday || null) &&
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
      // Find who is being removed (match slot_type AND weekday)
      const confirmed = cls.assignments?.find(
        (a) => (a.slotType === draft.slot_type || a.slot_type === draft.slot_type) &&
               (a.weekday || null) === (draft.weekday || null)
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

      // Check if replacing someone (match slot_type AND weekday)
      const confirmed = cls.assignments?.find(
        (a) => (a.slotType === draft.slot_type || a.slot_type === draft.slot_type) &&
               (a.weekday || null) === (draft.weekday || null) &&
               a.profile?.id !== draft.profile_id
      );
      if (confirmed?.profile?.id) {
        removed++;
        instructorIds.add(confirmed.profile.id);
      }
    } else if (action === "remove") {
      removed++;
      const confirmed = cls.assignments?.find(
        (a) => (a.slotType === draft.slot_type || a.slot_type === draft.slot_type) &&
               (a.weekday || null) === (draft.weekday || null)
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

/**
 * Build day lines for a class, merging days with identical time and team.
 * Each day line contains the team for that day(s) with per-slot status.
 *
 * @param {Object} cls - Class object with days, day_times, assignments, instructors_needed
 * @param {Object} classEffective - Effective assignments from getEffectiveAssignments (the class entry)
 * @returns {Array<{
 *   days: string[],
 *   dayLabel: string,
 *   startTime: string,
 *   endTime: string,
 *   durationHours: number,
 *   team: Array<{ slot: string, profileId: string|null, profile: Object|null, status: string }>,
 *   staffedCount: number,
 *   openCount: number,
 *   isStaffed: boolean,
 *   hasDrafts: boolean
 * }>}
 */
export function getClassDayLines(cls, classEffective = {}) {
  const classDays = cls.days || [];
  const slots = slotsForClass(cls);
  const instructorsNeeded = cls.instructors_needed || slots.length || 1;

  if (classDays.length === 0) {
    return [];
  }

  // Build a day entry for each weekday
  const dayEntries = [];

  for (const day of classDays) {
    // Get time for this day
    const startTime = getTimeForDay(cls, day) || cls.time || "";
    const endTime = getEndTimeForDay(cls, day) || cls.end_time || "";

    // Calculate duration
    let durationHours = cls.hours_per_day || 1;
    if (startTime && endTime) {
      const startMins = parseTimeToMinutes(startTime);
      const endMins = parseTimeToMinutes(endTime);
      if (startMins != null && endMins != null && endMins > startMins) {
        durationHours = Math.round((endMins - startMins) / 60 * 10) / 10;
      }
    }

    // Build team for this day
    const team = [];
    let staffedCount = 0;
    let hasDrafts = false;

    for (const slot of slots) {
      const slotState = classEffective[slot] || {};
      const byWeekday = slotState.byWeekday || {};

      // Priority: specific weekday > ALL > empty
      let dayState = byWeekday[day];
      if (!dayState || dayState.status === "empty") {
        // Fall back to ALL days assignment
        const allState = byWeekday["ALL"];
        if (allState && allState.status !== "empty" && allState.status !== "draft-remove") {
          dayState = allState;
        }
      }

      // Handle draft-remove on ALL - check if there's a day-specific draft
      if (byWeekday["ALL"]?.status === "draft-remove" && (!byWeekday[day] || byWeekday[day].status === "empty")) {
        dayState = byWeekday["ALL"];
      }

      if (dayState && dayState.status !== "empty" && dayState.status !== "draft-remove") {
        team.push({
          slot,
          profileId: dayState.profileId,
          profile: dayState.profile,
          status: dayState.status,
        });
        staffedCount++;
        if (dayState.status === "draft-new" || dayState.status === "draft-replace") {
          hasDrafts = true;
        }
      } else {
        // Open slot
        team.push({
          slot,
          profileId: null,
          profile: null,
          status: "empty",
        });
      }
    }

    dayEntries.push({
      days: [day],
      startTime,
      endTime,
      durationHours,
      team,
      staffedCount,
      openCount: instructorsNeeded - staffedCount,
      isStaffed: staffedCount >= instructorsNeeded,
      hasDrafts,
    });
  }

  // Merge days with identical time AND team
  const merged = [];

  for (const entry of dayEntries) {
    // Check if this entry can merge with an existing one
    let didMerge = false;

    for (const existing of merged) {
      if (canMergeDayLines(existing, entry)) {
        existing.days.push(...entry.days);
        didMerge = true;
        break;
      }
    }

    if (!didMerge) {
      merged.push({ ...entry });
    }
  }

  // Build day labels (e.g., "TUE · THU")
  for (const line of merged) {
    line.dayLabel = line.days.map((d) => d.toUpperCase()).join(" · ");
  }

  return merged;
}

/**
 * Check if two day lines can be merged (same time and team).
 */
function canMergeDayLines(a, b) {
  // Times must match
  if (a.startTime !== b.startTime || a.endTime !== b.endTime) {
    return false;
  }

  // Team must match (same profileId and status in each slot)
  if (a.team.length !== b.team.length) {
    return false;
  }

  for (let i = 0; i < a.team.length; i++) {
    const slotA = a.team[i];
    const slotB = b.team[i];
    if (slotA.profileId !== slotB.profileId || slotA.status !== slotB.status) {
      return false;
    }
  }

  return true;
}

/**
 * Get a short name from a full name (e.g., "Heather Smith" -> "Heather S.")
 */
export function getShortName(fullName) {
  if (!fullName) return "";
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].charAt(0)}.`;
}

/**
 * Calculate per-day open spots for a class.
 * Returns the total number of open instructor slots across all days.
 *
 * @param {Object} cls - Class object
 * @param {Object} classEffective - Effective assignments for the class
 * @returns {number} Total open spots across all days
 */
export function getPerDayOpenSpots(cls, classEffective = {}) {
  const dayLines = getClassDayLines(cls, classEffective);
  return dayLines.reduce((sum, line) => sum + line.openCount, 0);
}

/**
 * Check if a class needs instructors (has any open spots on any day).
 *
 * @param {Object} cls - Class object
 * @param {Object} classEffective - Effective assignments for the class
 * @returns {boolean}
 */
export function classNeedsInstructors(cls, classEffective = {}) {
  const dayLines = getClassDayLines(cls, classEffective);
  return dayLines.some((line) => line.openCount > 0);
}
