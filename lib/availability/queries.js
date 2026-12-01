/**
 * Availability Database Queries
 * =============================
 * Server-side functions for fetching and managing instructor availability.
 */

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fitsClass } from "./match";
import { checkConflicts } from "./conflicts";
import { calculateWeeklyLoad } from "./load";

/**
 * Get the current user's availability.
 *
 * @returns {Promise<Object|null>} Availability record or null if not set
 */
export async function getMyAvailability() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data, error } = await supabase
    .from("instructor_availability")
    .select("*")
    .eq("profile_id", user.id)
    .single();

  if (error && error.code !== "PGRST116") {
    // PGRST116 = no rows found (not an error for us)
    console.error("Error fetching my availability:", error);
    throw new Error(error.message);
  }

  return data || null;
}

/**
 * Get availability for a specific instructor.
 * Requires admin access.
 *
 * @param {string} profileId - Instructor's profile ID
 * @returns {Promise<Object|null>}
 */
export async function getAvailability(profileId) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("instructor_availability")
    .select("*")
    .eq("profile_id", profileId)
    .single();

  if (error && error.code !== "PGRST116") {
    console.error("Error fetching availability:", error);
    throw new Error(error.message);
  }

  return data || null;
}

/**
 * Get availability for all instructors.
 * Requires admin access.
 *
 * @returns {Promise<Array>}
 */
export async function getAllAvailability() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("instructor_availability")
    .select(`
      profile_id,
      blocks,
      max_classes_per_week,
      note,
      updated_at,
      profiles:profile_id (
        id,
        full_name,
        email,
        color
      )
    `)
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("Error fetching all availability:", error);
    throw new Error(error.message);
  }

  return data || [];
}

/**
 * Get instructors with their fit status for a specific class.
 * Returns all instructors sorted by fit status and workload.
 *
 * @param {string} classId - Class ID to check fit against
 * @returns {Promise<Array>} Instructors with fit info
 */
export async function getInstructorsWithFitForClass(classId) {
  const supabase = await createClient();

  // Fetch the class details
  const { data: classRow, error: classError } = await supabase
    .from("classes")
    .select(`
      id,
      days,
      time,
      end_time,
      day_times,
      school_id,
      schools:school_id (
        id,
        name
      )
    `)
    .eq("id", classId)
    .single();

  if (classError) {
    console.error("Error fetching class:", classError);
    throw new Error(classError.message);
  }

  // Fetch all instructors with their availability
  const { data: instructors, error: instructorsError } = await supabase
    .from("profiles")
    .select(`
      id,
      full_name,
      email,
      color,
      role
    `)
    .in("role", ["instructor", "admin"])
    .order("full_name");

  if (instructorsError) {
    console.error("Error fetching instructors:", instructorsError);
    throw new Error(instructorsError.message);
  }

  // Fetch all availability records
  const { data: availabilityRecords, error: availError } = await supabase
    .from("instructor_availability")
    .select("*");

  if (availError) {
    console.error("Error fetching availability:", availError);
    throw new Error(availError.message);
  }

  // Create a map for quick lookup
  const availabilityByProfile = {};
  for (const record of availabilityRecords || []) {
    availabilityByProfile[record.profile_id] = record;
  }

  // Fetch all class assignments to calculate workload and check conflicts
  const { data: allAssignments, error: assignError } = await supabase
    .from("class_assignments")
    .select(`
      id,
      profile_id,
      slot_type,
      class_id,
      classes:class_id (
        id,
        days,
        time,
        end_time,
        day_times,
        schools:school_id (
          name
        )
      )
    `);

  if (assignError) {
    console.error("Error fetching assignments:", assignError);
    throw new Error(assignError.message);
  }

  // Group assignments by instructor
  const assignmentsByProfile = {};
  for (const a of allAssignments || []) {
    if (!assignmentsByProfile[a.profile_id]) {
      assignmentsByProfile[a.profile_id] = [];
    }
    if (a.classes) {
      assignmentsByProfile[a.profile_id].push({
        classId: a.class_id,
        days: a.classes.days,
        time: a.classes.time,
        end_time: a.classes.end_time,
        day_times: a.classes.day_times,
        schoolName: a.classes.schools?.name,
        slotType: a.slot_type,
      });
    }
  }

  // Build result with fit info for each instructor
  const result = instructors.map((instructor) => {
    const availability = availabilityByProfile[instructor.id] || null;
    const assignments = assignmentsByProfile[instructor.id] || [];
    const currentLoad = calculateWeeklyLoad(assignments);

    // Check fit
    const fitResult = fitsClass(availability, classRow);

    // Check conflicts
    const conflictResult = checkConflicts(instructor.id, classRow, assignments);

    // Check if already assigned to this class
    const isAssigned = assignments.some((a) => a.classId === classId);

    return {
      ...instructor,
      availability,
      assignments,
      currentLoad,
      maxClassesPerWeek: availability?.max_classes_per_week,
      fitStatus: fitResult.status,
      fitDays: fitResult.fitDays,
      missDays: fitResult.missDays,
      fitMessage: fitResult.message,
      hasConflict: conflictResult.hasConflict,
      conflicts: conflictResult.conflicts,
      isAssigned,
    };
  });

  // Sort: fits first (sorted by load), then partial, then no-fit, then unknown
  const statusOrder = { fits: 0, partial: 1, none: 2, unknown: 3 };

  result.sort((a, b) => {
    // Already assigned goes first
    if (a.isAssigned !== b.isAssigned) {
      return a.isAssigned ? -1 : 1;
    }

    // Then by conflict (no conflict first)
    if (a.hasConflict !== b.hasConflict) {
      return a.hasConflict ? 1 : -1;
    }

    // Then by fit status
    const statusA = statusOrder[a.fitStatus] ?? 4;
    const statusB = statusOrder[b.fitStatus] ?? 4;
    if (statusA !== statusB) {
      return statusA - statusB;
    }

    // Then by load (fewer classes first)
    return a.currentLoad - b.currentLoad;
  });

  return result;
}

