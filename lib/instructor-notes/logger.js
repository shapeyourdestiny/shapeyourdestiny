/**
 * Instructor History Logger
 * ==========================
 * Single shared helper for logging instructor history entries.
 * All write paths that change instructor data should use this helper.
 *
 * Usage:
 *   await logInstructorHistory({
 *     profileId,
 *     type: 'availability', // pay, attendance, classes, account, etc.
 *     title: 'Availability updated',
 *     details: { before, after, effective_date },
 *     authorId, // Admin who made the change, or null for self/system
 *     source: 'Schedule Board', // Where the change came from
 *   });
 */

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Valid note types for history entries.
 */
const VALID_TYPES = [
  "review",
  "pay",
  "training",
  "communication",
  "behavior",
  "disciplinary",
  "recognition",
  "availability",
  "attendance",
  "classes",
  "account",
  "observations",
  "activity",
  "admin_todo",
  "admin_todo_done",
];

/**
 * Log an instructor history entry.
 *
 * @param {Object} params
 * @param {string} params.profileId - The instructor profile ID this entry is about
 * @param {string} params.type - Type of entry (see VALID_TYPES)
 * @param {string} params.title - Short title for the entry
 * @param {string} [params.body] - Optional longer description
 * @param {Object} [params.details] - Structured data (before/after, effective_date, etc.)
 * @param {string} [params.authorId] - Profile ID of who made the change (null for system/self)
 * @param {string} [params.source] - Source identifier (e.g., "Schedule Board", "Auto", "System")
 * @param {Date|string} [params.occurredAt] - When the change happened (defaults to now)
 * @param {string} [params.noteDate] - The date to show on the entry (YYYY-MM-DD, defaults to today)
 * @param {string} [params.idempotencyKey] - Optional key to prevent duplicate entries
 * @returns {Promise<{ success: boolean, noteId?: string, error?: string, skipped?: boolean }>}
 */
export async function logInstructorHistory({
  profileId,
  type,
  title,
  body = null,
  details = {},
  authorId = null,
  source = null,
  occurredAt = null,
  noteDate = null,
  idempotencyKey = null,
}) {
  // Validate required fields
  if (!profileId) {
    console.error("logInstructorHistory: profileId is required");
    return { success: false, error: "profileId is required" };
  }

  if (!type || !VALID_TYPES.includes(type)) {
    console.error(`logInstructorHistory: invalid type "${type}"`);
    return { success: false, error: `Invalid type: ${type}` };
  }

  if (!title) {
    console.error("logInstructorHistory: title is required");
    return { success: false, error: "title is required" };
  }

  try {
    const adminClient = createAdminClient();

    // Build the details object with source metadata
    const fullDetails = {
      ...details,
      source: source || "Auto",
      auto_generated: true,
    };

    // Add idempotency key if provided
    if (idempotencyKey) {
      fullDetails.idempotency_key = idempotencyKey;

      // Check for existing entry with same key
      const { data: existing } = await adminClient
        .from("instructor_notes")
        .select("id")
        .eq("profile_id", profileId)
        .eq("type", type)
        .contains("details", { idempotency_key: idempotencyKey })
        .limit(1)
        .maybeSingle();

      if (existing) {
        // Already logged, skip
        return { success: true, noteId: existing.id, skipped: true };
      }
    }

    // Calculate note date
    const entryDate = noteDate
      ? noteDate
      : occurredAt
        ? new Date(occurredAt).toISOString().split("T")[0]
        : new Date().toISOString().split("T")[0];

    // Insert the history entry
    const { data: newNote, error } = await adminClient
      .from("instructor_notes")
      .insert({
        profile_id: profileId,
        type,
        title,
        body: body?.trim() || null,
        note_date: entryDate,
        details: fullDetails,
        created_by: authorId || profileId, // Self for self-edits, system uses profileId
        created_at: occurredAt ? new Date(occurredAt).toISOString() : new Date().toISOString(),
      })
      .select("id")
      .single();

    if (error) {
      console.error("logInstructorHistory: insert error:", error);
      return { success: false, error: error.message };
    }

    return { success: true, noteId: newNote.id };
  } catch (err) {
    console.error("logInstructorHistory: unexpected error:", err);
    return { success: false, error: err.message || "Unknown error" };
  }
}

/**
 * Log availability change.
 * Convenience wrapper for availability entries.
 */
export async function logAvailabilityChange({
  profileId,
  before,
  after,
  changedBy = null,
  isInstructorSelfEdit = false,
}) {
  const title = isInstructorSelfEdit
    ? "Availability updated"
    : "Availability updated by admin";

  return logInstructorHistory({
    profileId,
    type: "availability",
    title,
    details: {
      before,
      after,
      effective_date: new Date().toISOString().split("T")[0],
    },
    authorId: changedBy,
    source: isInstructorSelfEdit ? "Instructor App" : "Admin",
  });
}

