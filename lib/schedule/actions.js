"use server";

import { changeAssignment, changeBlockAssignment, findPrematureAssignments, moveToDraft } from "./assignment-changes";
import { logClassAssignment, logAttendanceChange } from "@/lib/instructor-notes/logger";
import {
  createDistrict as createDistrictQuery,
  updateDistrict as updateDistrictQuery,
  createSchool as createSchoolQuery,
  updateSchool as updateSchoolQuery,
  createClass as createClassQuery,
  createClassWithProgram as createClassWithProgramQuery,
  updateClass as updateClassQuery,
  toggleReviewDay as toggleReviewDayQuery,
  deleteDistrict as deleteDistrictQuery,
  deleteSchool as deleteSchoolQuery,
  deleteClass as deleteClassQuery,
  archiveClass as archiveClassQuery,
  unarchiveClass as unarchiveClassQuery,
  getClassWithDetails as getClassWithDetailsQuery,
  getClassHistoryCounts as getClassHistoryCountsQuery,
  checkClassInPaidPayroll as checkClassInPaidPayrollQuery,
  createHoliday as createHolidayQuery,
  deleteHoliday as deleteHolidayQuery,
  createHolidaysBulk as createHolidaysBulkQuery,
  createSessionChange as createSessionChangeQuery,
  createSessionChangesBulk as createSessionChangesBulkQuery,
  updateSessionChange as updateSessionChangeQuery,
  deleteSessionChange as deleteSessionChangeQuery,
  deleteSessionChangesByGroup as deleteSessionChangesByGroupQuery,
} from "./queries";
import { computeClassOccurrences } from "./occurrences";
import { revalidatePath } from "next/cache";
import { programLabel } from "@/lib/programs";

/**
 * Assign an instructor to a class slot.
 * If class hasn't started, creates a draft. If running, requires confirmedLive.
 *
 * @param {string} classId
 * @param {string} profileId
 * @param {string} slotType
 * @param {string|null} weekday
 * @param {boolean} confirmedLive - Required if class has already started
 */
export async function assignInstructorAction(classId, profileId, slotType, weekday = null, confirmedLive = false) {
  const result = await changeAssignment({
    classId,
    slotType,
    profileId,
    weekday,
    confirmedLive,
  });

  if (!result.success && result.error === "CLASS_ALREADY_STARTED") {
    return { error: "CLASS_ALREADY_STARTED", message: result.message };
  }

  if (!result.success) {
    return { error: result.error };
  }

  return { success: true, isDraft: result.isDraft };
}

/**
 * Unassign an instructor from a class slot.
 * If class hasn't started, creates a removal draft. If running, requires confirmedLive.
 *
 * @param {string} classId
 * @param {string} slotType
 * @param {string|null} weekday
 * @param {boolean} confirmedLive - Required if class has already started
 */
export async function unassignInstructorAction(classId, slotType, weekday = null, confirmedLive = false) {
  const result = await changeAssignment({
    classId,
    slotType,
    profileId: null,
    weekday,
    confirmedLive,
  });

  if (!result.success && result.error === "CLASS_ALREADY_STARTED") {
    return { error: "CLASS_ALREADY_STARTED", message: result.message };
  }

  if (!result.success) {
    return { error: result.error };
  }

  return { success: true, isDraft: result.isDraft };
}

export async function createDistrictAction(name, color) {
  const result = await createDistrictQuery(name, color);
  revalidatePath("/admin/schedule");
  return result;
}

export async function createSchoolAction(districtId, name, address = null) {
  const result = await createSchoolQuery(districtId, name, address);
  revalidatePath("/admin/schedule");
  return result;
}

export async function createClassAction(schoolId, days, time, startDate = null, numWeeks = 8) {
  const result = await createClassQuery(schoolId, days, time, startDate, numWeeks);
  revalidatePath("/admin/schedule");
  return result;
}

export async function createClassWithProgramAction({
  schoolId,
  program,
  days,
  time,
  endTime,
  dayTimes,
  startDate,
  endDate,
  targetSessions,
  isReviewDay = false,
  hoursPerDay = 1,
  instructorsNeeded = 1,
}) {
  const result = await createClassWithProgramQuery({
    schoolId,
    program,
    days,
    time,
    endTime,
    dayTimes,
    startDate,
    endDate,
    targetSessions,
    isReviewDay,
    hoursPerDay,
    instructorsNeeded,
  });
  revalidatePath("/admin/schedule");
  return result;
}

export async function toggleReviewDayAction(classId, value) {
  const result = await toggleReviewDayQuery(classId, value);
  revalidatePath("/admin/schedule");
  return result;
}

export async function deleteDistrictAction(id) {
  await deleteDistrictQuery(id);
  revalidatePath("/admin/schedule");
}

export async function renameDistrictAction(id, newName) {
  const result = await updateDistrictQuery(id, { name: newName });
  revalidatePath("/admin/schedule");
  return result;
}

export async function updateDistrictColorAction(id, newColor) {
  const result = await updateDistrictQuery(id, { color: newColor });
  revalidatePath("/admin/schedule");
  return result;
}

