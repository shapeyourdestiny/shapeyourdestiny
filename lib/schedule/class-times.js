/**
 * Class Times Utilities
 * =====================
 * Helpers for handling per-day class times. Classes can have different
 * start/end times on different days (e.g., Tue 12:00-2:00pm, Thu 3:30-5:30pm).
 *
 * Key data structure:
 * - classes.time / classes.end_time: Default times (used if day_times is null)
 * - classes.day_times: JSONB with per-day overrides
 *   Shape: {"Tue": {"time": "12:00pm", "end_time": "2:00pm"}, ...}
 */

const DAY_ABBREV = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Parse a time string like "2:30pm" or "14:30" into minutes since midnight.
 * Returns null if parsing fails.
 */
export function parseTimeToMinutes(timeStr) {
  if (!timeStr) return null;

  // Try "2:30pm" format
  const match12 = timeStr.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (match12) {
    let hours = parseInt(match12[1], 10);
    const minutes = parseInt(match12[2], 10);
    const ampm = match12[3]?.toLowerCase();

    if (ampm === "pm" && hours !== 12) hours += 12;
    if (ampm === "am" && hours === 12) hours = 0;

    return hours * 60 + minutes;
  }

  // Try "14:30" format (24-hour)
  const match24 = timeStr.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const hours = parseInt(match24[1], 10);
    const minutes = parseInt(match24[2], 10);
    return hours * 60 + minutes;
  }

  return null;
}

/**
 * Format minutes since midnight back to a time string like "2:30pm".
 */
export function formatMinutesToTime(totalMinutes) {
  if (totalMinutes == null) return null;

  let hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const ampm = hours >= 12 ? "pm" : "am";

  if (hours > 12) hours -= 12;
  if (hours === 0) hours = 12;

  return `${hours}:${String(minutes).padStart(2, "0")}${ampm}`;
}

/**
 * Get the weekday abbreviation for a date string (YYYY-MM-DD).
 */
export function getWeekdayAbbrev(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return DAY_ABBREV[date.getDay()];
}

/**
 * Get start and end times for a class on a specific date.
 *
 * @param {Object} classRow - Class record with time, end_time, day_times, days
 * @param {string} dateStr - Date in YYYY-MM-DD format
 * @returns {{start: string|null, end: string|null, label: string, varies: boolean}}
 */
export function getClassTimes(classRow, dateStr) {
  if (!classRow) {
    return { start: null, end: null, label: "", varies: false };
  }

  const dayTimes = classRow.day_times;
  const varies = classTimesVary(classRow);
  const weekday = getWeekdayAbbrev(dateStr);

  // Check for per-day override
  if (dayTimes && weekday && dayTimes[weekday]) {
    const dayTime = dayTimes[weekday];
    return {
      start: dayTime.time || classRow.time,
      end: dayTime.end_time || classRow.end_time,
      label: dayTime.time || classRow.time || "",
      varies,
    };
  }

  // Fall back to default times
  return {
    start: classRow.time || null,
    end: classRow.end_time || null,
    label: classRow.time || "",
    varies,
  };
}

/**
 * Check if a class has varying times across days.
 *
 * @param {Object} classRow - Class record
 * @returns {boolean}
 */
export function classTimesVary(classRow) {
  if (!classRow?.day_times) return false;

  const dayTimes = classRow.day_times;
  const days = Object.keys(dayTimes);

  if (days.length === 0) return false;
  if (days.length === 1) return false;

  // Check if all days have the same time
  const firstTime = dayTimes[days[0]]?.time;
  const firstEndTime = dayTimes[days[0]]?.end_time;

  for (const day of days) {
    if (dayTimes[day]?.time !== firstTime) return true;
    if (dayTimes[day]?.end_time !== firstEndTime) return true;
  }

  return false;
}

/**
 * Get a formatted summary of class times.
 * Examples:
 * - "2:30pm" (single time for all days)
 * - "Tue 12:00pm, Thu 3:30pm" (varying times)
 *
 * @param {Object} classRow - Class record
 * @returns {string}
 */
