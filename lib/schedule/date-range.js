/**
 * Class Date Range Utilities
 * ==========================
 * Helpers for computing class date ranges and checking overlaps.
 * Used by the scheduling board to only show classes running at the same time of year.
 */

import { computeClassOccurrences } from "./occurrences";

/**
 * Parse a YYYY-MM-DD string to a Date object (avoiding timezone issues)
 */
function parseDate(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Format a Date object as YYYY-MM-DD string
 */
function formatDate(date) {
  if (!date) return null;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Get the date range for a class.
 *
 * @param {Object} cls - Class record with start_date, end_date, days, target_sessions, num_weeks, etc.
 * @param {Object} options - Optional { holidays, programOffDays } for accurate occurrence calculation
 * @returns {{ start: string, end: string, estimated: boolean, ongoing: boolean } | null}
 *   - start: Start date (YYYY-MM-DD)
 *   - end: End date (YYYY-MM-DD)
 *   - estimated: True if dates were estimated
 *   - ongoing: True if this is an ongoing class with no defined end
 *   - Returns null if no dates can be determined
 */
export function getClassDateRange(cls, options = {}) {
  if (!cls) return null;

  // Get start date
  let start = cls.start_date;
  let estimated = false;

  // If no start_date, try using created_at as estimated start
  if (!start && cls.created_at) {
    start = cls.created_at.split("T")[0];
    estimated = true;
  }

  if (!start) {
    return null; // Can't determine date range without at least a start
  }

  // Get end date
  let end = cls.end_date;
  let ongoing = false;

  if (!end) {
    // Compute end date from occurrences
    if (cls.target_sessions && cls.days?.length > 0) {
      // Use computeClassOccurrences to get the last session date
      const result = computeClassOccurrences({
        startDate: start,
        days: cls.days,
        targetSessions: cls.target_sessions,
        holidays: options.holidays || [],
        programOffDays: options.programOffDays || [],
        classTime: cls.time,
      });

      if (result.endDate) {
        end = result.endDate;
      }
    } else if (cls.num_weeks && cls.days?.length > 0) {
      // Legacy: use num_weeks * 7 days from start
      const startDate = parseDate(start);
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + (cls.num_weeks * 7) - 1);
      end = formatDate(endDate);
      if (!cls.start_date) estimated = true;
    }
  }

  // Get today's date for sanity checks
  const today = new Date();
  const todayStr = formatDate(today);
  const startDate = parseDate(start);
  const monthsSinceStart = (today - startDate) / (1000 * 60 * 60 * 24 * 30);

  // If still no end date, estimate based on start date age
  if (!end) {
    // If the class started more than 4 months ago and has no end date info,
    // it's likely a legacy class from a past semester that has ended.
    // We'll estimate it ran for about 16 weeks (a typical semester).
    if (monthsSinceStart > 4) {
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + (16 * 7)); // 16 weeks
      end = formatDate(endDate);
      estimated = true;
    } else {
      // It's a recent class that's truly ongoing - use 1 year from start
      ongoing = true;
      const endDate = new Date(startDate);
      endDate.setFullYear(endDate.getFullYear() + 1);
      end = formatDate(endDate);
    }
  }

  // Sanity check: if a class started > 4 months ago but computed end is still
  // in the future, the data is likely incorrect (e.g., num_weeks=52 for a semester class).
  // Override with the 16-week heuristic unless we have an explicit end_date from DB.
  if (!cls.end_date && monthsSinceStart > 4 && end > todayStr) {
    const heuristicEnd = new Date(startDate);
    heuristicEnd.setDate(heuristicEnd.getDate() + (16 * 7)); // 16 weeks
    end = formatDate(heuristicEnd);
    estimated = true;
    ongoing = false;
  }

  return { start, end, estimated, ongoing };
}

/**
 * Check if two date ranges overlap.
 *
 * @param {{ start: string, end: string }} a - First date range (YYYY-MM-DD)
 * @param {{ start: string, end: string }} b - Second date range (YYYY-MM-DD)
 * @returns {boolean} True if ranges overlap
 */
export function rangesOverlapDates(a, b) {
  if (!a || !b || !a.start || !a.end || !b.start || !b.end) {
    return false;
  }

  // Ranges overlap if one starts before the other ends
  return a.start <= b.end && b.start <= a.end;
}

/**
 * Check if a class's date range overlaps with a given window.
 *
 * @param {Object} cls - Class record
 * @param {{ start: string, end: string }} window - Date window to check
 * @param {Object} options - Optional { holidays, programOffDays }
 * @returns {boolean}
 */
export function classOverlapsWindow(cls, window, options = {}) {
  const range = getClassDateRange(cls, options);
  if (!range) return false;
  return rangesOverlapDates(range, window);
}

/**
 * Check if a class is active (has sessions on or after a given date).
 *
 * @param {Object} cls - Class record
 * @param {string} asOfDate - Date to check (YYYY-MM-DD), defaults to today
 * @param {Object} options - Optional { holidays, programOffDays }
 * @returns {boolean}
 */
export function isClassActiveOn(cls, asOfDate = null, options = {}) {
  const checkDate = asOfDate || new Date().toISOString().split("T")[0];
  const range = getClassDateRange(cls, options);

  if (!range) return false;

  // Class is active if its end date is on or after the check date
  return range.end >= checkDate;
}

/**
 * Format a date range for display (e.g., "Feb 24 to Apr 21")
 *
 * @param {{ start: string, end: string }} range - Date range
 * @returns {string}
 */
export function formatDateRange(range) {
  if (!range || !range.start || !range.end) return "";

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const startDate = parseDate(range.start);
  const endDate = parseDate(range.end);

  if (!startDate || !endDate) return "";

  const startMonth = months[startDate.getMonth()];
  const endMonth = months[endDate.getMonth()];

  // If same year, just show months and days
  if (startDate.getFullYear() === endDate.getFullYear()) {
    if (startMonth === endMonth) {
      return `${startMonth} ${startDate.getDate()} to ${endDate.getDate()}`;
    }
    return `${startMonth} ${startDate.getDate()} to ${endMonth} ${endDate.getDate()}`;
  }

  // Different years - include year
  return `${startMonth} ${startDate.getDate()}, ${startDate.getFullYear()} to ${endMonth} ${endDate.getDate()}, ${endDate.getFullYear()}`;
}

/**
 * Get the week containing a date (Monday to Sunday)
 *
 * @param {string} dateStr - Date in YYYY-MM-DD format
 * @returns {{ start: string, end: string }}
 */
export function getWeekWindow(dateStr) {
  const date = parseDate(dateStr);
  if (!date) {
    // Default to this week
    const today = new Date();
    const dayOfWeek = today.getDay();
    const monday = new Date(today);
    monday.setDate(today.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { start: formatDate(monday), end: formatDate(sunday) };
  }

  const dayOfWeek = date.getDay();
  const monday = new Date(date);
  monday.setDate(date.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  return { start: formatDate(monday), end: formatDate(sunday) };
}
