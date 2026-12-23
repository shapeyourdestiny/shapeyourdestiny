"use server";

/**
 * Availability Server Actions
 * ===========================
 * Server actions for updating instructor availability.
 *
 * Uses the "hours you can teach" model:
 * - Instructors set time ranges when they CAN work
 */

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { sendAvailabilityChangedEmail } from "@/lib/email";
import { hasRecentChange } from "./queries";
import { mergeRanges, timeToMinutes } from "./blocks";
import { logAvailabilityChange } from "@/lib/instructor-notes/logger";

/**
 * Validate and clean hours data before saving.
 * - Merge overlapping ranges
 * - Reject end before start
 * - Reject day on with no hours
 */
function validateHours(hours) {
  if (!hours || typeof hours !== "object") {
    return { valid: true, hours: {} };
  }

  const cleaned = {};
  const errors = [];

  for (const [day, ranges] of Object.entries(hours)) {
    if (!Array.isArray(ranges) || ranges.length === 0) {
      // Day turned on but no hours - error
      errors.push(`${day} is on but has no hours set`);
      continue;
    }

    // Check each range
    for (const range of ranges) {
      const start = timeToMinutes(range.start);
      const end = timeToMinutes(range.end);

      if (start == null || end == null) {
        errors.push(`Invalid time format for ${day}`);
        continue;
      }

      if (end <= start) {
        errors.push(`End time must be after start time for ${day}`);
        continue;
      }
    }

    // Merge overlapping ranges
    const merged = mergeRanges(ranges);
    if (merged.length > 0) {
      cleaned[day] = merged;
    }
  }

  if (errors.length > 0) {
    return { valid: false, error: errors[0] };
  }

  return { valid: true, hours: cleaned };
}

/**
 * Update the current user's availability.
 *
 * @param {Object} hours - Available time ranges per day
 *   Shape: { "Mon": [{start:"06:45",end:"17:30"}], ... }
 * @param {number|null} maxClassesPerWeek - Max classes per week (0-20)
 * @param {string|null} note - Optional note (max 300 chars)
 * @returns {Promise<{ success: boolean, error?: string }>}
 */
export async function updateAvailabilityAction(hours, maxClassesPerWeek, note) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Not authenticated" };
    }

    // Validate hours
    const validation = validateHours(hours);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

  // Validate other inputs
  if (maxClassesPerWeek != null) {
    const max = Number(maxClassesPerWeek);
    if (isNaN(max) || max < 0 || max > 20) {
      return { success: false, error: "Max classes must be between 0 and 20" };
    }
  }

  if (note && note.length > 300) {
    return { success: false, error: "Note must be 300 characters or less" };
  }

  // Get current availability for history
  const { data: existing } = await supabase
    .from("instructor_availability")
    .select("*")
    .eq("profile_id", user.id)
    .single();

  const isNew = !existing;
  const before = existing
    ? {
        hours: existing.hours,
        max_classes_per_week: existing.max_classes_per_week,
        note: existing.note,
      }
    : null;

  const after = {
    hours: validation.hours,
    max_classes_per_week: maxClassesPerWeek,
    note: note || null,
  };

  // Upsert availability
  const { error: upsertError } = await supabase
    .from("instructor_availability")
    .upsert(
      {
        profile_id: user.id,
        hours: validation.hours,
        max_classes_per_week: maxClassesPerWeek,
        note: note || null,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "profile_id",
      }
    );

  if (upsertError) {
    console.error("Error updating availability:", JSON.stringify(upsertError, null, 2));
    return {
      success: false,
      error: upsertError.message || upsertError.details || upsertError.hint || `Database error: ${upsertError.code}`
    };
  }

  // Record history (don't fail if this errors)
  try {
    const adminClient = createAdminClient();
    await adminClient.from("instructor_availability_history").insert({
      profile_id: user.id,
      before,
      after,
      changed_by: null,
      changed_at: new Date().toISOString(),
    });

    // Also log to instructor_notes for unified history view
    await logAvailabilityChange({
      profileId: user.id,
      before,
      after,
      changedBy: user.id, // Self-edit
      isInstructorSelfEdit: true,
    });
  } catch (historyErr) {
    console.error("Error recording history:", historyErr);
    // Continue - main save succeeded
  }

  // Send email notification (debounced) - don't fail if this errors
  try {
    const hadRecentChange = await hasRecentChange(user.id, 10);

    if (!hadRecentChange) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .single();

      if (profile) {
        await sendAvailabilityChangedEmail({
          instructorName: profile.full_name,
          isNew,
          before,
          after,
        });
      }
    }
  } catch (emailError) {
    console.error("Failed to send availability email:", emailError);
    // Continue - main save succeeded
  }

  revalidatePath("/instructor/availability");
  revalidatePath("/admin/assign");
  revalidatePath("/admin/instructors");

  return { success: true };
  } catch (err) {
    console.error("Error in updateAvailabilityAction:", err);
    return { success: false, error: err.message || "Failed to save" };
  }
}

