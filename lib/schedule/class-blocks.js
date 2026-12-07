/**
 * Class Blocks - Back-to-Back Detection
 * ======================================
 * Automatically detects classes that are back-to-back at the same school
 * and should share instructors.
 *
 * A "block" is a group of classes that meet ALL of these criteria:
 * - Same school
 * - Same days (exact same set of weekdays)
 * - Overlapping date ranges (spring class doesn't pair with fall class)
 * - One ends when the next starts (gap of 15 minutes or less)
 *
 * Chains work: 12:00-1:00, 1:00-2:00, and 2:00-3:00 form one block of 3.
 */

import { getClassDateRange, rangesOverlapDates } from "./date-range";
import { getClassWindow, parseTimeToMinutes } from "./class-times";

/**
 * Maximum gap in minutes between classes to be considered back-to-back.
 */
const MAX_GAP_MINUTES = 15;

/**
 * Check if two sets of days are identical.
 */
function sameDays(days1, days2) {
  if (!days1 || !days2) return false;
  if (days1.length !== days2.length) return false;
  const sorted1 = [...days1].sort();
  const sorted2 = [...days2].sort();
  return sorted1.every((d, i) => d === sorted2[i]);
}

/**
 * Check if two classes are back-to-back on a specific day.
 * Returns true if class1 ends when class2 starts (within MAX_GAP_MINUTES).
 */
function _areBackToBackOnDay(class1, class2, day) {
  const window1 = getClassWindow(class1, day);
  const window2 = getClassWindow(class2, day);

  if (!window1 || !window2) return false;

  // class1 should end when class2 starts (or within gap tolerance)
  const gap = window2.start - window1.end;
  return gap >= 0 && gap <= MAX_GAP_MINUTES;
}

/**
 * Check if two classes are back-to-back on ALL their shared days.
 */
function areBackToBack(class1, class2) {
  if (!sameDays(class1.days, class2.days)) return false;

  const days = class1.days || [];
  if (days.length === 0) return false;

  // Check back-to-back status on each day
  for (const day of days) {
    const c1Window = getClassWindow(class1, day);
    const c2Window = getClassWindow(class2, day);

    if (!c1Window || !c2Window) return false;

    // Either class1 ends when class2 starts, or vice versa
    const gap1to2 = c2Window.start - c1Window.end;
    const gap2to1 = c1Window.start - c2Window.end;

    const isBackToBack = (gap1to2 >= 0 && gap1to2 <= MAX_GAP_MINUTES) ||
                         (gap2to1 >= 0 && gap2to1 <= MAX_GAP_MINUTES);

    if (!isBackToBack) return false;
  }

  return true;
}

/**
 * Get the order of a class within a potential chain (earlier = lower).
 * Uses the first day's start time.
 */
function getClassOrder(cls) {
  const days = cls.days || [];
  if (days.length === 0) return Infinity;

  const window = getClassWindow(cls, days[0]);
  return window ? window.start : Infinity;
}

/**
 * Build a block from a connected set of back-to-back classes.
 * Sorts classes by time (earliest first).
 */
function buildBlock(classes) {
  // Sort by start time (earliest first)
  const sorted = [...classes].sort((a, b) => getClassOrder(a) - getClassOrder(b));

  // Calculate combined time span
  const days = sorted[0].days || [];
  let earliestStart = Infinity;
  let latestEnd = 0;

  for (const cls of sorted) {
    for (const day of days) {
      const window = getClassWindow(cls, day);
      if (window) {
        earliestStart = Math.min(earliestStart, window.start);
        latestEnd = Math.max(latestEnd, window.end);
      }
    }
  }

  // Find max instructors_needed
  const maxInstructorsNeeded = Math.max(...sorted.map((c) => c.instructors_needed || 1));

  // Check if all classes have the same instructors
  const instructorSets = sorted.map((cls) => {
    const ids = (cls.assignments || [])
      .map((a) => a.profile?.id || a.profile_id)
      .filter(Boolean)
      .sort();
    return ids.join(",");
  });
  const allSameInstructors = instructorSets.every((s) => s === instructorSets[0]);

  return {
    id: `block-${sorted.map((c) => c.id).join("-")}`,
    classes: sorted,
    classIds: sorted.map((c) => c.id),
    schoolId: sorted[0].school_id,
    days: sorted[0].days,
    earliestStart,
    latestEnd,
    instructorsNeeded: maxInstructorsNeeded,
    allSameInstructors,
    isBlock: true,
  };
}

/**
 * Get all class blocks from a list of classes.
 *
 * Returns an array of blocks. Each block has:
 * - id: Unique block identifier
 * - classes: Array of class objects in the block (sorted by time)
 * - classIds: Array of class IDs
 * - schoolId: School ID
 * - days: Days array
 * - earliestStart: Start time in minutes (earliest class)
 * - latestEnd: End time in minutes (latest class)
 * - instructorsNeeded: Max instructors needed across all classes
 * - allSameInstructors: True if all classes have identical instructor sets
 * - isBlock: True (marker for block vs single class)
 *
 * @param {Array} classes - Array of class objects
 * @param {Object} options - Optional { holidays, programOffDays } for date range calculation
 * @returns {Array} Array of blocks (each containing 1+ classes)
 */
