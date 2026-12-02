/**
 * Availability Window Configuration
 * ==================================
 * The availability system uses an "hours you CAN teach" model:
 * - Instructors turn on days and set time ranges when they can work
 * - A missing day means they are not available that day
 *
 * Data format in `hours` column:
 *   {"Mon": [{"start":"06:45","end":"17:30"}], "Tue": [{"start":"13:00","end":"17:30"}]}
 *
 * Times are stored as 24-hour HH:MM strings.
 */

// Day window: 6:45 AM to 5:30 PM
export const DAY_START = 405; // 6:45 AM in minutes (6*60+45)
export const DAY_END = 1050; // 5:30 PM in minutes (17*60+30)
export const DAY_START_TIME = "06:45";
export const DAY_END_TIME = "17:30";
export const DAY_START_DISPLAY = "6:45 AM";
export const DAY_END_DISPLAY = "5:30 PM";
export const TIME_STEP = 15; // 15-minute increments

// Quick pick presets for the UI (available hours)
export const QUICK_PICKS = {
  all_day: {
    label: "All day",
    start: "06:45",
    end: "17:30",
    startMinutes: 405,
    endMinutes: 1050,
  },
  mornings: {
    label: "Mornings",
    start: "06:45",
    end: "11:30",
    startMinutes: 405,
    endMinutes: 690,
  },
  midday: {
    label: "Midday",
    start: "11:30",
    end: "14:30",
    startMinutes: 690,
    endMinutes: 870,
  },
  after_school: {
    label: "After school",
    start: "14:30",
    end: "17:30",
    startMinutes: 870,
    endMinutes: 1050,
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
 */
export function rangesOverlap(start1, end1, start2, end2) {
  return start1 < end2 && end1 > start2;
}

/**
 * Check if a time range is fully contained within another range
 */
export function rangeContains(innerStart, innerEnd, outerStart, outerEnd) {
  return outerStart <= innerStart && outerEnd >= innerEnd;
}

/**
 * Merge overlapping time ranges
 * @param {Array<{start: string, end: string}>} ranges
 * @returns {Array<{start: string, end: string}>}
 */
export function mergeRanges(ranges) {
  if (!ranges || ranges.length === 0) return [];

  // Convert to minutes and sort by start
  const sorted = ranges
    .map((r) => ({
      start: timeToMinutes(r.start),
      end: timeToMinutes(r.end),
    }))
    .filter((r) => r.start != null && r.end != null && r.end > r.start)
    .sort((a, b) => a.start - b.start);

  if (sorted.length === 0) return [];

  const merged = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    const curr = sorted[i];

    if (curr.start <= last.end) {
      // Overlapping or adjacent, merge
      last.end = Math.max(last.end, curr.end);
    } else {
      merged.push(curr);
    }
  }

  // Convert back to time strings
  return merged.map((r) => ({
    start: minutesToTime24(r.start),
    end: minutesToTime24(r.end),
  }));
}

/**
 * Format a time range for display
 * @param {Object} range - {start, end}
 * @returns {string} e.g., "6:45 AM to 5:30 PM"
 */
export function formatRange(range) {
  if (!range || !range.start || !range.end) return "";
  const startDisplay = minutesToTime(timeToMinutes(range.start));
  const endDisplay = minutesToTime(timeToMinutes(range.end));
  return `${startDisplay} to ${endDisplay}`;
}

/**
 * Get availability status for a day
 * @param {Array|null} dayHours - Hours array for the day, or null/undefined if off
 * @returns {'on'|'off'}
 */
export function getDayStatus(dayHours) {
  if (!dayHours || (Array.isArray(dayHours) && dayHours.length === 0)) {
    return "off";
  }
  return "on";
}

/**
 * Calculate bar segments for the timeline visualization
 * @param {Array|null} dayHours - Hours array for the day
 * @returns {Array<{left: number, width: number}>}
 */
export function getAvailableBarSegments(dayHours) {
  const dayLength = DAY_END - DAY_START;

  if (!dayHours || !Array.isArray(dayHours) || dayHours.length === 0) {
    return [];
  }

  return dayHours
    .map((range) => {
      const start = timeToMinutes(range.start);
      const end = timeToMinutes(range.end);
      if (start == null || end == null) return null;

      // Clamp to day bounds
      const clampedStart = Math.max(start, DAY_START);
      const clampedEnd = Math.min(end, DAY_END);

      if (clampedEnd <= clampedStart) return null;

      const left = ((clampedStart - DAY_START) / dayLength) * 100;
      const width = ((clampedEnd - clampedStart) / dayLength) * 100;

      return { left, width };
    })
    .filter(Boolean);
}

/**
 * Check if a day is set to all day (full window)
 */
export function isAllDay(dayHours) {
  if (!dayHours || !Array.isArray(dayHours) || dayHours.length !== 1) {
    return false;
  }
  const range = dayHours[0];
  const start = timeToMinutes(range.start);
  const end = timeToMinutes(range.end);
  return start === DAY_START && end === DAY_END;
}

/**
 * Get the default all-day hours array
 */
export function getAllDayHours() {
  return [{ start: DAY_START_TIME, end: DAY_END_TIME }];
}

/**
 * Format hours for admin display (compact)
 * e.g., "Mon, Wed all day", "Tue from 1:00 PM", "off Thu, Fri"
 */
export function formatHoursCompact(hours) {
  if (!hours || Object.keys(hours).length === 0) {
    return "Not set";
  }

  const allDayDays = [];
  const partialDays = [];
  const offDays = [];

  for (const day of WEEKDAYS) {
    const dayHours = hours[day];
    if (!dayHours || dayHours.length === 0) {
      offDays.push(day);
    } else if (isAllDay(dayHours)) {
      allDayDays.push(day);
    } else {
      const firstRange = dayHours[0];
      const startDisplay = minutesToTime(timeToMinutes(firstRange.start));
      partialDays.push({ day, from: startDisplay });
    }
  }

  const parts = [];

  if (allDayDays.length > 0) {
    parts.push(`${allDayDays.join(", ")} all day`);
  }

  for (const p of partialDays) {
    parts.push(`${p.day} from ${p.from}`);
  }

  if (offDays.length > 0 && offDays.length < 5) {
    parts.push(`off ${offDays.join(", ")}`);
  }

  return parts.join(" · ") || "Not set";
}

/**
 * Format hours for email display
 * e.g., "Mon: 6:45 AM to 5:30 PM", "Tue: 1:00 PM to 5:30 PM", "Thu: Not available"
 */
export function formatHoursForEmail(hours) {
  const lines = [];

  for (const day of WEEKDAYS) {
    const dayHours = hours?.[day];
    if (!dayHours || dayHours.length === 0) {
      lines.push(`${day}: Not available`);
    } else {
      const ranges = dayHours.map((r) => formatRange(r)).join(", ");
      lines.push(`${day}: ${ranges}`);
    }
  }

  return lines;
}

// Legacy helper functions (kept for backwards compatibility)

export function getBlockForTime(timeInMinutes) {
  for (const [blockId, block] of Object.entries(TIME_BLOCKS)) {
    if (timeInMinutes >= block.start && timeInMinutes < block.end) {
      return blockId;
    }
  }
  return null;
}

export function getBlocksForTimeRange(startMinutes, endMinutes) {
  const blocks = [];
  for (const [blockId, block] of Object.entries(TIME_BLOCKS)) {
    if (startMinutes < block.end && endMinutes > block.start) {
      blocks.push(blockId);
    }
  }
  return blocks;
}