/**
 * Log day out / attendance change.
 * Creates entries for the absent instructor and optionally the sub.
 */
export async function logAttendanceChange({
  absentProfileId,
  subProfileId = null,
  date,
  schoolName,
  reason = null,
  createdBy,
  isCover = false,
}) {
  const results = [];

  // Log for absent instructor
  if (absentProfileId) {
    const result = await logInstructorHistory({
      profileId: absentProfileId,
      type: "attendance",
      title: subProfileId ? "Day out (covered)" : "Day out",
      details: {
        date,
        school: schoolName,
        reason,
        sub_profile_id: subProfileId,
      },
      authorId: createdBy,
      source: "Schedule Board",
      noteDate: date,
      idempotencyKey: `out:${absentProfileId}:${date}`,
    });
    results.push({ profileId: absentProfileId, ...result });
  }

  // Log for sub instructor
  if (subProfileId && isCover) {
    const result = await logInstructorHistory({
      profileId: subProfileId,
      type: "attendance",
      title: "Covered class",
      details: {
        date,
        school: schoolName,
        covered_for_id: absentProfileId,
      },
      authorId: createdBy,
      source: "Schedule Board",
      noteDate: date,
      idempotencyKey: `cover:${subProfileId}:${date}`,
    });
    results.push({ profileId: subProfileId, ...result });
  }

  return results;
}

/**
 * Log class assignment sent.
 * One entry per instructor for all their assignments in a batch.
 */
export async function logClassAssignment({
  profileId,
  classes,
  isRemoval = false,
  createdBy,
  batchId = null,
}) {
  const title = isRemoval
    ? `Removed from ${classes.length} class${classes.length !== 1 ? "es" : ""}`
    : `Assigned to ${classes.length} class${classes.length !== 1 ? "es" : ""}`;

  return logInstructorHistory({
    profileId,
    type: "classes",
    title,
    details: {
      classes,
      action: isRemoval ? "removed" : "assigned",
      batch_id: batchId,
    },
    authorId: createdBy,
    source: "Schedule Board",
    idempotencyKey: batchId ? `assignment:${profileId}:${batchId}` : null,
  });
}

/**
 * Log account event (invite, join, archive, restore).
 */
export async function logAccountEvent({
  profileId,
  event, // "invited", "joined", "archived", "restored", "invite_resent"
  details = {},
  actorId = null,
}) {
  const titles = {
    invited: "Invite sent",
    invite_resent: "Invite resent",
    joined: "Account created",
    archived: "Account archived",
    restored: "Account restored",
  };

  return logInstructorHistory({
    profileId,
    type: "account",
    title: titles[event] || event,
    details: {
      event,
      ...details,
    },
    authorId: actorId,
    source: event === "joined" ? "System" : "Admin",
    idempotencyKey: `account:${profileId}:${event}:${Date.now()}`,
  });
}

/**
 * Log admin activity on the admin's own profile.
 * This creates an "activity" entry that shows what the admin did.
 *
 * @param {Object} params
 * @param {string} params.adminId - The admin's profile ID (activity goes here)
 * @param {string} params.title - Short description of the action
 * @param {string} [params.affectedProfileId] - Profile ID of person affected (for linking)
 * @param {string} [params.affectedName] - Name of person affected
 * @param {string} [params.sourceArea] - Area: "Scheduling", "Instructors", "Programs", "Payroll", "Home", "Admin"
 * @param {Object} [params.details] - Additional structured data
 * @returns {Promise<{ success: boolean, noteId?: string, error?: string }>}
 */
export async function logAdminActivity({
  adminId,
  title,
  affectedProfileId = null,
  affectedName = null,
  sourceArea = "Admin",
  details = {},
}) {
  if (!adminId) {
    return { success: false, error: "adminId is required" };
  }

  // Get admin's linked profile if needed (for instructors who are also admins)
  const adminClient = createAdminClient();
  const { data: adminProfile } = await adminClient
    .from("profiles")
    .select("id, role, linked_profile_id")
    .eq("id", adminId)
    .single();

  // Find the admin profile to log to
  let targetProfileId = adminId;
  if (adminProfile?.role !== "admin" && adminProfile?.linked_profile_id) {
    // Check if linked profile is admin
    const { data: linkedProfile } = await adminClient
      .from("profiles")
      .select("id, role")
      .eq("id", adminProfile.linked_profile_id)
      .single();

    if (linkedProfile?.role === "admin") {
      targetProfileId = linkedProfile.id;
    }
  }

  return logInstructorHistory({
    profileId: targetProfileId,
    type: "activity",
    title,
    details: {
      affected_profile_id: affectedProfileId,
      affected_name: affectedName,
      source_area: sourceArea,
      ...details,
    },
    authorId: adminId,
    source: sourceArea,
  });
}