export async function deleteSchoolAction(id) {
  await deleteSchoolQuery(id);
  revalidatePath("/admin/schedule");
}

export async function updateSchoolAction(id, updates) {
  const result = await updateSchoolQuery(id, updates);
  revalidatePath("/admin/schedule");
  return result;
}

export async function updateClassAction(id, updates) {
  const result = await updateClassQuery(id, updates);
  revalidatePath("/admin/schedule");
  return result;
}

export async function deleteClassAction(id) {
  await deleteClassQuery(id);
  revalidatePath("/admin/schedule");
}

// Note: addInstructorToDistrictAction and removeInstructorFromDistrictAction were removed
// as part of the instructor profile redesign. Districts are no longer used to classify instructors.

export async function createHolidayAction(date, name, districtId = null, schoolId = null, timePeriod = 'all_day') {
  const result = await createHolidayQuery(date, name, districtId, schoolId, timePeriod);
  revalidatePath("/admin/schedule");
  return result;
}

export async function deleteHolidayAction(id) {
  await deleteHolidayQuery(id);
  revalidatePath("/admin/schedule");
}

export async function addTypicalHolidaysAction(schoolYear) {
  // schoolYear is the starting year, e.g., 2024 for 2024-2025 school year
  const holidays = generateTypicalSchoolHolidays(schoolYear);
  const result = await createHolidaysBulkQuery(holidays);
  revalidatePath("/admin/schedule");
  return result;
}

/**
 * Generate typical US school holidays for a given school year
 * @param {number} startYear - The starting year of the school year (e.g., 2024 for 2024-2025)
 * @returns {Array} Array of holiday objects with date, name, district_id (null for global)
 */
function generateTypicalSchoolHolidays(startYear) {
  const endYear = startYear + 1;
  const holidays = [];

  // Helper to get nth occurrence of a weekday in a month
  // weekday: 0 = Sunday, 1 = Monday, etc.
  const getNthWeekdayOfMonth = (year, month, weekday, n) => {
    const firstDay = new Date(year, month, 1);
    let dayOffset = (weekday - firstDay.getDay() + 7) % 7;
    const date = 1 + dayOffset + (n - 1) * 7;
    return new Date(year, month, date);
  };

  // Helper to get last occurrence of a weekday in a month
  const getLastWeekdayOfMonth = (year, month, weekday) => {
    const lastDay = new Date(year, month + 1, 0);
    let dayOffset = (lastDay.getDay() - weekday + 7) % 7;
    return new Date(year, month, lastDay.getDate() - dayOffset);
  };

  // Format date as YYYY-MM-DD
  const formatDate = (date) => {
    return date.toISOString().split("T")[0];
  };

  // Labor Day - First Monday of September
  const laborDay = getNthWeekdayOfMonth(startYear, 8, 1, 1);
  holidays.push({ date: formatDate(laborDay), name: "Labor Day", district_id: null });

  // Columbus Day / Indigenous Peoples' Day - Second Monday of October
  const columbusDay = getNthWeekdayOfMonth(startYear, 9, 1, 2);
  holidays.push({ date: formatDate(columbusDay), name: "Indigenous Peoples' Day", district_id: null });

  // Veterans Day - November 11 (or observed day if weekend)
  let veteransDay = new Date(startYear, 10, 11);
  if (veteransDay.getDay() === 0) veteransDay.setDate(12); // Sunday -> Monday
  if (veteransDay.getDay() === 6) veteransDay.setDate(10); // Saturday -> Friday
  holidays.push({ date: formatDate(veteransDay), name: "Veterans Day", district_id: null });

  // Thanksgiving Break - Fourth Thursday of November + Friday
  const thanksgiving = getNthWeekdayOfMonth(startYear, 10, 4, 4);
  holidays.push({ date: formatDate(thanksgiving), name: "Thanksgiving Day", district_id: null });
  const dayAfterThanksgiving = new Date(thanksgiving);
  dayAfterThanksgiving.setDate(dayAfterThanksgiving.getDate() + 1);
  holidays.push({ date: formatDate(dayAfterThanksgiving), name: "Day After Thanksgiving", district_id: null });

  // Winter Break - Dec 23 through Jan 3 (typical, schools vary)
  for (let d = 23; d <= 31; d++) {
    holidays.push({ date: `${startYear}-12-${String(d).padStart(2, "0")}`, name: "Winter Break", district_id: null });
  }
  for (let d = 1; d <= 3; d++) {
    holidays.push({ date: `${endYear}-01-${String(d).padStart(2, "0")}`, name: "Winter Break", district_id: null });
  }

  // MLK Day - Third Monday of January
  const mlkDay = getNthWeekdayOfMonth(endYear, 0, 1, 3);
  holidays.push({ date: formatDate(mlkDay), name: "Martin Luther King Jr. Day", district_id: null });

  // Presidents' Day - Third Monday of February
  const presidentsDay = getNthWeekdayOfMonth(endYear, 1, 1, 3);
  holidays.push({ date: formatDate(presidentsDay), name: "Presidents' Day", district_id: null });

  // Spring Break - Typically a week in March or April (using third week of March as default)
  // This varies significantly by district, so we'll add a common window
  const springBreakStart = getNthWeekdayOfMonth(endYear, 2, 1, 3); // Third Monday of March
  for (let i = 0; i < 5; i++) {
    const d = new Date(springBreakStart);
    d.setDate(d.getDate() + i);
    holidays.push({ date: formatDate(d), name: "Spring Break", district_id: null });
  }

  // Memorial Day - Last Monday of May
  const memorialDay = getLastWeekdayOfMonth(endYear, 4, 1);
  holidays.push({ date: formatDate(memorialDay), name: "Memorial Day", district_id: null });

  return holidays;
}

