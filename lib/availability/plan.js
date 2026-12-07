/**
 * Automatic Assignment Planning
 * =============================
 * Suggests instructor assignments for classes needing coverage.
 * Uses availability, conflicts, and scoring to pick best fits.
 */

import { fitsClass } from "./match";
import { checkConflicts } from "./conflicts";
import { toDayShort } from "./blocks";
import { getClassDateRange, rangesOverlapDates, isClassActiveOn } from "../schedule/date-range";

/**
 * Calculate weekly load for an instructor including drafts
 *
 * @param {string} profileId - Instructor ID
 * @param {Object} assignmentCounts - Current assignment counts { profileId: count }
 * @param {Array} draftPlan - Current draft plan entries
 * @returns {number}
 */
export function calculateWeeklyLoad(profileId, assignmentCounts, draftPlan = []) {
  const baseCount = assignmentCounts[profileId] || 0;

  // Count days in draft for this instructor
  let draftDays = 0;
  for (const draft of draftPlan) {
    if (draft.profileId === profileId) {
      draftDays += draft.classDays?.length || 1;
    }
  }

  return baseCount + draftDays;
}

/**
 * Build existing assignments list for conflict checking.
 * Uses date range filtering when a dateWindow is provided.
 *
 * @param {string} profileId - Instructor ID
 * @param {Array} allClasses - All classes with assignments
 * @param {Array} draftPlan - Current draft entries
 * @param {{ start: string, end: string }} dateWindow - Optional date window for filtering
 * @returns {Array}
 */
export function buildExistingAssignments(profileId, allClasses, draftPlan = [], dateWindow = null) {
  const assignments = [];

  // Add existing class assignments
  for (const cls of allClasses) {
    // If dateWindow provided, filter by overlap
    if (dateWindow) {
      const classRange = getClassDateRange(cls);
      if (!classRange || !rangesOverlapDates(classRange, dateWindow)) continue;
    } else {
      // No dateWindow - filter by active today (legacy behavior)
      if (!isClassActiveOn(cls)) continue;
    }

    for (const assignment of cls.assignments || []) {
      if (assignment.profile?.id === profileId) {
        assignments.push({
          classId: cls.id,
          days: cls.days,
          time: cls.time,
          end_time: cls.end_time,
          day_times: cls.day_times,
          schoolName: cls.schoolName || "School",
        });
      }
    }
  }

  // Add draft assignments
  for (const draft of draftPlan) {
    if (draft.profileId === profileId) {
      assignments.push({
        classId: draft.classId,
        days: draft.classDays,
        time: draft.classTime,
        end_time: draft.classEndTime,
        day_times: draft.classDayTimes,
        schoolName: draft.schoolName,
      });
    }
  }

  return assignments;
}

/**
 * Score an instructor for a class assignment
 * Higher score = better fit
 *
 * @param {Object} instructor - Instructor profile with availability
 * @param {Object} classRow - Class to assign
 * @param {Object} context - { districtId, schoolName, weeklyLoad, maxClasses }
 * @returns {number}
 */
export function scoreInstructor(instructor, classRow, context) {
  let score = 0;

  // Same district: +3
  if (instructor.district_ids?.includes(context.districtId)) {
    score += 3;
  }

  // Same school preference (if they've taught there before): +2
  // For now, we use district match as proxy

  // Lightest load gets bonus: +1 for each class below max
  const maxClasses = context.maxClasses || 15;
  const loadRoom = maxClasses - context.weeklyLoad;
  if (loadRoom > 0) {
    // Normalize to 0-2 points based on how much room they have
    score += Math.min(2, loadRoom / 5);
  }

  // Penalize if approaching max (-2 if within 2 of max)
  if (maxClasses - context.weeklyLoad <= 2) {
    score -= 2;
  }

  return score;
}

/**
 * Explain why no instructor fits a class
 *
 * @param {Object} classRow - Class needing assignment
 * @param {Array} instructors - All instructors with availability
 * @param {Object} availabilityMap - { profileId: availability }
 * @param {Array} allClasses - All classes for conflict check
 * @param {Array} draftPlan - Current draft
 * @param {Object} assignmentCounts - Current load counts
 * @returns {string}
 */
