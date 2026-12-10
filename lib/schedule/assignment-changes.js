/**
 * Central Assignment Changes Module
 *
 * ALL instructor assignment changes (assign, unassign, replace) must go through
 * this module. Direct writes to `class_assignments` are NOT allowed except:
 * - `applyDraftsAction` (Send)
 * - `undoBatchAction` (Undo after send)
 * - Deleting an instructor or class entirely
 *
 * RULE: If a class hasn't had its first session yet, changes go to `assignment_drafts`.
 * If the class is already running, changes require `confirmedLive: true` and write directly.
 */

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

/**
 * Check if a class has started (had at least one session).
 * A class is considered "not started" if its start_date is in the future.
 *
 * @param {string} classId - The class ID
 * @returns {Promise<{ hasStarted: boolean, startDate: string|null, class: Object }>}
 */
export async function getClassStartStatus(classId) {
  const supabase = createAdminClient();

  const { data: cls, error } = await supabase
    .from("classes")
    .select("id, start_date, end_date, days, program")
    .eq("id", classId)
    .single();

  if (error || !cls) {
    throw new Error(`Class not found: ${classId}`);
  }

  const today = new Date().toISOString().split("T")[0];
  const hasStarted = cls.start_date && cls.start_date <= today;

  return {
    hasStarted,
    startDate: cls.start_date,
    class: cls,
  };
}

/**
 * Change an assignment (assign, replace, or remove).
 * This is the ONLY function that should be used to modify assignments.
 *
 * @param {Object} params
 * @param {string} params.classId - The class ID
 * @param {string} params.slotType - 'instructor_1', 'instructor_2', etc.
 * @param {string|null} params.profileId - Profile ID to assign (null for removal)
 * @param {string|null} params.weekday - Specific weekday for per-day assignments (null for all days)
 * @param {boolean} params.confirmedLive - Required if class has already started
 * @returns {Promise<{ success: boolean, isDraft: boolean, error?: string }>}
 */
export async function changeAssignment({
  classId,
  slotType,
  profileId,
  weekday = null,
  confirmedLive = false,
}) {
  if (!classId || !slotType) {
    return { success: false, error: "Missing classId or slotType" };
  }

  // Check if class has started
  const { hasStarted } = await getClassStartStatus(classId);

  if (!hasStarted) {
    // Class hasn't started - work with drafts
    if (profileId) {
      // Assigning - create/update a draft
      const result = await createDraft({
        classId,
        slotType,
        profileId,
        weekday,
        action: "assign",
      });
      return { ...result, isDraft: true };
    } else {
      // Removing - check if there's a confirmed assignment
      const supabase = createAdminClient();
      const query = supabase
        .from("class_assignments")
        .select("id")
        .eq("class_id", classId)
        .eq("slot_type", slotType);

      if (weekday) {
        query.eq("weekday", weekday);
      } else {
        query.is("weekday", null);
      }

      const { data: confirmedAssignment } = await query.maybeSingle();

      if (confirmedAssignment) {
        // There's a confirmed assignment - create a remove draft
        const result = await createDraft({
          classId,
          slotType,
          profileId: null,
          weekday,
          action: "remove",
        });
        return { ...result, isDraft: true };
      } else {
        // No confirmed assignment - just delete any existing draft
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
        revalidatePath("/admin/schedule");
        revalidatePath("/admin/programs");
        revalidatePath("/admin/instructors");
        return { success: true, isDraft: true };
      }
    }
  }

  // Class has started - require confirmation
  if (!confirmedLive) {
    return {
      success: false,
      error: "CLASS_ALREADY_STARTED",
      message: "This class has already started. The instructor will see this change immediately and receive an email.",
    };
  }

  // Write directly to class_assignments
  const result = await writeDirectAssignment({
    classId,
    slotType,
    profileId,
    weekday,
  });
  return { ...result, isDraft: false };
}

/**
 * Change assignments for all classes in a block.
 *
 * @param {Object} params
 * @param {string[]} params.classIds - Array of class IDs in the block
 * @param {string} params.slotType - 'instructor_1', 'instructor_2', etc.
 * @param {string|null} params.profileId - Profile ID to assign (null for removal)
 * @param {boolean} params.confirmedLive - Required if any class has already started
 * @returns {Promise<{ success: boolean, results: Array, hasStartedClasses: boolean }>}
 */