export function formatClassTimes(classRow) {
  if (!classRow) return "";

  const dayTimes = classRow.day_times;

  // No per-day times - return default
  if (!dayTimes || Object.keys(dayTimes).length === 0) {
    return classRow.time || "";
  }

  const varies = classTimesVary(classRow);

  if (!varies) {
    // All days have the same time, just return it
    const firstDay = Object.keys(dayTimes)[0];
    return dayTimes[firstDay]?.time || classRow.time || "";
  }

  // Times vary - build summary with time ranges
  const days = classRow.days || Object.keys(dayTimes);
  const parts = [];

  for (const day of days) {
    const dayData = dayTimes[day] || {};
    const startTime = dayData.time || classRow.time;
    const endTime = dayData.end_time || classRow.end_time;

    if (startTime) {
      if (endTime) {
        parts.push(`${day} ${startTime}-${endTime}`);
      } else {
        parts.push(`${day} ${startTime}`);
      }
    }
  }

  return parts.join(", ");
}

/**
 * Get the most common time for a class.
 * Used to detect "different time today" scenarios.
 *
 * @param {Object} classRow - Class record
 * @returns {{time: string, count: number}|null}
 */
export function getMostCommonTime(classRow) {
  if (!classRow) return null;

  const dayTimes = classRow.day_times;
  const days = classRow.days || [];

  if (!dayTimes || Object.keys(dayTimes).length === 0) {
    // All days use the default time
    return classRow.time ? { time: classRow.time, count: days.length } : null;
  }

  // Count occurrences of each time
  const timeCounts = {};

  for (const day of days) {
    const time = dayTimes[day]?.time || classRow.time;
    if (time) {
      timeCounts[time] = (timeCounts[time] || 0) + 1;
    }
  }

  // Find the most common
  let mostCommon = null;
  let maxCount = 0;

  for (const [time, count] of Object.entries(timeCounts)) {
    if (count > maxCount) {
      mostCommon = time;
      maxCount = count;
    }
  }

  return mostCommon ? { time: mostCommon, count: maxCount } : null;
}

/**
 * Check if a session on a given date has a different time than usual.
 *
 * @param {Object} classRow - Class record
 * @param {string} dateStr - Date in YYYY-MM-DD format
 * @returns {boolean}
 */
export function isDifferentTimeToday(classRow, dateStr) {
  if (!classTimesVary(classRow)) return false;

  const mostCommon = getMostCommonTime(classRow);
  if (!mostCommon) return false;

  const { start } = getClassTimes(classRow, dateStr);
  return start && start !== mostCommon.time;
}

/**
 * Calculate the duration of a session in hours.
 * Uses per-day times if available.
 *
 * @param {Object} classRow - Class record
 * @param {string} dateStr - Date in YYYY-MM-DD format (optional)
 * @returns {number} Hours (defaults to hours_per_day or 1 if times unavailable)
 */
export function getSessionHours(classRow, dateStr = null) {
  if (!classRow) return 1;

  // Get times for this specific date
  const { start, end } = dateStr
    ? getClassTimes(classRow, dateStr)
    : { start: classRow.time, end: classRow.end_time };

  // If we have both times, calculate duration
  if (start && end) {
    const startMins = parseTimeToMinutes(start);
    const endMins = parseTimeToMinutes(end);

    if (startMins != null && endMins != null && endMins > startMins) {
      return (endMins - startMins) / 60;
    }
  }

  // Fall back to hours_per_day
  return classRow.hours_per_day || 1;
}

/**
 * Build the day_times JSONB object from an array of day entries.
 * Used when saving from the AddClassModal.
 *
 * @param {Array} dayEntries - [{day: "Tue", time: "12:00pm", endTime: "2:00pm"}, ...]
 * @returns {Object|null} day_times JSONB or null if all same
 */
export function buildDayTimes(dayEntries) {
  if (!dayEntries || dayEntries.length === 0) return null;

  // Check if all entries have the same time
  const firstTime = dayEntries[0].time;
  const firstEndTime = dayEntries[0].endTime;
  const allSame = dayEntries.every(
    (e) => e.time === firstTime && e.endTime === firstEndTime
  );

  if (allSame) return null;

  // Build the JSONB object
  const result = {};
  for (const entry of dayEntries) {
    result[entry.day] = {
      time: entry.time,
      end_time: entry.endTime,
    };
  }

  return result;
}

