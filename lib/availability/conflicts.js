/**
 * Conflict Detection for Instructor Assignments
 * ==============================================
 * Checks if an instructor has scheduling conflicts with existing assignments.
 */

import { toDayShort } from "./blocks";
import { getClassWindow } from "../schedule/class-times";

/**
 * Check if assigning an instructor to a class creates scheduling conflicts.
 *
 * @param {string} profileId - Instructor's profile ID
 * @param {Object} classRow - Class to potentially assign
 *   Shape: { id, days, time, end_time, day_times, school: { name } }
 * @param {Array} existingAssignments - Instructor's existing class assignments
 *   Shape: [{ classId, days, time, end_time, day_times, schoolName }]
 * @param {Object} options - Optional configuration
 * @param {Object} options.block - Block information if the class is part of a back-to-back block
 *   Shape: { classIds: string[] } - IDs of all classes in the block
 * @returns {{
 *   hasConflict: boolean,
 *   conflicts: Array<{
 *     classId: string,
 *     schoolName: string,
 *     days: string[],
 *     time: string,
 *     conflictDays: string[]
 *   }>
 * }}
 */
export function checkConflicts(profileId, classRow, existingAssignments, options = {}) {
  if (!classRow?.days || !existingAssignments || existingAssignments.length === 0) {
    return { hasConflict: false, conflicts: [] };
  }

  const { block } = options;
  const blockClassIds = block?.classIds || [];

  const conflicts = [];

  for (const existing of existingAssignments) {
    // Skip if same class (already assigned)
    if (existing.classId === classRow.id) {
      continue;
    }

    // Skip if both classes are in the same back-to-back block
    // (they're supposed to be taught by the same instructor together)
    if (blockClassIds.length > 0 && blockClassIds.includes(existing.classId)) {
      continue;
    }

    const conflictDays = findConflictingDays(classRow, existing);

    if (conflictDays.length > 0) {
      conflicts.push({
        classId: existing.classId,
        schoolName: existing.schoolName || "Unknown School",
        days: existing.days || [],
        time: existing.time || "",
        conflictDays,
      });
    }
  }

  return {
    hasConflict: conflicts.length > 0,
    conflicts,
  };
}

/**
 * Find days where two classes overlap in time.
 *
 * @param {Object} classA - First class
 * @param {Object} classB - Second class
 * @returns {string[]} Array of day abbreviations where conflicts occur
 */
function findConflictingDays(classA, classB) {
  if (!classA?.days || !classB?.days) {
    return [];
  }

  const conflictDays = [];

  for (const day of classA.days) {
    const shortDay = toDayShort(day);

    // Check if classB is also on this day
    const classBDays = classB.days.map(toDayShort);
    if (!classBDays.includes(shortDay)) {
      continue;
    }

    // Get times for both classes on this day
    const timeA = getClassTimeRange(classA, shortDay);
    const timeB = getClassTimeRange(classB, shortDay);

    if (!timeA || !timeB) {
      continue;
    }

    // Check for time overlap
    if (timeRangesOverlap(timeA.start, timeA.end, timeB.start, timeB.end)) {
      conflictDays.push(shortDay);
    }
  }

  return conflictDays;
}

/**
 * Get the time range for a class on a specific day.
 * Uses getClassWindow which properly handles missing end times.
 *
 * @param {Object} classRow - Class record
 * @param {string} day - Day abbreviation
 * @returns {{ start: number, end: number } | null} Times in minutes from midnight
 */
function getClassTimeRange(classRow, day) {
  const window = getClassWindow(classRow, day);
  if (!window) return null;
  return { start: window.start, end: window.end };
}

/**
 * Check if two time ranges overlap.
 *
 * @param {number} startA - Start of range A
 * @param {number} endA - End of range A
 * @param {number} startB - Start of range B
 * @param {number} endB - End of range B
 * @returns {boolean}
 */
function timeRangesOverlap(startA, endA, startB, endB) {
  // Ranges overlap if one starts before the other ends
  return startA < endB && startB < endA;
}

/**
 * Get a human-readable conflict message.
 *
 * @param {Array} conflicts - Array of conflict objects from checkConflicts
 * @returns {string}
 */
export function formatConflictMessage(conflicts) {
  if (!conflicts || conflicts.length === 0) {
    return "";
  }

  if (conflicts.length === 1) {
    const c = conflicts[0];
    const daysStr = c.conflictDays.join(", ");
    return `Teaching ${c.schoolName} ${daysStr} ${c.time}`;
  }

  return `${conflicts.length} scheduling conflicts`;
}

/**
 * Check if an instructor is already assigned to a class on specific days.
 *
 * @param {Array} assignments - Instructor's assignments
 * @param {string[]} days - Days to check (e.g., ["Tue", "Thu"])
 * @param {string} excludeClassId - Class ID to exclude (optional)
 * @returns {Object|null} First conflicting assignment or null
 */
export function getAssignmentOnDays(assignments, days, excludeClassId = null) {
  if (!assignments || !days || days.length === 0) {
    return null;
  }

  const daysToCheck = days.map(toDayShort);

  for (const assignment of assignments) {
    if (excludeClassId && assignment.classId === excludeClassId) {
      continue;
    }

    const assignmentDays = (assignment.days || []).map(toDayShort);
    const hasOverlap = daysToCheck.some((d) => assignmentDays.includes(d));

    if (hasOverlap) {
      return assignment;
    }
  }

  return null;
}
