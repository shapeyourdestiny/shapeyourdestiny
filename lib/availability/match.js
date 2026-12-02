/**
 * Availability Matching Logic
 * ===========================
 * Functions to check if an instructor's availability fits a class schedule.
 *
 * Uses the "unavailable times" model:
 * - Instructors are AVAILABLE by default
 * - They mark times they CAN'T work
 * - A class fits if it doesn't overlap with unavailable times
 */

import {
  toDayShort,
  timeToMinutes,
  rangesOverlap,
  TIME_BLOCKS,
  getBlocksForTimeRange,
} from "./blocks";
import { parseTimeToMinutes, getTimeForDay, getEndTimeForDay } from "../schedule/class-times";

/**
 * Check if an instructor's availability fits a class.
 *
 * @param {Object|null} availability - Instructor availability record (or null if not set)
 *   Shape: { unavailable: { "Mon": "all_day", "Tue": [{start:"09:00",end:"13:00"}], ... } }
 * @param {Object} classRow - Class record from database
 *   Shape: { days: ["Tue", "Thu"], time: "12:00pm", end_time: "2:00pm", day_times: {...} }
 * @returns {{
 *   status: 'fits' | 'partial' | 'none' | 'unknown',
 *   fitDays: string[],
 *   missDays: string[],
 *   message: string
 * }}
 */
export function fitsClass(availability, classRow) {
  // No availability set - instructor hasn't configured anything yet
  if (!availability) {
    return {
      status: "unknown",
      fitDays: [],
      missDays: [],
      message: "No availability set",
    };
  }

  // Check both old (blocks) and new (unavailable) formats
  const hasUnavailable = availability.unavailable && Object.keys(availability.unavailable).length > 0;
  const hasBlocks = availability.blocks && Object.keys(availability.blocks).length > 0;

  // If neither format has data, treat as "available for everything"
  if (!hasUnavailable && !hasBlocks) {
    // Availability record exists but no constraints - available for all
    if (!classRow?.days || classRow.days.length === 0) {
      return {
        status: "unknown",
        fitDays: [],
        missDays: [],
        message: "Class has no days",
      };
    }
    const fitDays = classRow.days.map(toDayShort);
    return {
      status: "fits",
      fitDays,
      missDays: [],
      message: fitDays.length === 1 ? `Fits ${fitDays[0]}` : "Fits all days",
    };
  }

  // No class days specified
  if (!classRow?.days || classRow.days.length === 0) {
    return {
      status: "unknown",
      fitDays: [],
      missDays: [],
      message: "Class has no days",
    };
  }

  // Use new format if available, otherwise fall back to legacy
  if (hasUnavailable) {
    return checkWithUnavailableFormat(availability.unavailable, classRow);
  } else {
    return checkWithBlocksFormat(availability.blocks, classRow);
  }
}

/**
 * Check availability using the new "unavailable times" format.
 */
function checkWithUnavailableFormat(unavailable, classRow) {
  const fitDays = [];
  const missDays = [];

  for (const day of classRow.days) {
    const shortDay = toDayShort(day);
    const dayFits = checkDayFitsUnavailable(unavailable, classRow, shortDay);

    if (dayFits) {
      fitDays.push(shortDay);
    } else {
      missDays.push(shortDay);
    }
  }

  return buildResult(fitDays, missDays);
}

/**
 * Check if a class fits a specific day using unavailable format.
 */
function checkDayFitsUnavailable(unavailable, classRow, day) {
  const dayUnavailable = unavailable[day];

  // No unavailable times for this day = fully available
  if (!dayUnavailable) {
    return true;
  }

  // All day unavailable = doesn't fit
  if (dayUnavailable === "all_day") {
    return false;
  }

  // Array of unavailable ranges - check if class overlaps any
  if (!Array.isArray(dayUnavailable)) {
    return true;
  }

  // Get class times for this day
  const classStartTime = getTimeForDay(classRow, day);
  const classEndTime = getEndTimeForDay(classRow, day);

  if (!classStartTime) {
    return false;
  }

  const classStart = parseTimeToMinutes(classStartTime);
  const classEnd = classEndTime
    ? parseTimeToMinutes(classEndTime)
    : classStart + 60; // Default to 1 hour

  if (classStart == null) {
    return false;
  }

  // Check if class overlaps with any unavailable range
  for (const range of dayUnavailable) {
    const unavailStart = timeToMinutes(range.start);
    const unavailEnd = timeToMinutes(range.end);

    if (unavailStart == null || unavailEnd == null) {
      continue;
    }

    if (rangesOverlap(classStart, classEnd, unavailStart, unavailEnd)) {
      return false;
    }
  }

  return true;
}

/**
 * Check availability using the legacy "blocks" format.
 * @deprecated Use unavailable format instead
 */
