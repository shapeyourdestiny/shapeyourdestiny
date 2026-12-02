/**
 * Time constants and helpers for instructor availability
 *
 * The availability system uses an "unavailable times" model:
 * - Instructors are AVAILABLE by default for all times
 * - They mark specific time ranges when they CAN'T work
 *
 * Data format in `unavailable` column:
 *   {"Tue": [{"start":"09:00","end":"13:00"}], "Fri": "all_day"}
 *
 * Times are stored as 24-hour HH:MM strings.
 */

// Day runs from 7:00 AM to 7:00 PM (12 hours)
export const DAY_START = 420; // 7:00 AM in minutes
export const DAY_END = 1140; // 7:00 PM in minutes

// Quick pick presets for the UI
export const QUICK_PICKS = {
  mornings: {
    label: "Mornings",
    start: "07:00",
    end: "11:30",
    startMinutes: 420,
    endMinutes: 690,
  },
  before_230: {
    label: "Before 2:30",
    start: "07:00",
    end: "14:30",
    startMinutes: 420,
    endMinutes: 870,
  },
  after_430: {
    label: "After 4:30",
    start: "16:30",
    end: "19:00",
    startMinutes: 990,
    endMinutes: 1140,
  },
  all_day: {
    label: "All day",
    isAllDay: true,
  },
};

// Legacy TIME_BLOCKS for backwards compatibility and conversion
export const TIME_BLOCKS = {
  morning: {
    label: "Morning",
    start: 480, // 8:00 AM
    end: 690, // 11:30 AM
    hint: "8:00 - 11:30am",
  },
  midday: {
    label: "Midday",
    start: 690, // 11:30 AM
    end: 870, // 2:30 PM
    hint: "11:30am - 2:30pm",
  },
  after_school: {
    label: "After School",
    start: 870, // 2:30 PM
    end: 1080, // 6:00 PM
    hint: "2:30 - 6:00pm",
  },
};

export const TIME_BLOCK_IDS = Object.keys(TIME_BLOCKS);

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
export const ALL_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Convert a time string (HH:MM 24-hour) to minutes from midnight
 */
export function timeToMinutes(timeStr) {
  if (!timeStr) return null;
  const [hours, minutes] = timeStr.split(":").map(Number);
  if (isNaN(hours) || isNaN(minutes)) return null;
  return hours * 60 + minutes;
}

/**
 * Convert minutes from midnight to 24-hour time string (HH:MM)
 */
export function minutesToTime24(minutes) {
  if (minutes == null) return "";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")}`;
}

/**
 * Convert minutes from midnight to 12-hour time string (H:MM AM/PM)
 */
export function minutesToTime(minutes) {
  if (minutes == null) return "";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const ampm = hours >= 12 ? "PM" : "AM";
  const displayHours = hours > 12 ? hours - 12 : hours === 0 ? 12 : hours;
  return `${displayHours}:${mins.toString().padStart(2, "0")} ${ampm}`;
}

/**
 * Parse a 12-hour time string (like "2:30 PM") to minutes from midnight
 */