/**
 * Get the display time for a class in a specific day column.
 * Returns the time for that day, handling per-day overrides.
 *
 * @param {Object} classRow - Class record
 * @param {string} day - Day abbreviation (e.g., "Tue")
 * @returns {string}
 */
export function getTimeForDay(classRow, day) {
  if (!classRow) return "";

  const dayTimes = classRow.day_times;

  if (dayTimes && dayTimes[day]) {
    return dayTimes[day].time || classRow.time || "";
  }

  return classRow.time || "";
}

/**
 * Get the end time for a class on a specific day.
 *
 * @param {Object} classRow - Class record
 * @param {string} day - Day abbreviation (e.g., "Tue")
 * @returns {string|null}
 */
export function getEndTimeForDay(classRow, day) {
  if (!classRow) return null;

  const dayTimes = classRow.day_times;

  if (dayTimes && dayTimes[day]) {
    return dayTimes[day].end_time || classRow.end_time || null;
  }

  return classRow.end_time || null;
}

/**
 * Get the time window (start and end in minutes) for a class on a specific day.
 * If there's no end time, computes it from start + hours_per_day (or 1 hour).
 *
 * @param {Object} classRow - Class record
 * @param {string} day - Day abbreviation (e.g., "Tue")
 * @returns {{ start: number, end: number, startTime: string, endTime: string } | null}
 *   - start/end: Times in minutes from midnight
 *   - startTime/endTime: Formatted time strings
 */
export function getClassWindow(classRow, day) {
  if (!classRow) return null;

  const startTime = getTimeForDay(classRow, day) || classRow.time;
  if (!startTime) return null;

  const startMin = parseTimeToMinutes(startTime);
  if (startMin == null) return null;

  // Try to get explicit end time
  let endTime = getEndTimeForDay(classRow, day) || classRow.end_time;
  let endMin = endTime ? parseTimeToMinutes(endTime) : null;

  // If no end time, compute from hours_per_day or default to 1 hour
  if (endMin == null) {
    const hoursPerDay = classRow.hours_per_day || 1;
    endMin = startMin + (hoursPerDay * 60);
    endTime = formatMinutesToTime(endMin);
  }

  return {
    start: startMin,
    end: endMin,
    startTime,
    endTime,
  };
}

/**
 * Format days and times for a specific assignment.
 * If weekday is specified, only show that day's time.
 * If weekday is null/undefined, show all days.
 *
 * @param {Object} classRow - Class record with days, time, end_time, day_times
 * @param {string|null} assignedWeekday - Specific weekday (e.g., "Tue") or null for all days
 * @returns {{ days: string, time: string, hasRange: boolean }}
 */
export function formatAssignmentDisplay(classRow, assignedWeekday = null) {
  if (!classRow) {
    return { days: "", time: "", hasRange: false };
  }

  // If a specific weekday is assigned, only show that day
  if (assignedWeekday) {
    const dayData = classRow.day_times?.[assignedWeekday] || {};
    const startTime = dayData.time || classRow.time || "";
    const endTime = dayData.end_time || classRow.end_time || "";

    const timeStr = endTime ? `${startTime}-${endTime}` : startTime;

    return {
      days: assignedWeekday,
      time: timeStr,
      hasRange: !!endTime,
    };
  }

  // No specific weekday - show all days
  const days = classRow.days || [];
  const daysStr = days.join(", ");

  // Check if times vary
  if (classTimesVary(classRow)) {
    // Build per-day time display
    const parts = [];
    for (const day of days) {
      const dayData = classRow.day_times?.[day] || {};
      const startTime = dayData.time || classRow.time;
      const endTime = dayData.end_time || classRow.end_time;
      if (startTime) {
        if (endTime) {
          parts.push(`${day} ${startTime}-${endTime}`);
        } else {
          parts.push(`${day} ${startTime}`);
        }
      }
    }
    return {
      days: daysStr,
      time: parts.join(", "),
      hasRange: true,
    };
  }

  // All days have same time
  const startTime = classRow.time || "";
  const endTime = classRow.end_time || "";
  const timeStr = endTime ? `${startTime}-${endTime}` : startTime;

  return {
    days: daysStr,
    time: timeStr,
    hasRange: !!endTime,
  };
}
