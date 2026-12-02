/**
 * Availability Matching Logic
 * ===========================
 * Functions to check if an instructor's availability fits a class schedule.
 *
 * Uses the "hours you can teach" model:
 * - Instructors set time ranges when they CAN work
 * - A class fits if it falls fully inside one of their available ranges
 */

import {
  toDayShort,
  timeToMinutes,
  rangeContains,
  minutesToTime,
  getBlocksForTimeRange,
} from "./blocks";
import { parseTimeToMinutes, getTimeForDay, getEndTimeForDay } from "../schedule/class-times";

/**
 * Check if an instructor's availability fits a class.
 *
 * @param {Object|null} availability - Instructor availability record (or null if not set)
 *   Shape: { hours: { "Mon": [{start:"06:45",end:"17:30"}], ... } }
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
  if (!availability) {
    return {
      status: "unknown",
      fitDays: [],
      missDays: [],
      message: "No availability set",
    };
  }

  // Check which format we have
  const hasHours = availability.hours && Object.keys(availability.hours).length > 0;
  const hasUnavailable = availability.unavailable && Object.keys(availability.unavailable).length > 0;
  const hasBlocks = availability.blocks && Object.keys(availability.blocks).length > 0;

  // No data at all
  if (!hasHours && !hasUnavailable && !hasBlocks) {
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

  // Use hours format if available
  if (hasHours) {
    return checkWithHoursFormat(availability.hours, classRow);
  }

  // Fall back to unavailable format
  if (hasUnavailable) {
    return checkWithUnavailableFormat(availability.unavailable, classRow);
  }

  // Fall back to legacy blocks format
  return checkWithBlocksFormat(availability.blocks, classRow);
}

/**
 * Check availability using the new "hours" format.
 */
function checkWithHoursFormat(hours, classRow) {
  const fitDays = [];
  const missDays = [];
  const messages = [];

  for (const day of classRow.days) {
    const shortDay = toDayShort(day);
    const result = checkDayFitsHours(hours, classRow, shortDay);

    if (result.fits) {
      fitDays.push(shortDay);
    } else {
      missDays.push(shortDay);
      if (result.message) {
        messages.push(result.message);
      }
    }
  }

  return buildResult(fitDays, missDays, messages);
}

/**
 * Check if a class fits a specific day using hours format.
 */
function checkDayFitsHours(hours, classRow, day) {
  const dayHours = hours[day];

  // Day not set = not available
  if (!dayHours || !Array.isArray(dayHours) || dayHours.length === 0) {
    return { fits: false, message: `Not available ${day}s` };
  }

  // Get class times for this day
  const classStartTime = getTimeForDay(classRow, day);
  const classEndTime = getEndTimeForDay(classRow, day);

  if (!classStartTime) {
    return { fits: false, message: null };
  }

  const classStart = parseTimeToMinutes(classStartTime);
  const classEnd = classEndTime
    ? parseTimeToMinutes(classEndTime)
    : classStart + 60; // Default to 1 hour

  if (classStart == null) {
    return { fits: false, message: null };
  }

  // Check if class falls fully inside any available range
  for (const range of dayHours) {
    const availStart = timeToMinutes(range.start);
    const availEnd = timeToMinutes(range.end);

    if (availStart == null || availEnd == null) {
      continue;
    }

    if (rangeContains(classStart, classEnd, availStart, availEnd)) {
      return { fits: true };
    }
  }

  // Class doesn't fit - generate helpful message
  const firstRange = dayHours[0];
  const availStart = timeToMinutes(firstRange.start);
  const classStartMins = classStart;

  if (classStartMins < availStart) {
    return {
      fits: false,
      message: `Available ${day} from ${minutesToTime(availStart)}`,
    };
  }

  return { fits: false, message: `Not available for this time ${day}` };
}

/**
 * Check availability using the "unavailable" format.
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

  return buildResult(fitDays, missDays, []);
}

function checkDayFitsUnavailable(unavailable, classRow, day) {
  const dayUnavailable = unavailable[day];

  if (!dayUnavailable) return true;
  if (dayUnavailable === "all_day") return false;

  if (!Array.isArray(dayUnavailable)) return true;

  const classStartTime = getTimeForDay(classRow, day);
  const classEndTime = getEndTimeForDay(classRow, day);

  if (!classStartTime) return false;

  const classStart = parseTimeToMinutes(classStartTime);
  const classEnd = classEndTime
    ? parseTimeToMinutes(classEndTime)
    : classStart + 60;

  if (classStart == null) return false;

  for (const range of dayUnavailable) {
    const unavailStart = timeToMinutes(range.start);
    const unavailEnd = timeToMinutes(range.end);

    if (unavailStart == null || unavailEnd == null) continue;

    // Check overlap
    if (classStart < unavailEnd && classEnd > unavailStart) {
      return false;
    }
  }

  return true;
}

/**
 * Check availability using the legacy "blocks" format.
 */
function checkWithBlocksFormat(blocks, classRow) {

  const fitDays = [];
  const missDays = [];

  for (const day of classRow.days) {
    const shortDay = toDayShort(day);
    const instructorBlocks = blocks[shortDay];

    if (!instructorBlocks || instructorBlocks.length === 0) {
      missDays.push(shortDay);
      continue;
    }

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

    const classBlocks = getBlocksForTimeRange(classStart, classEnd);

    if (classBlocks.length === 0) {
      missDays.push(shortDay);
      continue;
    }

    const fits = classBlocks.every((blockId) => instructorBlocks.includes(blockId));
    if (fits) {
      fitDays.push(shortDay);
    } else {
      missDays.push(shortDay);
    }
  }

  return buildResult(fitDays, missDays, []);
}

