/**
 * Instructor Workload Calculation
 * ================================
 * Functions to calculate instructor's weekly teaching load.
 */

/**
 * Calculate the number of class meetings per week for an instructor.
 * A Tue+Thu class counts as 2 meetings, a MWF class counts as 3, etc.
 *
 * @param {Array} assignments - Instructor's class assignments
 *   Shape: [{ classId, days, schoolName, time, ... }]
 * @returns {number} Total number of class meetings per week
 */
export function calculateWeeklyLoad(assignments) {
  if (!assignments || assignments.length === 0) {
    return 0;
  }

  let totalMeetings = 0;

  for (const assignment of assignments) {
    const days = assignment.days || [];
    totalMeetings += days.length;
  }

  return totalMeetings;
}

/**
 * Check if an instructor would exceed their max classes with a new assignment.
 *
 * @param {number|null} maxClassesPerWeek - Instructor's max preference (null = no limit)
 * @param {number} currentLoad - Current weekly load
 * @param {number} newClassDays - Number of days the new class meets (1, 2, 3, etc.)
 * @returns {{
 *   wouldExceed: boolean,
 *   newTotal: number,
 *   overBy: number
 * }}
 */
export function checkLoadExceeded(maxClassesPerWeek, currentLoad, newClassDays = 1) {
  const newTotal = currentLoad + newClassDays;

  if (maxClassesPerWeek == null || maxClassesPerWeek === 0) {
    // No limit set
    return {
      wouldExceed: false,
      newTotal,
      overBy: 0,
    };
  }

  const wouldExceed = newTotal > maxClassesPerWeek;
  const overBy = wouldExceed ? newTotal - maxClassesPerWeek : 0;

  return {
    wouldExceed,
    newTotal,
    overBy,
  };
}

/**
 * Get a formatted load string like "3 of 6" or "5 classes".
 *
 * @param {number} currentLoad - Current weekly meetings
 * @param {number|null} maxClassesPerWeek - Max preference (null = no limit)
 * @returns {string}
 */
export function formatLoadDisplay(currentLoad, maxClassesPerWeek) {
  if (maxClassesPerWeek != null && maxClassesPerWeek > 0) {
    return `${currentLoad} of ${maxClassesPerWeek}`;
  }

  if (currentLoad === 0) {
    return "No classes";
  }

  if (currentLoad === 1) {
    return "1 class";
  }

  return `${currentLoad} classes`;
}

/**
 * Calculate load percentage for visual display.
 *
 * @param {number} currentLoad - Current weekly meetings
 * @param {number|null} maxClassesPerWeek - Max preference
 * @returns {number} Percentage (0-100, can exceed 100 if over limit)
 */
export function getLoadPercentage(currentLoad, maxClassesPerWeek) {
  if (maxClassesPerWeek == null || maxClassesPerWeek === 0) {
    // No max set - return a reasonable default scale
    // Assume 10 classes/week is "full"
    return Math.min((currentLoad / 10) * 100, 100);
  }

  return (currentLoad / maxClassesPerWeek) * 100;
}

/**
 * Get load status for color coding.
 *
 * @param {number} currentLoad - Current weekly meetings
 * @param {number|null} maxClassesPerWeek - Max preference
 * @returns {'empty' | 'light' | 'medium' | 'full' | 'over'}
 */
export function getLoadStatus(currentLoad, maxClassesPerWeek) {
  if (currentLoad === 0) {
    return "empty";
  }

  if (maxClassesPerWeek == null || maxClassesPerWeek === 0) {
    // No max set - base on absolute numbers
    if (currentLoad <= 3) return "light";
    if (currentLoad <= 6) return "medium";
    return "full";
  }

  const percentage = (currentLoad / maxClassesPerWeek) * 100;

  if (percentage > 100) return "over";
  if (percentage >= 80) return "full";
  if (percentage >= 50) return "medium";
  return "light";
}

/**
 * Sort instructors by workload (fewest classes first).
 *
 * @param {Array} instructors - Array of instructor objects with load info
 *   Shape: [{ id, currentLoad, maxClassesPerWeek, ... }]
 * @returns {Array} Sorted array (mutates original)
 */
export function sortByLoad(instructors) {
  return instructors.sort((a, b) => {
    const loadA = a.currentLoad || 0;
    const loadB = b.currentLoad || 0;

    // Primary: fewer classes first
    if (loadA !== loadB) {
      return loadA - loadB;
    }

    // Secondary: higher max capacity first (more room to grow)
    const maxA = a.maxClassesPerWeek ?? Infinity;
    const maxB = b.maxClassesPerWeek ?? Infinity;

    return maxB - maxA;
  });
}