/**
 * Admin: Update availability for any instructor.
 */
export async function adminUpdateAvailabilityAction(
  profileId,
  hours,
  maxClassesPerWeek,
  note
) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const { data: adminProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (adminProfile?.role !== "admin") {
    return { success: false, error: "Admin access required" };
  }

  // Validate hours
  const validation = validateHours(hours);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  if (maxClassesPerWeek != null) {
    const max = Number(maxClassesPerWeek);
    if (isNaN(max) || max < 0 || max > 20) {
      return { success: false, error: "Max classes must be between 0 and 20" };
    }
  }

  if (note && note.length > 300) {
    return { success: false, error: "Note must be 300 characters or less" };
  }

  const { data: existing } = await supabase
    .from("instructor_availability")
    .select("*")
    .eq("profile_id", profileId)
    .single();

  const before = existing
    ? {
        hours: existing.hours,
        max_classes_per_week: existing.max_classes_per_week,
        note: existing.note,
      }
    : null;

  const after = {
    hours: validation.hours,
    max_classes_per_week: maxClassesPerWeek,
    note: note || null,
  };

  const { error: upsertError } = await supabase
    .from("instructor_availability")
    .upsert(
      {
        profile_id: profileId,
        hours: validation.hours,
        max_classes_per_week: maxClassesPerWeek,
        note: note || null,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "profile_id",
      }
    );

  if (upsertError) {
    console.error("Error updating availability (admin):", upsertError);
    return { success: false, error: "Failed to save availability" };
  }

  const adminClient = createAdminClient();
  await adminClient.from("instructor_availability_history").insert({
    profile_id: profileId,
    before,
    after,
    changed_by: user.id,
    changed_at: new Date().toISOString(),
  });

  // Also log to instructor_notes for unified history view
  try {
    await logAvailabilityChange({
      profileId,
      before,
      after,
      changedBy: user.id,
      isInstructorSelfEdit: false,
    });
  } catch (logErr) {
    console.error("Error logging availability change:", logErr);
    // Don't fail the main save
  }

  revalidatePath("/admin/assign");
  revalidatePath("/admin/instructors");
  revalidatePath(`/admin/instructors/${profileId}`);

  return { success: true };
}

/**
 * Bump the updated_at timestamp.
 */
export async function confirmAvailabilityAction() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const { error } = await supabase
    .from("instructor_availability")
    .update({ updated_at: new Date().toISOString() })
    .eq("profile_id", user.id);

  if (error) {
    console.error("Error confirming availability:", error);
    return { success: false, error: "Failed to confirm availability" };
  }

  revalidatePath("/instructor/availability");
  revalidatePath("/instructor/dashboard");

  return { success: true };
}

/**
 * Send reminder email to an instructor.
 */
export async function sendAvailabilityReminderAction(profileId) {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const { data: adminProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (adminProfile?.role !== "admin") {
    return { success: false, error: "Admin access required" };
  }

  const rateLimitKey = `availability_reminder:${profileId}`;
  const cutoff = new Date();
  cutoff.setHours(cutoff.getHours() - 48);

  const { data: recentReminders } = await adminClient
    .from("rate_limits")
    .select("id")
    .eq("key", rateLimitKey)
    .gte("created_at", cutoff.toISOString())
    .limit(1);

  if (recentReminders && recentReminders.length > 0) {
    return { success: false, error: "Reminder sent recently", rateLimited: true };
  }

  const { data: instructor } = await supabase
    .from("profiles")
    .select("full_name, email")
    .eq("id", profileId)
    .single();

  if (!instructor) {
    return { success: false, error: "Instructor not found" };
  }

  try {
    console.log(`Would send availability reminder to ${instructor.email}`);

    await adminClient.from("rate_limits").insert({
      key: rateLimitKey,
    });

    return { success: true };
  } catch (emailError) {
    console.error("Failed to send availability reminder:", emailError);
    return { success: false, error: "Failed to send reminder email" };
  }
}

/**
 * Send bulk reminder.
 */
export async function sendBulkAvailabilityReminderAction() {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  const { data: adminProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (adminProfile?.role !== "admin") {
    return { success: false, error: "Admin access required" };
  }

  const rateLimitKey = "availability_bulk_reminder";
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 7);

  const { data: recentBulk } = await adminClient
    .from("rate_limits")
    .select("id")
    .eq("key", rateLimitKey)
    .gte("created_at", cutoff.toISOString())
    .limit(1);

  if (recentBulk && recentBulk.length > 0) {
    return { success: false, error: "Bulk reminder sent this week" };
  }

  const { data: instructors } = await supabase
    .from("profiles")
    .select("id, full_name, email")
    .in("role", ["instructor", "admin"]);

  if (!instructors || instructors.length === 0) {
    return { success: true, sent: 0 };
  }

  await adminClient.from("rate_limits").insert({
    key: rateLimitKey,
  });

  console.log(`Would send bulk availability reminder to ${instructors.length} instructors`);

  return { success: true, sent: instructors.length };
}