export function explainNoFit(classRow, instructors, availabilityMap, allClasses, draftPlan, assignmentCounts) {
  const reasons = {
    noAvailability: 0,
    notFit: 0,
    conflict: 0,
    atMax: 0,
  };

  for (const instructor of instructors) {
    const availability = availabilityMap[instructor.id];

    if (!availability || !availability.hours || Object.keys(availability.hours).length === 0) {
      reasons.noAvailability++;
      continue;
    }

    const fitResult = fitsClass(availability, classRow);
    if (fitResult.status !== "fits") {
      reasons.notFit++;
      continue;
    }

    const existingAssignments = buildExistingAssignments(instructor.id, allClasses, draftPlan);
    const conflictResult = checkConflicts(instructor.id, classRow, existingAssignments);
    if (conflictResult.hasConflict) {
      reasons.conflict++;
      continue;
    }

    const weeklyLoad = calculateWeeklyLoad(instructor.id, assignmentCounts, draftPlan);
    const maxClasses = availability.max_classes_per_week || 15;
    if (weeklyLoad >= maxClasses) {
      reasons.atMax++;
      continue;
    }
  }

  // Build explanation from most common reason
  const total = instructors.length;

  if (reasons.noAvailability === total) {
    return "No one has availability set";
  }

  if (reasons.notFit > 0 && reasons.notFit >= total - reasons.noAvailability) {
    const days = classRow.days?.map(toDayShort).join("/") || "these days";
    return `No one available ${days} at this time`;
  }

  if (reasons.conflict > 0) {
    return `${reasons.conflict} instructor${reasons.conflict > 1 ? "s" : ""} already teaching`;
  }

  if (reasons.atMax > 0) {
    return `Everyone who fits is at max classes`;
  }

  return "No instructors available";
}

/**
 * Suggest a plan for assigning instructors to classes
 *
 * @param {Array} classesNeedingAssignment - Classes without full instructor coverage
 * @param {Array} instructors - All instructors with district_ids
 * @param {Object} availabilityMap - { profileId: availability }
 * @param {Array} existingDrafts - Existing draft assignments
 * @param {Array} allClasses - All classes for conflict checking
 * @param {Object} assignmentCounts - Current weekly load { profileId: count }
 * @returns {{
 *   plan: Array<{classId, slotType, profileId, instructorName, score, reason}>,
 *   unassignable: Array<{classId, slotType, reason}>
 * }}
 */