// =============================================================================
// SESSION CHANGES (Absences/Substitutions)
// =============================================================================

/**
 * Create a session change (mark someone out or add a one-time sub)
 */
export async function createSessionChangeAction({
  classId,
  sessionDate,
  slotType,
  absentProfileId = null,
  subProfileId = null,
  reason = null,
  note = null,
  absenceGroupId = null,
}) {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { createClient } = await import("@/lib/supabase/server");

  const result = await createSessionChangeQuery({
    classId,
    sessionDate,
    slotType,
    absentProfileId,
    subProfileId,
    reason,
    note,
    absenceGroupId,
  });

  // Log attendance change
  try {
    const userSupabase = await createClient();
    const { data: { user } } = await userSupabase.auth.getUser();

    // Get school name for the log
    const supabase = createAdminClient();
    const { data: cls } = await supabase
      .from("classes")
      .select("school:school_id (name)")
      .eq("id", classId)
      .single();

    await logAttendanceChange({
      absentProfileId,
      subProfileId,
      date: sessionDate,
      schoolName: cls?.school?.name || "Unknown",
      reason,
      createdBy: user?.id || null,
      isCover: !!subProfileId,
    });
  } catch (logErr) {
    console.error("Error logging attendance change:", logErr);
    // Don't fail the main action
  }

  revalidatePath("/admin/schedule");
  revalidatePath("/instructor");
  return result;
}

/**
 * Create multiple session changes at once (for multi-day absences)
 */
export async function createSessionChangesBulkAction(changes) {
  const result = await createSessionChangesBulkQuery(changes);
  revalidatePath("/admin/schedule");
  revalidatePath("/instructor");
  return result;
}

/**
 * Update a session change (e.g., assign a sub)
 */
export async function updateSessionChangeAction(id, updates) {
  const result = await updateSessionChangeQuery(id, updates);
  revalidatePath("/admin/schedule");
  revalidatePath("/instructor");
  return result;
}

/**
 * Delete a session change (instructor is back)
 */
export async function deleteSessionChangeAction(id) {
  await deleteSessionChangeQuery(id);
  revalidatePath("/admin/schedule");
  revalidatePath("/instructor");
}

/**
 * Delete all session changes in an absence group (instructor is back for multi-day absence)
 */
export async function markInstructorBackAction(absenceGroupId) {
  await deleteSessionChangesByGroupQuery(absenceGroupId);
  revalidatePath("/admin/schedule");
  revalidatePath("/instructor");
}

// =============================================================================
// CLASS NOTES (fetch for admin ClassPanel)
// =============================================================================

/**
 * Fetch class notes for a specific class (for admin ClassPanel).
 */
export async function fetchClassNotesAction(classId, limit = 10) {
  const { getClassNotesForClass } = await import("@/lib/instructor/class-notes");
  return await getClassNotesForClass(classId, limit);
}

/**
 * Fetch 30-day averages for a class (for admin ClassPanel).
 */
export async function fetchClassAveragesAction(classId) {
  const { getClassAverages } = await import("@/lib/instructor/class-notes");
  return await getClassAverages(classId);
}

// =============================================================================
// SESSION REVIEWS (fetch for admin ClassPanel)
// =============================================================================

/**
 * Fetch session reviews for a specific class (for admin ClassPanel).
 */
export async function fetchSessionReviewsAction(classId, limit = 10) {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("session_reviews")
    .select(`
      id,
      session_start,
      session_end,
      classes_taught,
      overall,
      kids_growth,
      support,
      went_well,
      change_next,
      needs,
      submitted_at,
      status,
      profile:profile_id (
        id,
        full_name,
        avatar_url
      ),
      coworkers:session_review_coworkers (
        id,
        coworker_id,
        classes_together,
        rating,
        comment,
        profiles:coworker_id (
          id,
          full_name
        )
      )
    `)
    .eq("class_id", classId)
    .eq("status", "submitted")
    .order("submitted_at", { ascending: false })
    .limit(limit);

  if (error) {
    // Table might not exist yet
    if (!error.message?.includes("does not exist")) {
      console.error("Error fetching session reviews:", error);
    }
    return [];
  }

  return data || [];
}

// =============================================================================
// ASSIGNMENT DRAFTS
// =============================================================================

