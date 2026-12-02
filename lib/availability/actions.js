"use server";

/**
 * Availability Server Actions
 * ===========================
 * Server actions for updating instructor availability.
 *
 * Uses the "unavailable times" model:
 * - Instructors are AVAILABLE by default
 * - They mark times they CAN'T work
 */

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import { sendAvailabilityChangedEmail } from "@/lib/email";
import { hasRecentChange } from "./queries";

/**
 * Update the current user's availability.
 *
 * @param {Object} unavailable - Unavailable time ranges
 *   Shape: { "Mon": "all_day", "Tue": [{start:"09:00",end:"13:00"}], ... }
 * @param {number|null} maxClassesPerWeek - Max classes per week (0-20)
 * @param {string|null} note - Optional note (max 300 chars)
 * @returns {Promise<{ success: boolean, error?: string }>}
 */
export async function updateAvailabilityAction(unavailable, maxClassesPerWeek, note) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Not authenticated" };
  }

  // Validate inputs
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
        unavailable: existing.unavailable,
        blocks: existing.blocks, // Keep for history
        max_classes_per_week: existing.max_classes_per_week,
        note: existing.note,
      }
    : null;

  const after = {
    unavailable: unavailable || {},
    max_classes_per_week: maxClassesPerWeek,
    note: note || null,
  };

  // Upsert availability
  const { error: upsertError } = await supabase
    .from("instructor_availability")
    .upsert(
      {
        profile_id: user.id,
        unavailable: unavailable || {},
        blocks: {}, // Clear legacy blocks
        max_classes_per_week: maxClassesPerWeek,
        note: note || null,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: "profile_id",
      }
    );

  if (upsertError) {
    console.error("Error updating availability:", upsertError);
    return { success: false, error: "Failed to save availability" };
  }

  // Record history (using admin client to bypass RLS)
  const adminClient = createAdminClient();
  await adminClient.from("instructor_availability_history").insert({
    profile_id: user.id,
    before,
    after,
    changed_by: null, // Self-service
    changed_at: new Date().toISOString(),
  });

  // Send email notification (debounced)
  // Check if there was a recent change - if so, skip email
  const hadRecentChange = await hasRecentChange(user.id, 10);

  if (!hadRecentChange) {
    // Get instructor profile for email
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .single();

    if (profile) {
      try {
        await sendAvailabilityChangedEmail({
          instructorName: profile.full_name,
          isNew,
          before,
          after,
        });
      } catch (emailError) {
        console.error("Failed to send availability email:", emailError);
        // Don't fail the action for email errors
      }
    }
  }

  revalidatePath("/instructor/availability");
  revalidatePath("/admin/assign");
  revalidatePath("/admin/instructors");

  return { success: true };
}

/**
 * Admin: Update availability for any instructor.
 * Does NOT send email notification.
 *
 * @param {string} profileId - Instructor's profile ID
 * @param {Object} unavailable - Unavailable time ranges
 * @param {number|null} maxClassesPerWeek - Max classes per week
 * @param {string|null} note - Optional note
 * @returns {Promise<{ success: boolean, error?: string }>}
 */
export async function adminUpdateAvailabilityAction(
  profileId,
  unavailable,
  maxClassesPerWeek,
  note
) {
  const supabase = await createClient();

  // Check admin permission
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

  // Validate inputs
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
    .eq("profile_id", profileId)
    .single();

  const before = existing
    ? {
        unavailable: existing.unavailable,
        blocks: existing.blocks,
        max_classes_per_week: existing.max_classes_per_week,
        note: existing.note,
      }
    : null;

  const after = {
    unavailable: unavailable || {},
    max_classes_per_week: maxClassesPerWeek,
    note: note || null,
  };

  // Upsert availability
  const { error: upsertError } = await supabase
    .from("instructor_availability")
    .upsert(
      {
        profile_id: profileId,
        unavailable: unavailable || {},
        blocks: {}, // Clear legacy blocks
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

  // Record history with admin as changed_by (no email will be sent)
  const adminClient = createAdminClient();
  await adminClient.from("instructor_availability_history").insert({
    profile_id: profileId,
    before,
    after,
    changed_by: user.id, // Admin made the change
    changed_at: new Date().toISOString(),
  });

  revalidatePath("/admin/assign");
  revalidatePath("/admin/instructors");
  revalidatePath(`/admin/instructors/${profileId}`);

  return { success: true };
}

/**
 * Bump the updated_at timestamp (for "Yes, still right" button).
 *
 * @returns {Promise<{ success: boolean, error?: string }>}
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
 * Send a reminder email to an instructor to update their availability.
 * Rate limited to once per 48 hours per instructor.
 *
 * @param {string} profileId - Instructor's profile ID
 * @returns {Promise<{ success: boolean, error?: string, rateLimited?: boolean }>}
 */
export async function sendAvailabilityReminderAction(profileId) {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  // Check admin permission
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

  // Check rate limit (48 hours = 2880 minutes)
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

  // Get instructor profile
  const { data: instructor } = await supabase
    .from("profiles")
    .select("full_name, email")
    .eq("id", profileId)
    .single();

  if (!instructor) {
    return { success: false, error: "Instructor not found" };
  }

  // Send reminder email
  try {
    // TODO: Implement sendAvailabilityReminderEmail
    // For now, just record the rate limit
    console.log(`Would send availability reminder to ${instructor.email}`);

    // Record rate limit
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
 * Send bulk reminder to all instructors to update their availability.
 * Rate limited to once per week.
 *
 * @returns {Promise<{ success: boolean, error?: string, sent?: number }>}
 */
export async function sendBulkAvailabilityReminderAction() {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  // Check admin permission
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

  // Check rate limit (7 days)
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

  // Get all instructors
  const { data: instructors } = await supabase
    .from("profiles")
    .select("id, full_name, email")
    .in("role", ["instructor", "admin"]);

  if (!instructors || instructors.length === 0) {
    return { success: true, sent: 0 };
  }

  // Record rate limit for bulk
  await adminClient.from("rate_limits").insert({
    key: rateLimitKey,
  });

  // TODO: Send emails to each instructor
  // For now, just log
  console.log(`Would send bulk availability reminder to ${instructors.length} instructors`);

  return { success: true, sent: instructors.length };
}