export function suggestPlan(
  classesNeedingAssignment,
  instructors,
  availabilityMap,
  existingDrafts = [],
  allClasses = [],
  assignmentCounts = {}
) {
  const plan = [];
  const unassignable = [];

  // Convert existing drafts to plan format
  const draftPlan = existingDrafts.map((d) => ({
    classId: d.class_id,
    slotType: d.slot_type,
    profileId: d.profile_id,
    classDays: d.classDays,
    classTime: d.classTime,
    classEndTime: d.classEndTime,
    classDayTimes: d.classDayTimes,
    schoolName: d.schoolName,
  }));

  // Sort classes: fewest fits first, then soonest start date
  const classesWithFitCount = classesNeedingAssignment.map((cls) => {
    let fitCount = 0;
    for (const instructor of instructors) {
      const availability = availabilityMap[instructor.id];
      if (!availability) continue;

      const fitResult = fitsClass(availability, cls);
      if (fitResult.status === "fits") {
        fitCount++;
      }
    }
    return { cls, fitCount };
  });

  classesWithFitCount.sort((a, b) => {
    // Fewest fits first (hardest to fill)
    if (a.fitCount !== b.fitCount) {
      return a.fitCount - b.fitCount;
    }
    // Then soonest start date
    const dateA = a.cls.start_date || "9999";
    const dateB = b.cls.start_date || "9999";
    return dateA.localeCompare(dateB);
  });

  // Process each class
  for (const { cls } of classesWithFitCount) {
    const slotType = cls.slotType || "instructor_1";

    // Skip if already in draft
    const alreadyDrafted = draftPlan.some(
      (d) => d.classId === cls.id && d.slotType === slotType
    );
    if (alreadyDrafted) continue;

    // Find eligible instructors
    const eligible = [];

    for (const instructor of instructors) {
      const availability = availabilityMap[instructor.id];

      // Must have availability set
      if (!availability || !availability.hours || Object.keys(availability.hours).length === 0) {
        continue;
      }

      // Must fit all days
      const fitResult = fitsClass(availability, cls);
      if (fitResult.status !== "fits") {
        continue;
      }

      // Must not conflict with existing assignments or draft
      const existingAssignments = buildExistingAssignments(instructor.id, allClasses, draftPlan);
      const conflictResult = checkConflicts(instructor.id, cls, existingAssignments);
      if (conflictResult.hasConflict) {
        continue;
      }

      // Must not be at max
      const weeklyLoad = calculateWeeklyLoad(instructor.id, assignmentCounts, draftPlan);
      const maxClasses = availability.max_classes_per_week || 15;
      if (weeklyLoad >= maxClasses) {
        continue;
      }

      // Score the instructor
      const score = scoreInstructor(instructor, cls, {
        districtId: cls.districtId,
        schoolName: cls.schoolName,
        weeklyLoad,
        maxClasses,
      });

      eligible.push({
        instructor,
        score,
        weeklyLoad,
      });
    }

    if (eligible.length === 0) {
      // No one fits - explain why
      const reason = explainNoFit(
        cls,
        instructors,
        availabilityMap,
        allClasses,
        draftPlan,
        assignmentCounts
      );

      unassignable.push({
        classId: cls.id,
        slotType,
        reason,
        schoolName: cls.schoolName,
        program: cls.program,
        days: cls.days,
        time: cls.time,
      });
      continue;
    }

    // Sort by score descending, then by load ascending
    eligible.sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return a.weeklyLoad - b.weeklyLoad;
    });

    // Pick the best
    const best = eligible[0];

    const planEntry = {
      classId: cls.id,
      slotType,
      profileId: best.instructor.id,
      instructorName: best.instructor.full_name,
      score: best.score,
      reason: null,
      schoolName: cls.schoolName,
      program: cls.program,
      days: cls.days,
      time: cls.time,
      classDays: cls.days,
      classTime: cls.time,
      classEndTime: cls.end_time,
      classDayTimes: cls.day_times,
    };

    plan.push(planEntry);

    // Add to draft plan for subsequent conflict checking
    draftPlan.push({
      classId: cls.id,
      slotType,
      profileId: best.instructor.id,
      classDays: cls.days,
      classTime: cls.time,
      classEndTime: cls.end_time,
      classDayTimes: cls.day_times,
      schoolName: cls.schoolName,
    });
  }

  return { plan, unassignable };
}

/**
 * Find classes that need an instructor.
 * Filters out classes that have already ended.
 *
 * @param {Object} scheduleData - From getScheduleData
 * @param {{ start: string, end: string }} dateWindow - Optional date window for filtering
 * @returns {Array} Classes needing instructor_1 or instructor_2
 */
export function findClassesNeedingInstructors(scheduleData, dateWindow = null) {
  const needsInstructor = [];
  const today = new Date().toISOString().split("T")[0];

  for (const district of scheduleData.districts || []) {
    for (const school of district.schools || []) {
      for (const cls of school.classes || []) {
        // Filter by date window if provided
        if (dateWindow) {
          const classRange = getClassDateRange(cls);
          if (!classRange || !rangesOverlapDates(classRange, dateWindow)) continue;
        } else {
          // Filter out ended classes (use isClassActiveOn with today)
          if (!isClassActiveOn(cls, today)) continue;
        }

        const hasInstructor1 = cls.assignments?.some(
          (a) => a.slotType === "instructor_1" && a.profile?.id
        );

        if (!hasInstructor1) {
          needsInstructor.push({
            ...cls,
            slotType: "instructor_1",
            districtId: district.id,
            districtName: district.name,
            schoolName: school.name,
          });
        }

        // For now, only check instructor_1
        // Can expand to instructor_2 if needed
      }
    }
  }

  return needsInstructor;
}

/**
 * Flatten all classes from schedule data
 *
 * @param {Object} scheduleData - From getScheduleData
 * @returns {Array}
 */
export function flattenAllClasses(scheduleData) {
  const all = [];

  for (const district of scheduleData.districts || []) {
    for (const school of district.schools || []) {
      for (const cls of school.classes || []) {
        all.push({
          ...cls,
          districtId: district.id,
          districtName: district.name,
          schoolName: school.name,
        });
      }
    }
  }

  return all;
}