/**
 * Get classes that fit an instructor's availability.
 *
 * @param {string} profileId - Instructor's profile ID
 * @returns {Promise<Array>} Classes that fit the availability
 */
export async function getClassesThatFitAvailability(profileId) {
  const supabase = await createClient();

  // Fetch the instructor's availability
  const { data: availability, error: availError } = await supabase
    .from("instructor_availability")
    .select("*")
    .eq("profile_id", profileId)
    .single();

  if (availError && availError.code !== "PGRST116") {
    console.error("Error fetching availability:", availError);
    throw new Error(availError.message);
  }

  if (!availability) {
    return [];
  }

  // Fetch all active classes (with future or no end date)
  const today = new Date().toISOString().split("T")[0];

  const { data: classes, error: classError } = await supabase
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
      schools:school_id (
        id,
        name,
        districts:district_id (
          id,
          name
        )
      )
    `)
    .or(`end_date.is.null,end_date.gte.${today}`)
    .order("start_date", { ascending: false });

  if (classError) {
    console.error("Error fetching classes:", classError);
    throw new Error(classError.message);
  }

  // Filter to classes that fit
  const fittingClasses = [];

  for (const classRow of classes || []) {
    const fitResult = fitsClass(availability, classRow);

    if (fitResult.status === "fits" || fitResult.status === "partial") {
      fittingClasses.push({
        ...classRow,
        fitStatus: fitResult.status,
        fitDays: fitResult.fitDays,
        missDays: fitResult.missDays,
        schoolName: classRow.schools?.name,
        districtName: classRow.schools?.districts?.name,
      });
    }
  }

  return fittingClasses;
}

/**
 * Get availability history for an instructor (for admin view).
 *
 * @param {string} profileId - Instructor's profile ID
 * @param {number} limit - Max records to return
 * @returns {Promise<Array>}
 */
export async function getAvailabilityHistory(profileId, limit = 10) {
  const adminClient = createAdminClient();

  const { data, error } = await adminClient
    .from("instructor_availability_history")
    .select(`
      id,
      before,
      after,
      changed_by,
      changed_at,
      changedByProfile:changed_by (
        full_name
      )
    `)
    .eq("profile_id", profileId)
    .order("changed_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("Error fetching availability history:", error);
    throw new Error(error.message);
  }

  return data || [];
}

/**
 * Check if an email was sent recently (for debouncing).
 *
 * @param {string} profileId - Instructor's profile ID
 * @param {number} minutesAgo - Check if change occurred within this window
 * @returns {Promise<boolean>}
 */
export async function hasRecentChange(profileId, minutesAgo = 10) {
  const adminClient = createAdminClient();

  const cutoff = new Date();
  cutoff.setMinutes(cutoff.getMinutes() - minutesAgo);

  const { data, error } = await adminClient
    .from("instructor_availability_history")
    .select("id")
    .eq("profile_id", profileId)
    .is("changed_by", null) // Only self-service changes
    .gte("changed_at", cutoff.toISOString())
    .limit(1);

  if (error) {
    console.error("Error checking recent changes:", error);
    return false;
  }

  return (data?.length || 0) > 0;
}