export async function changeBlockAssignment({
  classIds,
  slotType,
  profileId,
  confirmedLive = false,
}) {
  if (!classIds || classIds.length === 0) {
    return { success: false, error: "No classes specified" };
  }

  // Check if any class has started
  const statuses = await Promise.all(
    classIds.map((id) => getClassStartStatus(id).catch(() => ({ hasStarted: false })))
  );
  const hasStartedClasses = statuses.some((s) => s.hasStarted);

  if (hasStartedClasses && !confirmedLive) {
    return {
      success: false,
      error: "BLOCK_HAS_STARTED_CLASSES",
      message: "Some classes in this block have already started. Changes will be visible immediately.",
      hasStartedClasses: true,
    };
  }

  const results = [];
  for (let i = 0; i < classIds.length; i++) {
    const classId = classIds[i];
    const status = statuses[i];

    if (status.hasStarted) {
      // Write directly for started classes
      const result = await writeDirectAssignment({
        classId,
        slotType,
        profileId,
        weekday: null,
      });
      results.push({ classId, ...result, isDraft: false });
    } else {
      // Create draft for future classes
      const result = await createDraft({
        classId,
        slotType,
        profileId,
        weekday: null,
        action: profileId ? "assign" : "remove",
      });
      results.push({ classId, ...result, isDraft: true });
    }
  }

  revalidatePath("/admin/schedule");
  revalidatePath("/admin/programs");
  revalidatePath("/admin/instructors");

  const errors = results.filter((r) => r.error);
  if (errors.length > 0) {
    return {
      success: false,
      error: errors.map((e) => `${e.classId}: ${e.error}`).join("; "),
      results,
      hasStartedClasses,
    };
  }

  return { success: true, results, hasStartedClasses };
}

/**
 * Create a draft assignment.
 * @private
 */
async function createDraft({ classId, slotType, profileId, weekday, action }) {
  const supabase = createAdminClient();
  const userSupabase = await createClient();

  // Get current user
  const {
    data: { user },
  } = await userSupabase.auth.getUser();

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

  // Insert new draft
  const draftData = {
    class_id: classId,
    slot_type: slotType,
    action,
    weekday: weekday || null,
    created_by: user?.id || null,
    profile_id: action === "assign" ? profileId : null,
  };

  const { data, error } = await supabase
    .from("assignment_drafts")
    .insert(draftData)
    .select()
    .single();

  if (error) {
    console.error("Error creating draft:", error);
    return { success: false, error: error.message };
  }

  revalidatePath("/admin/schedule");
  revalidatePath("/admin/programs");
  revalidatePath("/admin/instructors");

  return { success: true, draft: data };
}

/**
 * Write directly to class_assignments (only for running classes with confirmation).
 * @private
 */
async function writeDirectAssignment({ classId, slotType, profileId, weekday }) {
  const supabase = createAdminClient();

  if (profileId) {
    // Assign or replace
    const assignmentData = {
      class_id: classId,
      slot_type: slotType,
      profile_id: profileId,
      weekday: weekday || null,
    };

    // Delete existing assignment for this slot+weekday first
    const deleteQuery = supabase
      .from("class_assignments")
      .delete()
      .eq("class_id", classId)
      .eq("slot_type", slotType);

    if (weekday) {
      deleteQuery.eq("weekday", weekday);
    } else {
      deleteQuery.is("weekday", null);
    }

    await deleteQuery;

    // Insert new assignment
    const { error } = await supabase
      .from("class_assignments")
      .insert(assignmentData);

    if (error) {
      console.error("Error assigning instructor:", error);
      return { success: false, error: error.message };
    }
  } else {
    // Remove assignment
    const query = supabase
      .from("class_assignments")
      .delete()
      .eq("class_id", classId)
      .eq("slot_type", slotType);

    if (weekday) {
      query.eq("weekday", weekday);
    } else {
      query.is("weekday", null);
    }

    const { error } = await query;

    if (error) {
      console.error("Error unassigning instructor:", error);
      return { success: false, error: error.message };
    }
  }

  revalidatePath("/admin/schedule");
  revalidatePath("/admin/programs");
  revalidatePath("/admin/instructors");

  return { success: true };
}

/**
 * Find classes that haven't started but already have rows in class_assignments.
 * This is used to identify classes that might need the "Move to draft" action.
 *
 * @returns {Promise<Array<{ class: Object, school: Object, assignments: Array }>>}
 */