function checkWithBlocksFormat(blocks, classRow) {
  const fitDays = [];
  const missDays = [];

  for (const day of classRow.days) {
    const shortDay = toDayShort(day);
    const instructorBlocks = blocks[shortDay];

    // No blocks for this day = not available
    if (!instructorBlocks || instructorBlocks.length === 0) {
      missDays.push(shortDay);
      continue;
    }

    // Get class times
    const classStartTime = getTimeForDay(classRow, shortDay);
    const classEndTime = getEndTimeForDay(classRow, shortDay);

    if (!classStartTime) {
      missDays.push(shortDay);
      continue;
    }

    const classStart = parseTimeToMinutes(classStartTime);
    const classEnd = classEndTime
      ? parseTimeToMinutes(classEndTime)
      : classStart + 60;

    if (classStart == null) {
      missDays.push(shortDay);
      continue;
    }

    // Get the time blocks the class spans
    const classBlocks = getBlocksForTimeRange(classStart, classEnd);

    if (classBlocks.length === 0) {
      missDays.push(shortDay);
      continue;
    }

    // Check if instructor is available for all required blocks
    const fits = classBlocks.every((blockId) => instructorBlocks.includes(blockId));
    if (fits) {
      fitDays.push(shortDay);
    } else {
      missDays.push(shortDay);
    }
  }

  return buildResult(fitDays, missDays);
}

/**
 * Build the result object from fit/miss days.
 */
function buildResult(fitDays, missDays) {
  if (fitDays.length === 0) {
    return {
      status: "none",
      fitDays,
      missDays,
      message: `Not available ${missDays.join(", ")}`,
    };
  }

  if (missDays.length === 0) {
    const daysLabel = fitDays.length === 1 ? fitDays[0] : "all days";
    return {
      status: "fits",
      fitDays,
      missDays,
      message: `Fits ${daysLabel}`,
    };
  }

  return {
    status: "partial",
    fitDays,
    missDays,
    message: `${fitDays.join(", ")} only`,
  };
}

/**
 * Get a human-readable description of why availability doesn't fit.
 *
 * @param {Object|null} availability - Instructor availability
 * @param {Object} classRow - Class record
 * @returns {string}
 */
export function getFitReason(availability, classRow) {
  const result = fitsClass(availability, classRow);

  switch (result.status) {
    case "unknown":
      return "No availability yet";
    case "fits":
      return result.fitDays.length === 1
        ? `Fits ${result.fitDays[0]}`
        : "Fits all days";
    case "partial":
      return `${result.fitDays.join(", ")} only`;
    case "none":
      if (classRow?.days?.length === 1) {
        return `Not free ${result.missDays[0]}`;
      }
      return `Not free ${result.missDays.join(" or ")}`;
    default:
      return "";
  }
}

/**
 * Check if an instructor's availability covers any of the class days.
 *
 * @param {Object|null} availability - Instructor availability
 * @param {Object} classRow - Class record
 * @returns {boolean}
 */
export function hasAnyOverlap(availability, classRow) {
  const result = fitsClass(availability, classRow);
  return result.status === "fits" || result.status === "partial";
}

/**
 * Get the time block label for a class's start time.
 *
 * @param {string} timeStr - Time string like "12:00pm"
 * @returns {string|null}
 */
export function getBlockLabel(timeStr) {
  if (!timeStr) return null;

  const minutes = parseTimeToMinutes(timeStr);
  if (minutes == null) return null;

  for (const [_blockId, block] of Object.entries(TIME_BLOCKS)) {
    if (minutes >= block.start && minutes < block.end) {
      return block.label;
    }
  }

  return null;
}

/**
 * Check if an instructor is available for a specific time on a specific day.
 *
 * @param {Object|null} availability - Instructor availability
 * @param {string} day - Day abbreviation (e.g., "Tue")
 * @param {number} startMinutes - Start time in minutes from midnight
 * @param {number} endMinutes - End time in minutes from midnight
 * @returns {boolean}
 */
export function isAvailableForTime(availability, day, startMinutes, endMinutes) {
  if (!availability) return true; // No data = available

  // Check new format first
  if (availability.unavailable) {
    const dayUnavailable = availability.unavailable[day];

    if (!dayUnavailable) return true;
    if (dayUnavailable === "all_day") return false;

    if (Array.isArray(dayUnavailable)) {
      for (const range of dayUnavailable) {
        const unavailStart = timeToMinutes(range.start);
        const unavailEnd = timeToMinutes(range.end);
        if (rangesOverlap(startMinutes, endMinutes, unavailStart, unavailEnd)) {
          return false;
        }
      }
    }

    return true;
  }

  // Fall back to legacy blocks format
  if (availability.blocks) {
    const instructorBlocks = availability.blocks[day] || [];
    if (instructorBlocks.length === 0) return false;

    const neededBlocks = getBlocksForTimeRange(startMinutes, endMinutes);
    return neededBlocks.every((b) => instructorBlocks.includes(b));
  }

  return true;
}