/**
 * Fetch all current draft assignments
 */
export async function getDraftsAction() {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("assignment_drafts")
    .select(`
      id,
      class_id,
      slot_type,
      weekday,
      profile_id,
      action,
      created_by,
      created_at,
      updated_at,
      profile:profile_id (
        id,
        full_name,
        color
      ),
      creator:created_by (
        id,
        full_name
      )
    `)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching drafts:", error);
    return { error: error.message, drafts: [] };
  }

  return { drafts: data || [] };
}

/**
 * Add a draft assignment (assign action)
 * @param {string} classId - Class ID
 * @param {string} slotType - 'instructor_1' or 'instructor_2'
 * @param {string} profileId - Profile ID to assign
 * @param {string} action - 'assign' (default) or 'remove'
 * @param {string|null} weekday - Specific weekday for per-day assignments
 */
export async function addToDraftAction(classId, slotType, profileId, action = "assign", weekday = null) {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = createAdminClient();
  const userSupabase = await createClient();

  // Get current user
  const { data: { user } } = await userSupabase.auth.getUser();

  // Delete any existing draft for this slot+weekday first
  const deleteQuery = supabase
    .from("assignment_drafts")
    .delete()
    .eq("class_id", classId)
    .eq("slot_type", slotType);

  if (weekday) {
    deleteQuery.eq("weekday", weekday);
  } else {
    deleteQuery.is("weekday", null);
  }

  await deleteQuery;

  const draftData = {
    class_id: classId,
    slot_type: slotType,
    action,
    weekday: weekday || null,
    created_by: user?.id || null,
  };

  // profile_id is required for 'assign', null for 'remove'
  if (action === "assign") {
    draftData.profile_id = profileId;
  } else {
    draftData.profile_id = null;
  }

  // Insert new draft
  const { data, error } = await supabase
    .from("assignment_drafts")
    .insert(draftData)
    .select()
    .single();

  if (error) {
    console.error("Error adding draft:", error);
    return { error: error.message };
  }

  revalidatePath("/admin/instructors");
  return { success: true, draft: data };
}

/**
 * Create a removal draft (shorthand for action='remove')
 * Removes the currently assigned instructor from a slot
 * @param {string} classId
 * @param {string} slotType
 * @param {string|null} weekday - Specific weekday for per-day assignments
 */
export async function createRemovalDraftAction(classId, slotType, weekday = null) {
  return addToDraftAction(classId, slotType, null, "remove", weekday);
}

/**
 * Remove a draft assignment
 */
export async function removeDraftAction(classId, slotType) {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const supabase = createAdminClient();

  const { error } = await supabase
    .from("assignment_drafts")
    .delete()
    .eq("class_id", classId)
    .eq("slot_type", slotType);

  if (error) {
    console.error("Error removing draft:", error);
    return { error: error.message };
  }

  revalidatePath("/admin/instructors");
  return { success: true };
}

/**
 * Clear all draft assignments
 */
export async function clearAllDraftsAction() {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const supabase = createAdminClient();

  const { error } = await supabase
    .from("assignment_drafts")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000"); // Delete all

  if (error) {
    console.error("Error clearing drafts:", error);
    return { error: error.message };
  }

  revalidatePath("/admin/instructors");
  return { success: true };
}

/**
 * Get instructor emails using admin auth API
 * profiles.email doesn't exist - emails are in auth.users
 */
export async function getInstructorEmails(profileIds) {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const supabase = createAdminClient();

  const emails = {};

  for (const profileId of profileIds) {
    try {
      const { data: authUser, error } = await supabase.auth.admin.getUserById(profileId);
      if (!error && authUser?.user?.email) {
        emails[profileId] = authUser.user.email;
      }
    } catch (err) {
      console.error(`Error fetching email for ${profileId}:`, err);
    }
  }

  return emails;
}

/**
 * Apply draft assignments - creates real assignments and optionally sends emails
 * Uses RPC for atomic apply with state capture for proper undo
 */