export function parseTime12ToMinutes(timeStr) {
  if (!timeStr) return null;
  const match = timeStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const ampm = match[3].toUpperCase();
  if (ampm === "PM" && hours !== 12) hours += 12;
  if (ampm === "AM" && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

/**
 * Convert day name to short format for database
 * "Monday" -> "Mon", "Tue" -> "Tue" (already short)
 */
export function toDayShort(day) {
  const mapping = {
    Monday: "Mon",
    Tuesday: "Tue",
    Wednesday: "Wed",
    Thursday: "Thu",
    Friday: "Fri",
    Saturday: "Sat",
    Sunday: "Sun",
  };
  return mapping[day] || day;
}

/**
 * Convert short day to full name
 * "Mon" -> "Monday"
 */
export function toDayFull(day) {
  const mapping = {
    Mon: "Monday",
    Tue: "Tuesday",
    Wed: "Wednesday",
    Thu: "Thursday",
    Fri: "Friday",
    Sat: "Saturday",
    Sun: "Sunday",
  };
  return mapping[day] || day;
}

/**
 * Check if two time ranges overlap
 * @param {number} start1 - Start of first range (minutes)
 * @param {number} end1 - End of first range (minutes)
 * @param {number} start2 - Start of second range (minutes)
 * @param {number} end2 - End of second range (minutes)
 * @returns {boolean}
 */
export function rangesOverlap(start1, end1, start2, end2) {
  return start1 < end2 && end1 > start2;
}

/**
 * Check if a time range is fully covered by another range
 * @param {number} innerStart - Start of range to check
 * @param {number} innerEnd - End of range to check
 * @param {number} outerStart - Start of covering range
 * @param {number} outerEnd - End of covering range
 * @returns {boolean}
 */
export function rangeContains(innerStart, innerEnd, outerStart, outerEnd) {
  return outerStart <= innerStart && outerEnd >= innerEnd;
}

/**
 * Format an unavailable range for display
 * @param {Object|string} range - Either "all_day" or {start, end}
 * @returns {string}
 */
export function formatUnavailableRange(range) {
  if (range === "all_day") {
    return "Can't work all day";
  }
  if (range && range.start && range.end) {
    const startDisplay = minutesToTime(timeToMinutes(range.start));
    const endDisplay = minutesToTime(timeToMinutes(range.end));
    return `Can't work ${startDisplay} to ${endDisplay}`;
  }
  return "";
}

/**
 * Get availability status for a day
 * @param {Array|string|null} unavailable - Unavailable data for the day
 * @returns {'available'|'partial'|'unavailable'}
 */
export function getDayStatus(unavailable) {
  if (!unavailable) {
    return "available";
  }
  if (unavailable === "all_day") {
    return "unavailable";
  }
  if (Array.isArray(unavailable) && unavailable.length > 0) {
    return "partial";
  }
  return "available";
}

/**
 * Calculate the percentage of day that is unavailable (for timeline bar)
 * @param {Array|string|null} unavailable - Unavailable data for the day
 * @returns {Array<{left: number, width: number}>} Array of bar segments
 */
export function getUnavailableBarSegments(unavailable) {
  const dayLength = DAY_END - DAY_START;

  if (!unavailable) {
    return [];
  }

  if (unavailable === "all_day") {
    return [{ left: 0, width: 100 }];
  }

  if (!Array.isArray(unavailable)) {
    return [];
  }

  return unavailable.map((range) => {
    const start = timeToMinutes(range.start);
    const end = timeToMinutes(range.end);
    if (start == null || end == null) return null;

    // Clamp to day bounds
    const clampedStart = Math.max(start, DAY_START);
    const clampedEnd = Math.min(end, DAY_END);

    const left = ((clampedStart - DAY_START) / dayLength) * 100;
    const width = ((clampedEnd - clampedStart) / dayLength) * 100;

    return { left, width };
  }).filter(Boolean);
}

// Legacy helper functions (kept for backwards compatibility during migration)

/**
 * Get the time block ID that a given time falls into
 * Returns null if the time doesn't fall into any block
 * @deprecated Use new unavailable time range system instead
 */
export function getBlockForTime(timeInMinutes) {
  for (const [blockId, block] of Object.entries(TIME_BLOCKS)) {
    if (timeInMinutes >= block.start && timeInMinutes < block.end) {
      return blockId;
    }
  }
  return null;
}

/**
 * Check if a time range overlaps with a time block
 * @deprecated Use new unavailable time range system instead
 */
export function timeRangeOverlapsBlock(startMinutes, endMinutes, blockId) {
  const block = TIME_BLOCKS[blockId];
  if (!block) return false;
  return startMinutes < block.end && endMinutes > block.start;
}

/**
 * Get all time blocks that a time range spans
 * @deprecated Use new unavailable time range system instead
 */
export function getBlocksForTimeRange(startMinutes, endMinutes) {
  const blocks = [];
  for (const [blockId, block] of Object.entries(TIME_BLOCKS)) {
    if (startMinutes < block.end && endMinutes > block.start) {
      blocks.push(blockId);
    }
  }
  return blocks;
}
