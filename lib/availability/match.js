/**
 * Availability Matching Logic
 * ===========================
 * Functions to check if an instructor's availability fits a class schedule.
 */

import {
  TIME_BLOCKS,
  toDayShort,
  getBlocksForTimeRange,
} from "./blocks";
import { parseTimeToMinutes, getTimeForDay, getEndTimeForDay } from "../schedule/class-times";

/**
 * Check if an instructor's availability fits a class.
 *
 * @param {Object|null} availability - Instructor availability record (or null if not set)
 *   Shape: { blocks: { "Mon": ["morning", "midday"], "Tue": ["after_school"], ... } }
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
  // No availability set
  if (!availability || !availability.blocks || Object.keys(availability.blocks).length === 0) {
    return {
      status: "unknown",
      fitDays: [],
      missDays: [],
      message: "No availability set",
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

  const availableBlocks = availability.blocks;
  const fitDays = [];
  const missDays = [];

  for (const day of classRow.days) {
    const shortDay = toDayShort(day);
    const dayFits = checkDayFits(availableBlocks, classRow, shortDay);

    if (dayFits) {
      fitDays.push(shortDay);
    } else {
      missDays.push(shortDay);
    }
  }

  // Determine overall status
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

  // Partial fit
  return {
    status: "partial",
    fitDays,
    missDays,
    message: `${fitDays.join(", ")} only`,
  };
}

/**
 * Check if availability covers a class on a specific day.
 *
 * @param {Object} availableBlocks - Availability blocks object
 * @param {Object} classRow - Class record
 * @param {string} day - Day abbreviation (e.g., "Tue")
 * @returns {boolean}
 */
function checkDayFits(availableBlocks, classRow, day) {
  // Get the instructor's available blocks for this day
  const instructorBlocks = availableBlocks[day];
  if (!instructorBlocks || instructorBlocks.length === 0) {
    return false;
  }

  // Get the class times for this day
  const classStartTime = getTimeForDay(classRow, day);
  const classEndTime = getEndTimeForDay(classRow, day);

  // If we don't have class times, we can't determine fit
  if (!classStartTime) {
    return false;
  }

  // Convert to minutes
  const startMinutes = parseTimeToMinutes(classStartTime);
  const endMinutes = classEndTime
    ? parseTimeToMinutes(classEndTime)
    : startMinutes + 60; // Default to 1 hour if no end time

  if (startMinutes == null) {
    return false;
  }

  // Get the time blocks the class spans
  const classBlocks = getBlocksForTimeRange(startMinutes, endMinutes);

  if (classBlocks.length === 0) {
    // Class is outside all defined blocks (e.g., very early morning or evening)
    return false;
  }

  // Check if instructor is available for all required blocks
  return classBlocks.every((blockId) => instructorBlocks.includes(blockId));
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
      // Provide more specific reason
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