/**
 * Build the result object from fit/miss days.
 */
function buildResult(fitDays, missDays, messages) {
  if (fitDays.length === 0) {
    // Use first specific message if available
    const message = messages[0] || `Not available ${missDays.join(", ")}`;
    return {
      status: "none",
      fitDays,
      missDays,
      message,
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

  // Partial - use specific message if available
  const message = messages[0] || `${fitDays.join(", ")} only`;
  return {
    status: "partial",
    fitDays,
    missDays,
    message,
  };
}

/**
 * Get a human-readable description of why availability doesn't fit.
 */
export function getFitReason(availability, classRow) {
  const result = fitsClass(availability, classRow);
  return result.message;
}

/**
 * Check if an instructor's availability covers any of the class days.
 */
export function hasAnyOverlap(availability, classRow) {
  const result = fitsClass(availability, classRow);
  return result.status === "fits" || result.status === "partial";
}

/**
 * Check if an instructor is available for a specific time on a specific day.
 */
export function isAvailableForTime(availability, day, startMinutes, endMinutes) {
  if (!availability) return false;

  // Check hours format first
  if (availability.hours) {
    const dayHours = availability.hours[day];
    if (!dayHours || dayHours.length === 0) return false;

    for (const range of dayHours) {
      const availStart = timeToMinutes(range.start);
      const availEnd = timeToMinutes(range.end);
      if (rangeContains(startMinutes, endMinutes, availStart, availEnd)) {
        return true;
      }
    }
    return false;
  }

  // Check unavailable format
  if (availability.unavailable) {
    const dayUnavailable = availability.unavailable[day];
    if (!dayUnavailable) return true;
    if (dayUnavailable === "all_day") return false;

    if (Array.isArray(dayUnavailable)) {
      for (const range of dayUnavailable) {
        const unavailStart = timeToMinutes(range.start);
        const unavailEnd = timeToMinutes(range.end);
        if (startMinutes < unavailEnd && endMinutes > unavailStart) {
          return false;
        }
      }
    }
    return true;
  }

  // Check blocks format
  if (availability.blocks) {
    const instructorBlocks = availability.blocks[day] || [];
    if (instructorBlocks.length === 0) return false;

    const neededBlocks = getBlocksForTimeRange(startMinutes, endMinutes);
    return neededBlocks.every((b) => instructorBlocks.includes(b));
  }

  return false;
}

// =====================
// Tests
// =====================

export function runMatchTests() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(`Test failed: ${message}`);
  };

  // Test 1: Full day availability
  const avail1 = { hours: { Mon: [{ start: "06:45", end: "17:30" }] } };
  const class1 = { days: ["Mon"], time: "12:00pm", end_time: "2:00pm" };
  const result1 = fitsClass(avail1, class1);
  assert(result1.status === "fits", "Full day should fit");

  // Test 2: Range exactly matches class
  const avail2 = { hours: { Tue: [{ start: "12:00", end: "14:00" }] } };
  const class2 = { days: ["Tue"], time: "12:00pm", end_time: "2:00pm" };
  const result2 = fitsClass(avail2, class2);
  assert(result2.status === "fits", "Exact range should fit");

  // Test 3: Class starts before available range
  const avail3 = { hours: { Wed: [{ start: "13:00", end: "17:30" }] } };
  const class3 = { days: ["Wed"], time: "12:00pm", end_time: "2:00pm" };
  const result3 = fitsClass(avail3, class3);
  assert(result3.status === "none", "Class starting before range should not fit");
  assert(result3.message.includes("Available Wed from 1:00 PM"), "Should show available from time");

  // Test 4: Day off
  const avail4 = { hours: { Mon: [{ start: "06:45", end: "17:30" }] } }; // Fri not set
  const class4 = { days: ["Fri"], time: "12:00pm", end_time: "2:00pm" };
  const result4 = fitsClass(avail4, class4);
  assert(result4.status === "none", "Day off should not fit");
  assert(result4.message.includes("Not available Fris"), "Should say not available");

  // Test 5: Two ranges with gap, class falls in gap
  const avail5 = {
    hours: {
      Thu: [
        { start: "06:45", end: "10:00" },
        { start: "14:00", end: "17:30" },
      ],
    },
  };
  const class5 = { days: ["Thu"], time: "11:00am", end_time: "1:00pm" };
  const result5 = fitsClass(avail5, class5);
  assert(result5.status === "none", "Class in gap should not fit");

  // Test 6: Per-day time class
  const avail6 = {
    hours: {
      Tue: [{ start: "12:00", end: "17:30" }],
      Thu: [{ start: "14:00", end: "17:30" }],
    },
  };
  const class6 = {
    days: ["Tue", "Thu"],
    time: "12:00pm",
    end_time: "2:00pm",
    day_times: {
      Tue: { time: "12:00pm", end_time: "2:00pm" },
      Thu: { time: "3:30pm", end_time: "5:00pm" },
    },
  };
  const result6 = fitsClass(avail6, class6);
  assert(result6.status === "fits", "Per-day times should check each day");

  // Test 7: Unknown - no availability set
  const result7 = fitsClass(null, { days: ["Mon"], time: "12:00pm" });
  assert(result7.status === "unknown", "No availability should be unknown");

  console.log("All match tests passed!");
  return true;
}