export async function applyDraftsAction(draftIds, sendEmails = false) {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = createAdminClient();
  const userSupabase = await createClient();

  // Get current user
  const { data: { user } } = await userSupabase.auth.getUser();

  // Fetch drafts before applying (need details for emails)
  const { data: drafts, error: fetchError } = await supabase
    .from("assignment_drafts")
    .select(`
      id,
      class_id,
      slot_type,
      profile_id,
      action,
      profile:profile_id (
        id,
        full_name
      )
    `)
    .in("id", draftIds);

  if (fetchError) {
    console.error("Error fetching drafts:", fetchError);
    return { error: fetchError.message };
  }

  if (!drafts || drafts.length === 0) {
    return { error: "No drafts found to apply" };
  }

  // Also fetch current assignments for classes being modified (for removal emails)
  const classIds = [...new Set(drafts.map((d) => d.class_id))];
  const { data: currentAssignments } = await supabase
    .from("class_assignments")
    .select(`
      class_id,
      slot_type,
      profile_id,
      profile:profile_id (
        id,
        full_name
      )
    `)
    .in("class_id", classIds);

  // Build lookup for current assignments
  const currentAssignmentMap = {};
  for (const a of currentAssignments || []) {
    const key = `${a.class_id}:${a.slot_type}`;
    currentAssignmentMap[key] = a;
  }

  // Apply using RPC for atomic operation with state capture
  const { data: rpcResult, error: rpcError } = await supabase
    .rpc("apply_assignment_drafts", {
      p_draft_ids: draftIds,
      p_applied_by: user?.id || null,
    });

  if (rpcError) {
    console.error("Error applying drafts:", rpcError);
    return { error: rpcError.message };
  }

  const result = rpcResult?.[0];
  const batchId = result?.batch_id;
  const appliedCount = result?.applied_count || 0;
  const removedCount = result?.removed_count || 0;

  // Send emails if requested
  if (sendEmails) {
    const { sendAssignmentUpdateEmail } = await import("@/lib/email");

    // Fetch class details
    const { data: classes } = await supabase
      .from("classes")
      .select(`
        id,
        days,
        time,
        end_time,
        day_times,
        program,
        start_date,
        end_date,
        school:school_id (
          name,
          address,
          district:district_id (name)
        )
      `)
      .in("id", classIds);

    const classMap = {};
    for (const cls of classes || []) {
      classMap[cls.id] = cls;
    }

    // Group changes by instructor
    const byInstructor = {};

    for (const draft of drafts) {
      const cls = classMap[draft.class_id];
      if (!cls) continue;

      const action = draft.action || "assign";
      const key = `${draft.class_id}:${draft.slot_type}`;
      const currentAssignment = currentAssignmentMap[key];

      if (action === "assign" && draft.profile_id) {
        // This instructor is being added
        if (!byInstructor[draft.profile_id]) {
          byInstructor[draft.profile_id] = {
            profile: draft.profile,
            added: [],
            removed: [],
          };
        }

        // If draft is for a specific weekday, only show that day
        let assignedDays, assignedTime, assignedEndTime, assignedDayTimes;
        if (draft.weekday) {
          // Assigned to specific day only
          assignedDays = draft.weekday;
          // Get time for that specific day
          const dayData = cls.day_times?.[draft.weekday] || {};
          assignedTime = dayData.time || cls.time || "";
          assignedEndTime = dayData.end_time || cls.end_time || "";
          assignedDayTimes = null; // No varying times for single day
        } else {
          // Assigned to all days
          assignedDays = cls.days?.join(", ") || "";
          assignedTime = cls.time || "";
          assignedEndTime = cls.end_time || "";
          assignedDayTimes = cls.day_times || null;
        }

        byInstructor[draft.profile_id].added.push({
          school: cls.school?.name || "School",
          address: cls.school?.address || "",
          district: cls.school?.district?.name || "",
          program: cls.program || "Wellness",
          days: assignedDays,
          time: assignedTime,
          endTime: assignedEndTime,
          dayTimes: assignedDayTimes,
          startDate: cls.start_date || "",
          endDate: cls.end_date || "",
        });

        // If replacing someone, they get a removal
        if (currentAssignment?.profile_id && currentAssignment.profile_id !== draft.profile_id) {
          const removedProfileId = currentAssignment.profile_id;
          if (!byInstructor[removedProfileId]) {
            byInstructor[removedProfileId] = {
              profile: currentAssignment.profile,
              added: [],
              removed: [],
            };
          }
          // Use specific weekday if applicable
          const removedDays = draft.weekday || cls.days?.join(", ") || "";
          const dayData = draft.weekday ? (cls.day_times?.[draft.weekday] || {}) : {};
          const removedTime = dayData.time || cls.time || "";
          byInstructor[removedProfileId].removed.push({
            school: cls.school?.name || "School",
            program: cls.program || "Wellness",
            days: removedDays,
            time: removedTime,
            movedTo: draft.profile?.full_name || null,
          });
        }
      } else if (action === "remove") {
        // Someone is being removed
        if (currentAssignment?.profile_id) {
          const removedProfileId = currentAssignment.profile_id;
          if (!byInstructor[removedProfileId]) {
            byInstructor[removedProfileId] = {
              profile: currentAssignment.profile,
              added: [],
              removed: [],
            };
          }
          // Use specific weekday if applicable
          const removedDays = draft.weekday || cls.days?.join(", ") || "";
          const dayData = draft.weekday ? (cls.day_times?.[draft.weekday] || {}) : {};
          const removedTime = dayData.time || cls.time || "";
          byInstructor[removedProfileId].removed.push({
            school: cls.school?.name || "School",
            program: cls.program || "Wellness",
            days: removedDays,
            time: removedTime,
            movedTo: null,
          });
        }
      }
    }

    // Get emails for all affected instructors
    const profileIds = Object.keys(byInstructor);
    const emails = await getInstructorEmails(profileIds);

    // Send emails
    for (const [profileId, data] of Object.entries(byInstructor)) {
      const email = emails[profileId];
      if (!email) continue;
      if (data.added.length === 0 && data.removed.length === 0) continue;

      sendAssignmentUpdateEmail({
        to: email,
        firstName: data.profile?.full_name?.split(" ")[0] || "there",
        added: data.added,
        removed: data.removed,
      }).catch((err) => {
        console.error("Error sending assignment update email:", err);
      });
    }
  }

  // Log assignment changes to instructor history
  try {
    // Group assignments by instructor
    const assignmentsByInstructor = new Map();

    for (const draft of drafts) {
      const action = draft.action || "assign";
      const profileId = action === "assign" ? draft.profile_id : null;
      const currentKey = `${draft.class_id}:${draft.slot_type}`;
      const removedProfileId = currentAssignmentMap[currentKey]?.profile_id;

      // Log assignment
      if (profileId) {
        if (!assignmentsByInstructor.has(profileId)) {
          assignmentsByInstructor.set(profileId, { added: [], removed: [] });
        }
        assignmentsByInstructor.get(profileId).added.push({
          class_id: draft.class_id,
          slot_type: draft.slot_type,
        });
      }

      // Log removal (from replaced or removed action)
      if (removedProfileId && removedProfileId !== profileId) {
        if (!assignmentsByInstructor.has(removedProfileId)) {
          assignmentsByInstructor.set(removedProfileId, { added: [], removed: [] });
        }
        assignmentsByInstructor.get(removedProfileId).removed.push({
          class_id: draft.class_id,
          slot_type: draft.slot_type,
        });
      }
    }

    // Create log entries
    for (const [profileId, data] of assignmentsByInstructor) {
      if (data.added.length > 0) {
        await logClassAssignment({
          profileId,
          classes: data.added,
          isRemoval: false,
          createdBy: user?.id || null,
          batchId,
        });
      }
      if (data.removed.length > 0) {
        await logClassAssignment({
          profileId,
          classes: data.removed,
          isRemoval: true,
          createdBy: user?.id || null,
          batchId,
        });
      }
    }
  } catch (logErr) {
    console.error("Error logging assignment changes:", logErr);
    // Don't fail the main action
  }

  revalidatePath("/admin/instructors");
  revalidatePath("/admin/schedule");

  return {
    success: true,
    batchId,
    appliedCount,
    removedCount,
  };
}

