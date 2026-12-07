/**
 * Draft Validation Module
 *
 * Pre-send validation for draft assignments to catch issues
 * before applying and sending emails.
 */

import { checkConflicts } from "@/lib/availability/conflicts";
import { buildExistingAssignments } from "@/lib/availability/plan";
import { getClassDateRange } from "@/lib/schedule/date-range";

/**
 * @typedef {Object} ValidationWarning
 * @property {string} draftId - ID of the draft with the issue
 * @property {string} classId - ID of the class
 * @property {string} type - Type of warning (see below)
 * @property {string} message - Human-readable warning message
 * @property {string} severity - 'error' (can't apply) or 'warning' (can apply with caution)
 */

/**
 * Warning types:
 * - 'class-archived': Class has been archived since draft was created
 * - 'class-ended': Class end date has passed
 * - 'instructor-archived': Instructor has been archived/inactive
 * - 'time-conflict': Instructor now has a time conflict
 * - 'at-max': Instructor is now at their max classes
 * - 'over-max': Applying would put instructor over max
 */

/**
 * Validate drafts before applying.
 *
 * @param {Array} drafts - Array of draft objects to validate
 * @param {Object} classMap - Map of class_id to class object
 * @param {Object} instructorMap - Map of profile_id to instructor object
 * @param {Object} availabilityMap - Map of profile_id to availability object
 * @param {Object} assignmentCounts - Map of profile_id to current class count
 * @param {Array} allClasses - All classes for conflict checking
 * @param {string} today - Today's date in YYYY-MM-DD format
 * @returns {Array<ValidationWarning>}
 */
export function validateDrafts(
  drafts,
  classMap,
  instructorMap,
  availabilityMap,
  assignmentCounts,
  allClasses,
  today
) {
  const warnings = [];

  for (const draft of drafts) {
    const cls = classMap[draft.class_id];
    const action = draft.action || "assign";

    // Check if class exists
    if (!cls) {
      warnings.push({
        draftId: draft.id,
        classId: draft.class_id,
        type: "class-not-found",
        message: "Class no longer exists",
        severity: "error",
      });
      continue;
    }

    // Check if class is archived
    if (cls.archived_at) {
      warnings.push({
        draftId: draft.id,
        classId: draft.class_id,
        type: "class-archived",
        message: `${cls.schoolName || "Class"} has been archived`,
        severity: "error",
      });
      continue;
    }

    // Check if class has ended
    const classRange = getClassDateRange(cls);
    if (classRange && classRange.end < today) {
      warnings.push({
        draftId: draft.id,
        classId: draft.class_id,
        type: "class-ended",
        message: `${cls.schoolName || "Class"} ended on ${classRange.end}`,
        severity: "error",
      });
      continue;
    }

    // For assign actions, validate the instructor
    if (action === "assign" && draft.profile_id) {
      const instructor = instructorMap[draft.profile_id];
      const availability = availabilityMap[draft.profile_id];

      // Check if instructor exists
      if (!instructor) {
        warnings.push({
          draftId: draft.id,
          classId: draft.class_id,
          type: "instructor-not-found",
          message: "Instructor no longer exists",
          severity: "error",
        });
        continue;
      }

      // Check if instructor is archived
      if (instructor.status === "archived") {
        warnings.push({
          draftId: draft.id,
          classId: draft.class_id,
          type: "instructor-archived",
          message: `${instructor.full_name} has been archived`,
          severity: "error",
        });
        continue;
      }

      // Check for time conflicts
      // Build existing assignments for this instructor (excluding this draft's class)
      const existingAssignments = buildExistingAssignments(
        draft.profile_id,
        allClasses.filter((c) => c.id !== draft.class_id),
        [] // Don't include other drafts in conflict check - they're being applied together
      );

      const conflictResult = checkConflicts(draft.profile_id, cls, existingAssignments);

      if (conflictResult.hasConflict) {
        const conflict = conflictResult.conflicts[0];
        warnings.push({
          draftId: draft.id,
          classId: draft.class_id,
          type: "time-conflict",
          message: `${instructor.full_name} now has a conflict with ${conflict.schoolName} at ${conflict.time || "same time"}`,
          severity: "warning",
        });
      }

      // Check max classes
      if (availability?.max_classes_per_week) {
        const currentLoad = assignmentCounts[draft.profile_id] || 0;
        const classDays = cls.days?.length || 1;

        if (currentLoad >= availability.max_classes_per_week) {
          warnings.push({
            draftId: draft.id,
            classId: draft.class_id,
            type: "at-max",
            message: `${instructor.full_name} is at max (${availability.max_classes_per_week} classes)`,
            severity: "warning",
          });
        } else if (currentLoad + classDays > availability.max_classes_per_week) {
          warnings.push({
            draftId: draft.id,
            classId: draft.class_id,
            type: "over-max",
            message: `${instructor.full_name} would exceed max by ${currentLoad + classDays - availability.max_classes_per_week}`,
            severity: "warning",
          });
        }
      }
    }
  }

  return warnings;
}

/**
 * Check if any warnings are errors (would prevent apply).
 *
 * @param {Array<ValidationWarning>} warnings
 * @returns {boolean}
 */
export function hasErrors(warnings) {
  return warnings.some((w) => w.severity === "error");
}

/**
 * Filter drafts to only those without errors.
 *
 * @param {Array} drafts
 * @param {Array<ValidationWarning>} warnings
 * @returns {Array}
 */
export function filterValidDrafts(drafts, warnings) {
  const errorDraftIds = new Set(
    warnings.filter((w) => w.severity === "error").map((w) => w.draftId)
  );
  return drafts.filter((d) => !errorDraftIds.has(d.id));
}

/**
 * Group warnings by draft ID for display.
 *
 * @param {Array<ValidationWarning>} warnings
 * @returns {Map<string, Array<ValidationWarning>>}
 */
export function groupWarningsByDraft(warnings) {
  const result = new Map();
  for (const warning of warnings) {
    if (!result.has(warning.draftId)) {
      result.set(warning.draftId, []);
    }
    result.get(warning.draftId).push(warning);
  }
  return result;
}

/**
 * Group warnings by instructor for display in send modal.
 *
 * @param {Array<ValidationWarning>} warnings
 * @param {Array} drafts - Drafts array to get instructor info
 * @returns {Map<string, Array<ValidationWarning>>}
 */
export function groupWarningsByInstructor(warnings, drafts) {
  const result = new Map();
  const draftMap = new Map(drafts.map((d) => [d.id, d]));

  for (const warning of warnings) {
    const draft = draftMap.get(warning.draftId);
    if (!draft?.profile_id) continue;

    if (!result.has(draft.profile_id)) {
      result.set(draft.profile_id, []);
    }
    result.get(draft.profile_id).push(warning);
  }

  return result;
}
