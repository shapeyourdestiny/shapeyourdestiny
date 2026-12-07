/**
 * Tests for the Plan Algorithm
 * Run with: node lib/availability/plan.test.js
 */

import {
  suggestPlan,
  scoreInstructor,
  calculateWeeklyLoad,
  buildExistingAssignments,
} from "./plan.js";
import { getClassDateRange, rangesOverlapDates } from "../schedule/date-range.js";
import { checkConflicts } from "./conflicts.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Test failed: ${message}`);
  }
}

function runTests() {
  console.log("Running plan algorithm tests...\n");

  // Test 1: calculateWeeklyLoad
  console.log("Test 1: calculateWeeklyLoad");
  {
    const counts = { p1: 5, p2: 10 };
    const drafts = [
      { profileId: "p1", classDays: ["Tue", "Thu"] },
      { profileId: "p1", classDays: ["Mon"] },
    ];

    const load = calculateWeeklyLoad("p1", counts, drafts);
    assert(load === 8, `Expected 8, got ${load}`);

    const load2 = calculateWeeklyLoad("p2", counts, []);
    assert(load2 === 10, `Expected 10, got ${load2}`);

    console.log("  PASS");
  }

  // Test 2: buildExistingAssignments
  console.log("Test 2: buildExistingAssignments");
  {
    const allClasses = [
      {
        id: "c1",
        days: ["Mon", "Wed"],
        time: "12:00pm",
        end_time: "2:00pm",
        schoolName: "School A",
        assignments: [{ profile: { id: "p1" } }],
      },
      {
        id: "c2",
        days: ["Tue"],
        time: "10:00am",
        schoolName: "School B",
        assignments: [{ profile: { id: "p2" } }],
      },
    ];

    const drafts = [
      {
        profileId: "p1",
        classId: "c3",
        classDays: ["Thu"],
        classTime: "1:00pm",
        schoolName: "School C",
      },
    ];

    const assignments = buildExistingAssignments("p1", allClasses, drafts);
    assert(assignments.length === 2, `Expected 2 assignments, got ${assignments.length}`);
    assert(assignments[0].classId === "c1", "First should be c1");
    assert(assignments[1].classId === "c3", "Second should be c3 from draft");

    console.log("  PASS");
  }

  // Test 3: scoreInstructor
  console.log("Test 3: scoreInstructor");
  {
    const instructor = {
      id: "p1",
      full_name: "John",
      district_ids: ["d1", "d2"],
    };

    const classRow = {
      days: ["Tue"],
      time: "12:00pm",
    };

    // Same district: +3, light load: some bonus
    const score1 = scoreInstructor(instructor, classRow, {
      districtId: "d1",
      weeklyLoad: 2,
      maxClasses: 10,
    });
    assert(score1 > 3, `Expected > 3, got ${score1}`);

    // Different district, heavy load
    const score2 = scoreInstructor(instructor, classRow, {
      districtId: "d99",
      weeklyLoad: 9,
      maxClasses: 10,
    });
    assert(score2 < score1, `Expected lower score for heavy load`);

    console.log("  PASS");
  }

  // Test 4: suggestPlan - basic case
  console.log("Test 4: suggestPlan - basic case");
  {
    const classes = [
      {
        id: "c1",
        days: ["Mon", "Wed"],
        time: "12:00pm",
        end_time: "2:00pm",
        districtId: "d1",
        schoolName: "School A",
        slotType: "instructor_1",
      },
    ];

    const instructors = [
      { id: "p1", full_name: "Alice", district_ids: ["d1"] },
      { id: "p2", full_name: "Bob", district_ids: ["d2"] },
    ];

    const availabilityMap = {
      p1: {
        hours: {
          Mon: [{ start: "06:45", end: "17:30" }],
          Wed: [{ start: "06:45", end: "17:30" }],
        },
        max_classes_per_week: 10,
      },
      p2: {
        hours: {
          Mon: [{ start: "06:45", end: "17:30" }],
          Wed: [{ start: "06:45", end: "17:30" }],
        },
        max_classes_per_week: 10,
      },
    };

    const result = suggestPlan(classes, instructors, availabilityMap, [], [], {});

    assert(result.plan.length === 1, `Expected 1 plan entry, got ${result.plan.length}`);
    assert(result.plan[0].profileId === "p1", "Should pick Alice (same district)");
    assert(result.unassignable.length === 0, "No unassignable");

    console.log("  PASS");
  }

  // Test 5: suggestPlan - no one fits
  console.log("Test 5: suggestPlan - no one fits");
  {
    const classes = [
      {
        id: "c1",
        days: ["Fri"],
        time: "12:00pm",
        end_time: "2:00pm",
        districtId: "d1",
        schoolName: "School A",
        slotType: "instructor_1",
      },
    ];

    const instructors = [
      { id: "p1", full_name: "Alice", district_ids: ["d1"] },
    ];

    // Alice only available Mon-Thu
    const availabilityMap = {
      p1: {
        hours: {
          Mon: [{ start: "06:45", end: "17:30" }],
          Tue: [{ start: "06:45", end: "17:30" }],
          Wed: [{ start: "06:45", end: "17:30" }],
          Thu: [{ start: "06:45", end: "17:30" }],
        },
        max_classes_per_week: 10,
      },
    };

    const result = suggestPlan(classes, instructors, availabilityMap, [], [], {});

    assert(result.plan.length === 0, `Expected 0 plan entries, got ${result.plan.length}`);
    assert(result.unassignable.length === 1, `Expected 1 unassignable, got ${result.unassignable.length}`);
    assert(result.unassignable[0].reason.includes("Fri"), `Reason should mention Fri`);

    console.log("  PASS");
  }

  // Test 6: suggestPlan - at max classes
  console.log("Test 6: suggestPlan - instructor at max");
  {
    const classes = [
      {
        id: "c1",
        days: ["Mon"],
        time: "12:00pm",
        end_time: "2:00pm",
        districtId: "d1",
        schoolName: "School A",
        slotType: "instructor_1",
      },
    ];

    const instructors = [
      { id: "p1", full_name: "Alice", district_ids: ["d1"] },
    ];

    const availabilityMap = {
      p1: {
        hours: {
          Mon: [{ start: "06:45", end: "17:30" }],
        },
        max_classes_per_week: 5,
      },
    };

    // Alice is already at max (5)
    const assignmentCounts = { p1: 5 };

    const result = suggestPlan(classes, instructors, availabilityMap, [], [], assignmentCounts);

    assert(result.plan.length === 0, `Expected 0 plan entries`);
    assert(result.unassignable.length === 1, `Expected 1 unassignable`);
    assert(result.unassignable[0].reason.includes("max"), `Reason should mention max`);

    console.log("  PASS");
  }

  // Test 7: Date range - fall class ended, doesn't conflict with spring class
  console.log("Test 7: Fall class ended doesn't conflict with spring");
  {
    // Fall class: Sep 5 - Dec 12, Mon/Wed 12:00-2:00
    const fallClass = {
      id: "fall1",
      days: ["Mon", "Wed"],
      time: "12:00pm",
      end_time: "2:00pm",
      start_date: "2024-09-05",
      end_date: "2024-12-12",
      schoolName: "Fall School",
    };

    // Spring class: Feb 24 - Apr 21, Mon/Wed 12:00-2:00 (same time!)
    const springClass = {
      id: "spring1",
      days: ["Mon", "Wed"],
      time: "12:00pm",
      end_time: "2:00pm",
      start_date: "2025-02-24",
      end_date: "2025-04-21",
      schoolName: "Spring School",
    };

    // Get date ranges
    const fallRange = getClassDateRange(fallClass);
    const springRange = getClassDateRange(springClass);

    assert(fallRange !== null, "Fall range should exist");
    assert(springRange !== null, "Spring range should exist");
    assert(fallRange.start === "2024-09-05", "Fall start date");
    assert(fallRange.end === "2024-12-12", "Fall end date");
    assert(springRange.start === "2025-02-24", "Spring start date");

    // These should NOT overlap
    const overlaps = rangesOverlapDates(fallRange, springRange);
    assert(!overlaps, "Fall and spring classes should NOT overlap date ranges");

    // Using buildExistingAssignments with spring dateWindow should NOT include fall class
    const assignments = buildExistingAssignments("p1", [
      { ...fallClass, assignments: [{ profile: { id: "p1" } }] }
    ], [], springRange);
    assert(assignments.length === 0, "Fall class should not appear in spring window assignments");

    console.log("  PASS");
  }

  // Test 8: Two overlapping spring classes DO conflict
  console.log("Test 8: Overlapping spring classes DO conflict");
  {
    // Spring class 1: Feb 24 - Apr 21
    const spring1 = {
      id: "spring1",
      days: ["Mon", "Wed"],
      time: "12:00pm",
      end_time: "2:00pm",
      start_date: "2025-02-24",
      end_date: "2025-04-21",
      schoolName: "Spring School 1",
    };

    // Spring class 2: Mar 3 - Apr 28 (overlaps with spring1)
    const spring2 = {
      id: "spring2",
      days: ["Mon", "Wed"],
      time: "12:00pm",
      end_time: "2:00pm",
      start_date: "2025-03-03",
      end_date: "2025-04-28",
      schoolName: "Spring School 2",
    };

    const range1 = getClassDateRange(spring1);
    const range2 = getClassDateRange(spring2);

    // These SHOULD overlap
    const overlaps = rangesOverlapDates(range1, range2);
    assert(overlaps, "Two spring classes should overlap date ranges");

    // If instructor is assigned to spring1, they should conflict with spring2
    const existingAssignments = [{
      classId: spring1.id,
      days: spring1.days,
      time: spring1.time,
      end_time: spring1.end_time,
      schoolName: spring1.schoolName,
    }];

    const conflictResult = checkConflicts("p1", spring2, existingAssignments);
    assert(conflictResult.hasConflict, "Spring classes at same time should conflict");
    assert(conflictResult.conflicts[0].conflictDays.includes("Mon"), "Mon should be a conflict day");
    assert(conflictResult.conflicts[0].conflictDays.includes("Wed"), "Wed should be a conflict day");

    console.log("  PASS");
  }

  // Test 9: Date range with computed end date (target_sessions)
  console.log("Test 9: Date range computed from target_sessions");
  {
    // Class with target_sessions instead of end_date
    const cls = {
      id: "c1",
      days: ["Tue", "Thu"],
      time: "2:00pm",
      end_time: "3:00pm",
      start_date: "2025-02-24",
      target_sessions: 10, // 10 sessions per day = 20 total sessions
    };

    const range = getClassDateRange(cls);
    assert(range !== null, "Range should be computed");
    assert(range.start === "2025-02-24", "Start should be Feb 24");
    // End should be computed from target_sessions
    assert(range.end !== null, "End should be computed");
    assert(range.end > range.start, "End should be after start");

    console.log("  PASS");
  }

  // Test 10: Class with instructors_needed: 3
  console.log("Test 10: Class with instructors_needed: 3");
  {
    const classes = [
      {
        id: "c1",
        days: ["Mon", "Wed"],
        time: "12:00pm",
        end_time: "2:00pm",
        districtId: "d1",
        schoolName: "School A",
        slotType: "instructor_1",
        instructors_needed: 3,
      },
      {
        id: "c1",
        days: ["Mon", "Wed"],
        time: "12:00pm",
        end_time: "2:00pm",
        districtId: "d1",
        schoolName: "School A",
        slotType: "instructor_2",
        instructors_needed: 3,
      },
      {
        id: "c1",
        days: ["Mon", "Wed"],
        time: "12:00pm",
        end_time: "2:00pm",
        districtId: "d1",
        schoolName: "School A",
        slotType: "instructor_3",
        instructors_needed: 3,
      },
    ];

    const instructors = [
      { id: "p1", full_name: "Alice", district_ids: ["d1"] },
      { id: "p2", full_name: "Bob", district_ids: ["d1"] },
      { id: "p3", full_name: "Carol", district_ids: ["d1"] },
    ];

    const availabilityMap = {
      p1: {
        hours: {
          Mon: [{ start: "06:45", end: "17:30" }],
          Wed: [{ start: "06:45", end: "17:30" }],
        },
        max_classes_per_week: 10,
      },
      p2: {
        hours: {
          Mon: [{ start: "06:45", end: "17:30" }],
          Wed: [{ start: "06:45", end: "17:30" }],
        },
        max_classes_per_week: 10,
      },
      p3: {
        hours: {
          Mon: [{ start: "06:45", end: "17:30" }],
          Wed: [{ start: "06:45", end: "17:30" }],
        },
        max_classes_per_week: 10,
      },
    };

    const result = suggestPlan(classes, instructors, availabilityMap, [], [], {});

    assert(result.plan.length === 3, `Expected 3 plan entries, got ${result.plan.length}`);

    // Check that 3 different people are assigned
    const assignedProfiles = new Set(result.plan.map(p => p.profileId));
    assert(assignedProfiles.size === 3, `Expected 3 different instructors, got ${assignedProfiles.size}`);

    // Check that all 3 slots are assigned
    const assignedSlots = new Set(result.plan.map(p => p.slotType));
    assert(assignedSlots.has("instructor_1"), "Should have instructor_1");
    assert(assignedSlots.has("instructor_2"), "Should have instructor_2");
    assert(assignedSlots.has("instructor_3"), "Should have instructor_3");

    console.log("  PASS");
  }

  console.log("\n All tests passed!");
}

// Run if executed directly
runTests();
