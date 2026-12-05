/**
 * Tests for the Plan Algorithm
 * Run with: node lib/availability/plan.test.js
 */

import {
  suggestPlan,
  scoreInstructor,
  calculateWeeklyLoad,
  buildExistingAssignments,
  explainNoFit,
} from "./plan.js";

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

  console.log("\n All tests passed!");
}

// Run if executed directly
runTests();