export function getClassBlocks(classes, options = {}) {
  if (!classes || classes.length === 0) return [];

  // Group classes by school
  const bySchool = new Map();
  for (const cls of classes) {
    if (!cls.school_id) continue;
    if (!bySchool.has(cls.school_id)) {
      bySchool.set(cls.school_id, []);
    }
    bySchool.get(cls.school_id).push(cls);
  }

  const allBlocks = [];

  // Process each school
  for (const [_schoolId, schoolClasses] of bySchool) {
    // Track which classes have been assigned to a block
    const assigned = new Set();

    // Try to build blocks using adjacency
    for (const cls of schoolClasses) {
      if (assigned.has(cls.id)) continue;

      // Find all classes that could be in a block with this one
      const blockClasses = [cls];
      assigned.add(cls.id);

      // Keep expanding the block by finding adjacent classes
      let expanded = true;
      while (expanded) {
        expanded = false;

        for (const other of schoolClasses) {
          if (assigned.has(other.id)) continue;

          // Check date range overlap
          const clsRange = getClassDateRange(cls, options);
          const otherRange = getClassDateRange(other, options);
          if (!rangesOverlapDates(clsRange, otherRange)) continue;

          // Check if this class is back-to-back with any class in the current block
          for (const blockCls of blockClasses) {
            if (areBackToBack(blockCls, other)) {
              blockClasses.push(other);
              assigned.add(other.id);
              expanded = true;
              break;
            }
          }
        }
      }

      // Build block from connected classes
      if (blockClasses.length > 1) {
        allBlocks.push(buildBlock(blockClasses));
      } else {
        // Single class - still create a "block" of 1 for consistency
        allBlocks.push({
          id: `single-${cls.id}`,
          classes: [cls],
          classIds: [cls.id],
          schoolId: cls.school_id,
          days: cls.days,
          earliestStart: getClassOrder(cls),
          latestEnd: (() => {
            const window = getClassWindow(cls, (cls.days || [])[0]);
            return window ? window.end : 0;
          })(),
          instructorsNeeded: cls.instructors_needed || 1,
          allSameInstructors: true,
          isBlock: false,
        });
      }
    }
  }

  return allBlocks;
}

/**
 * Get the block containing a specific class.
 *
 * @param {string} classId - Class ID to find
 * @param {Array} blocks - Array of blocks from getClassBlocks()
 * @returns {Object|null} Block containing the class, or null if not found
 */
export function getBlockForClass(classId, blocks) {
  return blocks.find((b) => b.classIds.includes(classId)) || null;
}

/**
 * Get IDs of all classes in the same block as a given class.
 * Useful for assigning/unassigning across a block.
 *
 * @param {string} classId - Class ID
 * @param {Array} blocks - Array of blocks from getClassBlocks()
 * @returns {Array<string>} Array of class IDs (including the input classId)
 */
export function getBlockClassIds(classId, blocks) {
  const block = getBlockForClass(classId, blocks);
  return block ? block.classIds : [classId];
}

/**
 * Find blocks with mismatched instructors (for the "Different instructors" warning).
 *
 * @param {Array} blocks - Array of blocks from getClassBlocks()
 * @returns {Array} Blocks where classes have different instructor assignments
 */
export function findMismatchedBlocks(blocks) {
  return blocks.filter((b) => b.isBlock && !b.allSameInstructors);
}

/**
 * Get a human-readable time range string for a block.
 * Example: "12:00 to 2:00"
 *
 * @param {Object} block - Block object
 * @returns {string}
 */
export function formatBlockTimeRange(block) {
  if (!block) return "";

  const formatTime = (mins) => {
    if (mins == null) return "";
    let hours = Math.floor(mins / 60);
    const minutes = mins % 60;
    if (hours > 12) hours -= 12;
    if (hours === 0) hours = 12;
    return minutes === 0 ? `${hours}` : `${hours}:${String(minutes).padStart(2, "0")}`;
  };

  const start = formatTime(block.earliestStart);
  const end = formatTime(block.latestEnd);

  return `${start} to ${end}`;
}

/**
 * Get the combined time window for a block on a specific day.
 * Used for conflict checking - a person must be free for the whole span.
 *
 * @param {Object} block - Block object
 * @param {string} day - Day abbreviation (e.g., "Wed")
 * @returns {{ start: number, end: number } | null}
 */
export function getBlockWindow(block, day) {
  if (!block || !block.classes || block.classes.length === 0) return null;

  let earliestStart = Infinity;
  let latestEnd = 0;

  for (const cls of block.classes) {
    const window = getClassWindow(cls, day);
    if (window) {
      earliestStart = Math.min(earliestStart, window.start);
      latestEnd = Math.max(latestEnd, window.end);
    }
  }

  if (earliestStart === Infinity) return null;

  return { start: earliestStart, end: latestEnd };
}

/**
 * Check if a person is available for an entire block.
 *
 * @param {Object} availability - Availability object with hours
 * @param {Object} block - Block object
 * @returns {{ available: boolean, partialDays: string[] }}
 */
export function checkAvailabilityForBlock(availability, block) {
  if (!availability?.hours || !block?.days) {
    return { available: false, partialDays: [] };
  }

  const hours = availability.hours;
  const partialDays = [];

  for (const day of block.days) {
    const blockWindow = getBlockWindow(block, day);
    if (!blockWindow) continue;

    const dayHours = hours[day];
    if (!dayHours || dayHours.length === 0) {
      return { available: false, partialDays };
    }

    // Check if any availability window covers the entire block span
    let covered = false;
    for (const range of dayHours) {
      const rangeStart = parseTimeToMinutes(range.start);
      const rangeEnd = parseTimeToMinutes(range.end);
      if (rangeStart != null && rangeEnd != null) {
        if (rangeStart <= blockWindow.start && rangeEnd >= blockWindow.end) {
          covered = true;
          break;
        }
      }
    }

    if (!covered) {
      partialDays.push(day);
    }
  }

  return {
    available: partialDays.length === 0,
    partialDays,
  };
}
