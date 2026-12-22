/**
 * Class Date Helpers
 * ==================
 * Shared helpers for determining when a class ends and whether it has ended.
 * Used throughout the codebase to consistently filter out ended classes.
 */

import { computeClassOccurrences } from "./occurrences.js";

/**
 * Format a Date object as YYYY-MM-DD string
 */
function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Get today's date as YYYY-MM-DD string
 */
export function getToday() {
  return formatDate(new Date());
}

/**
 * Get the end date of a class.
 * If end_date is set, returns it.
 * Otherwise, computes the last session date from target_sessions.
 *
 * @param {Object} cls - Class object with start_date, days, end_date, target_sessions
 * @param {Array} holidays - Holidays that apply to this class
 * @param {Array} programOffDays - Program off days that apply to this class
 * @returns {string|null} End date as YYYY-MM-DD, or null if ongoing
 */
export function getClassEndDate(cls, holidays = [], programOffDays = []) {
  // If explicit end_date is set, use it
  if (cls.end_date) {
    return cls.end_date;
  }

  // If no target_sessions, class is ongoing (no end date)
  if (!cls.target_sessions || !cls.start_date || !cls.days || cls.days.length === 0) {
    return null;
  }

  // Compute all occurrences to find the last session date
  const result = computeClassOccurrences({
    startDate: cls.start_date,
    days: cls.days,
    targetSessions: cls.target_sessions,
    holidays,
    programOffDays,
    classTime: cls.time,
  });

  return result.endDate || null;
}

/**
 * Check if a class has ended (last session is before today).
 *
 * @param {Object} cls - Class object
 * @param {string} today - Today's date as YYYY-MM-DD
 * @param {Array} holidays - Holidays that apply to this class
 * @param {Array} programOffDays - Program off days that apply to this class
 * @returns {boolean} True if the class has ended
 */
export function hasClassEnded(cls, today, holidays = [], programOffDays = []) {
  const endDate = getClassEndDate(cls, holidays, programOffDays);

  // Ongoing classes never "end"
  if (!endDate) {
    return false;
  }

  // Class has ended if the end date is before today
  return endDate < today;
}

/**
 * Check if a class has started (start date is on or before today).
 *
 * @param {Object} cls - Class object with start_date
 * @param {string} today - Today's date as YYYY-MM-DD
 * @returns {boolean} True if the class has started
 */
export function hasClassStarted(cls, today) {
  if (!cls.start_date) {
    return false;
  }
  return cls.start_date <= today;
}

/**
 * Check if a class is currently running (started but not ended).
 *
 * @param {Object} cls - Class object
 * @param {string} today - Today's date as YYYY-MM-DD
 * @param {Array} holidays - Holidays that apply to this class
 * @param {Array} programOffDays - Program off days that apply to this class
 * @returns {boolean} True if the class is running
 */
export function isClassRunning(cls, today, holidays = [], programOffDays = []) {
  return hasClassStarted(cls, today) && !hasClassEnded(cls, today, holidays, programOffDays);
}

/**
 * Check if a class is upcoming (not yet started).
 *
 * @param {Object} cls - Class object with start_date
 * @param {string} today - Today's date as YYYY-MM-DD
 * @returns {boolean} True if the class is upcoming
 */
export function isClassUpcoming(cls, today) {
  if (!cls.start_date) {
    return false;
  }
  return cls.start_date > today;
}

/**
 * Check if a class is active (running or upcoming, not ended).
 *
 * @param {Object} cls - Class object
 * @param {string} today - Today's date as YYYY-MM-DD
 * @param {Array} holidays - Holidays that apply to this class
 * @param {Array} programOffDays - Program off days that apply to this class
 * @returns {boolean} True if the class is active
 */
export function isClassActive(cls, today, holidays = [], programOffDays = []) {
  return !hasClassEnded(cls, today, holidays, programOffDays);
}