/**
 * Undo a batch of assignments
 * Uses RPC for atomic undo with state restoration
 */
export async function undoBatchAction(batchId) {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = createAdminClient();
  const userSupabase = await createClient();

  // Get current user
  const { data: { user } } = await userSupabase.auth.getUser();

  // Use RPC for atomic undo with state restoration
  const { data: rpcResult, error: rpcError } = await supabase
    .rpc("undo_assignment_batch", {
      p_batch_id: batchId,
      p_undone_by: user?.id || null,
    });

  if (rpcError) {
    console.error("Error undoing batch:", rpcError);
    return { error: rpcError.message };
  }

  const result = rpcResult?.[0];

  revalidatePath("/admin/instructors");
  revalidatePath("/admin/schedule");

  return {
    success: true,
    restoredCount: result?.restored_count || 0,
    removedCount: result?.removed_count || 0,
  };
}

// =============================================================================
// CLASS DELETION / ARCHIVING
// =============================================================================

/**
 * Get impact data before deleting a class.
 * Returns information about what would be affected.
 */
export async function getClassDeleteImpactAction(classId) {
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const supabase = createAdminClient();

    // Get class details with school and assignments
    const classData = await getClassWithDetailsQuery(classId);
    if (!classData) {
      throw new Error("Class not found");
    }

    // Get history counts
    const counts = await getClassHistoryCountsQuery(classId);

    // Get holidays and program off days for occurrence calculation
    const [{ data: holidays }, { data: programOffDays }] = await Promise.all([
      supabase.from("holidays").select("date, name, time_period"),
      supabase.from("program_off_days").select("date, reason, time_period, program").eq("program", classData.program || "wellness"),
    ]);

    // Compute class occurrences (only if we have required data)
    const today = new Date().toISOString().split("T")[0];
    let occurrences = { occurrences: [] };
    if (classData.start_date && classData.days?.length > 0) {
      occurrences = computeClassOccurrences({
        startDate: classData.start_date,
        days: classData.days,
        targetSessions: classData.target_sessions,
        holidays: holidays || [],
        programOffDays: programOffDays || [],
        classTime: classData.time,
        rangeEnd: classData.end_date || undefined,
      });
    }

  // Split into past and future
  const pastSessions = occurrences.occurrences.filter((o) => o.date < today).length;
  const upcomingSessions = occurrences.occurrences.filter((o) => o.date >= today).length;

  // Check payroll impact
  const pastDates = occurrences.occurrences.filter((o) => o.date < today).map((o) => o.date);
  const payrollCheck = await checkClassInPaidPayrollQuery(classId, pastDates);

  // Format instructors and fetch emails from auth.users
  const assignedInstructors = [];
  for (const assignment of classData.assignments || []) {
    if (!assignment.profile) continue;
    const profile = assignment.profile;
    let email = null;
    // Fetch email from auth.users
    const authId = profile.user_id || profile.id;
    if (authId) {
      try {
        const { data: authUser } = await supabase.auth.admin.getUserById(authId);
        email = authUser?.user?.email || null;
      } catch {
        // Skip if user doesn't exist in auth
      }
    }
    assignedInstructors.push({
      id: profile.id,
      name: profile.full_name,
      email,
    });
  }

  return {
    classId,
    schoolName: classData.school?.name || "Unknown",
    districtName: classData.school?.district?.name || "",
    program: classData.program || "wellness",
    days: classData.days || [],
    time: classData.time,
    startDate: classData.start_date,
    endDate: classData.end_date,

    // Counts
    pastSessions,
    upcomingSessions,
    totalSessions: occurrences.occurrences.length,
    sessionChanges: counts.sessionChanges,
    sessionReviews: counts.sessionReviews,
    classNotes: counts.classNotes,

    // Instructors
    assignedInstructors,

    // Payroll impact
    hasStarted: pastSessions > 0,
    hasHistory: pastSessions > 0 || counts.sessionReviews > 0 || counts.sessionChanges > 0,
    inPaidPeriod: payrollCheck.inPaidPeriod,
    paidPeriods: payrollCheck.paidPeriods,
  };
  } catch (err) {
    console.error("Error in getClassDeleteImpactAction:", err);
    throw err;
  }
}

