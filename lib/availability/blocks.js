/**
 * Time block definitions for instructor availability
 * Times are stored as minutes from midnight for easy comparison
 */
export const TIME_BLOCKS = {
  morning: {
    label: "Morning",
    start: 480,  // 8:00 AM
    end: 690,    // 11:30 AM
    hint: "8:00 - 11:30am",
  },
  midday: {
    label: "Midday",
    start: 690,  // 11:30 AM
    end: 870,    // 2:30 PM
    hint: "11:30am - 2:30pm",
  },
  after_school: {
    label: "After School",
    start: 870,  // 2:30 PM
    end: 1080,   // 6:00 PM
    hint: "2:30 - 6:00pm",
  },
};

export const TIME_BLOCK_IDS = Object.keys(TIME_BLOCKS);

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
export const ALL_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * Convert a time string (HH:MM or H:MM) to minutes from midnight
 */
export function timeToMinutes(timeStr) {
  if (!timeStr) return null;
  const [hours, minutes] = timeStr.split(":").map(Number);
  return hours * 60 + minutes;
}

/**
 * Convert minutes from midnight to a time string (H:MM AM/PM)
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
 * Get the time block ID that a given time falls into
 * Returns null if the time doesn't fall into any block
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
 * @param {number} startMinutes - Start time in minutes from midnight
 * @param {number} endMinutes - End time in minutes from midnight
 * @param {string} blockId - Time block ID
 * @returns {boolean}
 */
export function timeRangeOverlapsBlock(startMinutes, endMinutes, blockId) {
  const block = TIME_BLOCKS[blockId];
  if (!block) return false;

  // Check if ranges overlap
  return startMinutes < block.end && endMinutes > block.start;
}

/**
 * Get all time blocks that a time range spans
 * @param {number} startMinutes - Start time in minutes from midnight
 * @param {number} endMinutes - End time in minutes from midnight
 * @returns {string[]} Array of block IDs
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