export async function findPrematureAssignments() {
  const supabase = createAdminClient();
  const today = new Date().toISOString().split("T")[0];

  // Get all classes that haven't started yet
  const { data: futureClasses, error: classError } = await supabase
    .from("classes")
    .select(`
      id,
      program,
      start_date,
      end_date,
      days,
      time,
      school:schools!inner (
        id,
        name,
        district:districts (
          id,
          name
        )
      )
    `)
    .gt("start_date", today)
    .order("start_date", { ascending: true });

  if (classError) {
    console.error("Error fetching future classes:", classError);
    return [];
  }

  if (!futureClasses || futureClasses.length === 0) {
    return [];
  }

  const classIds = futureClasses.map((c) => c.id);

  // Get assignments for these classes
  const { data: assignments, error: assignError } = await supabase
    .from("class_assignments")
    .select(`
      id,
      class_id,
      slot_type,
      weekday,
      created_at,
      profile:profiles (
        id,
        full_name
      )
    `)
    .in("class_id", classIds);

  if (assignError) {
    console.error("Error fetching assignments:", assignError);
    return [];
  }

  if (!assignments || assignments.length === 0) {
    return [];
  }

  // Group assignments by class
  const assignmentsByClass = {};
  for (const assignment of assignments) {
    if (!assignmentsByClass[assignment.class_id]) {
      assignmentsByClass[assignment.class_id] = [];
    }
    assignmentsByClass[assignment.class_id].push(assignment);
  }

  // Build result
  const result = [];
  for (const cls of futureClasses) {
    const classAssignments = assignmentsByClass[cls.id];
    if (classAssignments && classAssignments.length > 0) {
      result.push({
        class: {
          id: cls.id,
          program: cls.program,
          startDate: cls.start_date,
          endDate: cls.end_date,
          days: cls.days,
          time: cls.time,
        },
        school: cls.school,
        assignments: classAssignments,
      });
    }
  }

  return result;
}

/**
 * Move existing class_assignments to assignment_drafts for a class that hasn't started.
 * This is a one-time admin action for classes that went out early.
 *
 * @param {string} classId - The class ID
 * @returns {Promise<{ success: boolean, movedCount: number, error?: string }>}
 */
export async function moveToDraft(classId) {
  const supabase = createAdminClient();
  const userSupabase = await createClient();

  // Verify class hasn't started
  const { hasStarted } = await getClassStartStatus(classId);
  if (hasStarted) {
    return {
      success: false,
      error: "Class has already started. Cannot move to draft.",
      movedCount: 0,
    };
  }

  // Get current user
  const {
    data: { user },
  } = await userSupabase.auth.getUser();

  // Get all assignments for this class
  const { data: assignments, error: fetchError } = await supabase
    .from("class_assignments")
    .select("*")
    .eq("class_id", classId);

  if (fetchError) {
    console.error("Error fetching assignments:", fetchError);
    return { success: false, error: fetchError.message, movedCount: 0 };
  }

  if (!assignments || assignments.length === 0) {
    return { success: true, movedCount: 0 };
  }

  // Delete any existing drafts for this class first
  await supabase
    .from("assignment_drafts")
    .delete()
    .eq("class_id", classId);

  // Create drafts for each assignment
  const draftsToInsert = assignments.map((a) => ({
    class_id: classId,
    slot_type: a.slot_type,
    profile_id: a.profile_id,
    weekday: a.weekday || null,
    action: "assign",
    created_by: user?.id || null,
  }));

  // Insert drafts
  const { error: insertError } = await supabase
    .from("assignment_drafts")
    .insert(draftsToInsert);

  if (insertError) {
    console.error("Error creating drafts:", insertError);
    return { success: false, error: insertError.message, movedCount: 0 };
  }

  // Delete original assignments
  const { error: deleteError } = await supabase
    .from("class_assignments")
    .delete()
    .eq("class_id", classId);

  if (deleteError) {
    console.error("Error deleting assignments:", deleteError);
    return { success: false, error: deleteError.message, movedCount: drafts.length };
  }

  revalidatePath("/admin/schedule");
  revalidatePath("/admin/programs");
  revalidatePath("/admin/instructors");

  return { success: true, movedCount: drafts.length };
}