/**
 * Archive a class (soft delete - hidden from current views but preserved for history)
 */
export async function archiveClassAction(classId) {
  await archiveClassQuery(classId);
  revalidatePath("/admin/schedule");
  revalidatePath("/admin/programs");
  revalidatePath("/instructor");
}

/**
 * Unarchive a class (restore from archive)
 */
export async function unarchiveClassAction(classId) {
  await unarchiveClassQuery(classId);
  revalidatePath("/admin/schedule");
  revalidatePath("/admin/programs");
  revalidatePath("/instructor");
}

/**
 * End a class early - set end_date to a new date.
 * Optionally notify assigned instructors.
 */
export async function endClassEarlyAction(classId, newEndDate, notifyInstructors = false) {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const supabase = createAdminClient();

  // Get class details before update
  const classData = await getClassWithDetailsQuery(classId);
  if (!classData) {
    throw new Error("Class not found");
  }

  // Update the end date
  const { error } = await supabase
    .from("classes")
    .update({ end_date: newEndDate })
    .eq("id", classId);

  if (error) {
    console.error("Error ending class early:", error);
    throw new Error(error.message);
  }

  // Send notification emails if requested
  if (notifyInstructors && classData.assignments?.length > 0) {
    const { sendClassCanceledEmail } = await import("@/lib/email");

    for (const assignment of classData.assignments) {
      if (assignment.profile?.email) {
        try {
          await sendClassCanceledEmail({
            to: assignment.profile.email,
            firstName: assignment.profile.full_name?.split(" ")[0] || "there",
            schoolName: classData.school?.name || "School",
            program: programLabel(classData.program),
            days: classData.days?.join(" & ") || "",
            time: classData.time || "",
          });
        } catch (err) {
          console.error("Error sending class canceled email:", err);
          // Don't fail the whole operation for email errors
        }
      }
    }
  }

  revalidatePath("/admin/schedule");
  revalidatePath("/admin/programs");
  revalidatePath("/instructor");

  return { success: true };
}

// =============================================================================
// BACK-TO-BACK BLOCKS
// =============================================================================

/**
 * Sync instructors across all classes in a back-to-back block.
 * Copies instructor_1 and instructor_2 from the first class to all other classes.
 * Uses the draft system for classes that haven't started.
 *
 * @param {string[]} classIds - Array of class IDs in the block
 * @param {boolean} confirmedLive - Required if any class has already started
 * @returns {Promise<{ success: boolean, error?: string, hasStartedClasses?: boolean }>}
 */
export async function syncBlockInstructorsAction(classIds, confirmedLive = false) {
  if (!classIds || classIds.length < 2) {
    return { error: "Block must have at least 2 classes" };
  }

  const { createAdminClient } = await import("@/lib/supabase/admin");
  const supabase = createAdminClient();

  // Get current assignments AND drafts for the first class (source)
  const sourceClassId = classIds[0];
  const [{ data: sourceAssignments }, { data: sourceDrafts }] = await Promise.all([
    supabase
      .from("class_assignments")
      .select("slot_type, profile_id")
      .eq("class_id", sourceClassId),
    supabase
      .from("assignment_drafts")
      .select("slot_type, profile_id, action")
      .eq("class_id", sourceClassId),
  ]);

  // Build effective map: start with confirmed, overlay drafts
  const effectiveMap = {};
  for (const a of sourceAssignments || []) {
    effectiveMap[a.slot_type] = a.profile_id;
  }
  for (const d of sourceDrafts || []) {
    if (d.action === "remove") {
      effectiveMap[d.slot_type] = null;
    } else if (d.action === "assign" && d.profile_id) {
      effectiveMap[d.slot_type] = d.profile_id;
    }
  }

  const instructor1Id = effectiveMap["instructor_1"] || null;
  const instructor2Id = effectiveMap["instructor_2"] || null;

  // Apply to all other classes in the block using changeBlockAssignment
  const targetClassIds = classIds.slice(1);

  const results = [];

  // Sync instructor_1
  if (instructor1Id) {
    const result = await changeBlockAssignment({
      classIds: targetClassIds,
      slotType: "instructor_1",
      profileId: instructor1Id,
      confirmedLive,
    });
    results.push({ slot: "instructor_1", ...result });
  } else {
    // Remove instructor_1 from all target classes
    const result = await changeBlockAssignment({
      classIds: targetClassIds,
      slotType: "instructor_1",
      profileId: null,
      confirmedLive,
    });
    results.push({ slot: "instructor_1", ...result });
  }

  // Sync instructor_2
  if (instructor2Id) {
    const result = await changeBlockAssignment({
      classIds: targetClassIds,
      slotType: "instructor_2",
      profileId: instructor2Id,
      confirmedLive,
    });
    results.push({ slot: "instructor_2", ...result });
  } else {
    // Remove instructor_2 from all target classes
    const result = await changeBlockAssignment({
      classIds: targetClassIds,
      slotType: "instructor_2",
      profileId: null,
      confirmedLive,
    });
    results.push({ slot: "instructor_2", ...result });
  }

  // Check for errors
  const errors = results.filter((r) => !r.success);
  if (errors.length > 0) {
    // Check if it's a "needs confirmation" error
    const needsConfirm = errors.some((e) => e.error === "BLOCK_HAS_STARTED_CLASSES");
    if (needsConfirm) {
      return {
        success: false,
        error: "BLOCK_HAS_STARTED_CLASSES",
        message: "Some classes in this block have already started. Changes will be visible immediately.",
        hasStartedClasses: true,
      };
    }
    return { success: false, error: errors.map((e) => e.error).join("; ") };
  }

  return { success: true, results };
}

/**
 * Assign an instructor to all classes in a block.
 * If any class hasn't started, creates drafts. If running, requires confirmedLive.
 *
 * @param {string[]} classIds - Array of class IDs in the block
 * @param {string} profileId - Profile ID of the instructor to assign
 * @param {string} slotType - 'instructor_1' or 'instructor_2'
 * @param {boolean} confirmedLive - Required if any class has already started
 * @returns {Promise<{ success: boolean, error?: string, hasStartedClasses?: boolean }>}
 */
export async function assignInstructorToBlockAction(classIds, profileId, slotType, confirmedLive = false) {
  if (!classIds || classIds.length === 0) {
    return { error: "No classes specified" };
  }
  if (!profileId) {
    return { error: "No instructor specified" };
  }
  if (!slotType) {
    return { error: "No slot type specified" };
  }

  const result = await changeBlockAssignment({
    classIds,
    slotType,
    profileId,
    confirmedLive,
  });

  if (!result.success && result.error === "BLOCK_HAS_STARTED_CLASSES") {
    return {
      error: "BLOCK_HAS_STARTED_CLASSES",
      message: result.message,
      hasStartedClasses: true,
    };
  }

  return result;
}

/**
 * Unassign an instructor from all classes in a block.
 * If any class hasn't started, creates removal drafts. If running, requires confirmedLive.
 *
 * @param {string[]} classIds - Array of class IDs in the block
 * @param {string} slotType - 'instructor_1' or 'instructor_2'
 * @param {boolean} confirmedLive - Required if any class has already started
 * @returns {Promise<{ success: boolean, error?: string, hasStartedClasses?: boolean }>}
 */
export async function unassignInstructorFromBlockAction(classIds, slotType, confirmedLive = false) {
  if (!classIds || classIds.length === 0) {
    return { error: "No classes specified" };
  }
  if (!slotType) {
    return { error: "No slot type specified" };
  }

  const result = await changeBlockAssignment({
    classIds,
    slotType,
    profileId: null, // null means removal
    confirmedLive,
  });

  if (!result.success && result.error === "BLOCK_HAS_STARTED_CLASSES") {
    return {
      error: "BLOCK_HAS_STARTED_CLASSES",
      message: result.message,
      hasStartedClasses: true,
    };
  }

  return result;
}

/**
 * Find classes that haven't started but already have rows in class_assignments.
 * This identifies classes that might need the "Move to draft" action.
 */
export async function findPrematureAssignmentsAction() {
  return findPrematureAssignments();
}

/**
 * Move existing class_assignments to assignment_drafts for a class that hasn't started.
 * This is a one-time admin action for classes that went out early.
 *
 * @param {string} classId - The class ID
 */
export async function moveToDraftAction(classId) {
  const result = await moveToDraft(classId);
  if (result.success) {
    revalidatePath("/admin/schedule");
    revalidatePath("/admin/programs");
    revalidatePath("/admin/instructors");
  }
  return result;
}
