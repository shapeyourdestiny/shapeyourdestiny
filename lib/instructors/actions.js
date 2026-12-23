"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath, revalidateTag } from "next/cache";
import { sendProfileInviteEmail } from "@/lib/email/index";
import { logAccountEvent } from "@/lib/instructor-notes/logger";

/**
 * Helper to verify caller is admin.
 * Checks by id (legacy schema where profile.id = auth.users.id).
 */
async function verifyAdmin(supabase) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Unauthorized", isAdmin: false };
  }

  // Look up profile by id (legacy schema where id = auth user id)
  const { data: callerProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!callerProfile || callerProfile.role !== "admin") {
    return { error: "Forbidden", isAdmin: false };
  }

  return { isAdmin: true, user };
}

/**
 * Update instructor profile information.
 */
export async function updateInstructorAction(profileId, updates) {
  const supabase = await createClient();

  // Verify caller is admin
  const auth = await verifyAdmin(supabase);
  if (!auth.isAdmin) {
    return { error: auth.error };
  }

  // Build update object with only allowed fields
  const allowedFields = ["phone", "full_name"];
  const updateData = {};

  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      // Convert empty strings to null for date fields
      if (field.includes("expires") && updates[field] === "") {
        updateData[field] = null;
      } else if (field === "full_name") {
        // Validate full_name is not empty
        const trimmed = (updates[field] || "").trim();
        if (!trimmed) {
          return { error: "Name cannot be empty" };
        }
        updateData[field] = trimmed;
      } else {
        updateData[field] = updates[field];
      }
    }
  }

  if (Object.keys(updateData).length === 0) {
    return { error: "No valid fields to update" };
  }

  const adminClient = createAdminClient();

  const { error } = await adminClient
    .from("profiles")
    .update(updateData)
    .eq("id", profileId);

  if (error) {
    console.error("Error updating profile:", error);
    return { error: "Failed to update instructor" };
  }

  revalidatePath(`/admin/instructors/${profileId}`);
  revalidatePath("/admin/instructors");

  return { success: true };
}

/**
 * Archive or restore an instructor.
 * Sets the profile status to 'archived' or 'active'.
 */
export async function archiveInstructorAction(profileId, archive = true) {
  const supabase = await createClient();

  // Verify caller is admin
  const auth = await verifyAdmin(supabase);
  if (!auth.isAdmin) {
    return { error: auth.error };
  }

  // Update status using admin client
  const adminClient = createAdminClient();
  const newStatus = archive ? "archived" : "active";

  // Try updating status column first, fall back to archived if it doesn't exist
  const { error: statusError } = await adminClient
    .from("profiles")
    .update({ status: newStatus })
    .eq("id", profileId);

  // Check if error is about missing column
  const isColumnError = statusError && (
    statusError.message?.includes("status") ||
    statusError.message?.includes("column") ||
    statusError.code === "42703"
  );

  if (isColumnError) {
    // status column doesn't exist, use archived instead
    const { error: archivedError } = await adminClient
      .from("profiles")
      .update({ archived: archive })
      .eq("id", profileId);

    if (archivedError) {
      console.error("Error updating profile status:", archivedError);
      return { error: "Failed to update instructor" };
    }
  } else if (statusError) {
    console.error("Error updating profile status:", statusError);
    return { error: "Failed to update instructor" };
  }

  revalidatePath("/admin/instructors");
  revalidatePath(`/admin/instructors/${profileId}`);
  revalidateTag("staff"); // Update public staff page
  revalidatePath("/our-team");

  // Log account event
  try {
    await logAccountEvent({
      profileId,
      event: archive ? "archived" : "restored",
      actorId: auth.user.id,
    });
  } catch (logErr) {
    console.error("Error logging archive event:", logErr);
    // Don't fail the main action
  }

  return { success: true, status: newStatus };
}

/**
 * Delete an instructor account.
 * Removes all related data including session assignments.
 */
export async function deleteInstructorAction(profileId) {
  const supabase = await createClient();

  // Verify caller is admin
  const auth = await verifyAdmin(supabase);
  if (!auth.isAdmin) {
    return { error: auth.error };
  }

  const adminClient = createAdminClient();

  // Delete class_assignments (session history)
  await adminClient
    .from("class_assignments")
    .delete()
    .eq("profile_id", profileId);

  // Clear invite_codes references
  await adminClient
    .from("invite_codes")
    .update({ used_by: null })
    .eq("used_by", profileId);

  // Delete invite codes linked to this profile (if profile_id column exists)
  try {
    await adminClient
      .from("invite_codes")
      .delete()
      .eq("profile_id", profileId);
  } catch {
    // profile_id column may not exist - ignore
  }

  // Try to delete auth user first (legacy schema where profile.id = auth.users.id)
  // This will cascade delete the profile if FK exists
  const { error: authError } = await adminClient.auth.admin.deleteUser(profileId);

  if (authError) {
    // Auth user doesn't exist or couldn't be deleted - try deleting profile directly
    console.log("Auth user delete failed (may not exist):", authError.message);

    const { error: deleteError } = await adminClient
      .from("profiles")
      .delete()
      .eq("id", profileId);

    if (deleteError) {
      console.error("Error deleting profile:", deleteError);
      return { error: "Failed to delete profile: " + deleteError.message };
    }
  }

  revalidatePath("/admin/instructors");
  revalidateTag("staff"); // Update public staff page
  revalidatePath("/our-team");

  return { success: true };
}

/**
 * Send password reset email to an instructor.
 */
export async function sendPasswordResetAction(profileId) {
  const supabase = await createClient();

  // Verify caller is admin
  const auth = await verifyAdmin(supabase);
  if (!auth.isAdmin) {
    return { error: auth.error };
  }

  // Get the instructor's email from auth.users
  const adminClient = createAdminClient();
  const { data: authUser, error: authError } =
    await adminClient.auth.admin.getUserById(profileId);

  if (authError || !authUser?.user?.email) {
    console.error("Error fetching user email:", authError);
    return { error: "Could not find user email" };
  }

  const email = authUser.user.email;

  // Send password reset email
  const { error: resetError } = await supabase.auth.resetPasswordForEmail(
    email,
    {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/instructor-login/reset-password`,
    }
  );

  if (resetError) {
    console.error("Error sending reset email:", resetError);
    return { error: "Failed to send reset email" };
  }

  return { success: true, email };
}

// Note: updateInstructorDistrictsAction and getDistrictsAction were removed
// as part of the instructor profile redesign. Districts are no longer used
// to classify instructors. See migration 20261222_instructor_program_rates.sql.

/**
 * Generate invite code in format SYD-XXXX-XXXX
 */
function generateInviteCodeInternal() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // No I, O, 0, 1 to avoid confusion
  let code = "SYD-";
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  code += "-";
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/**
 * Create a person (instructor or admin) profile before they have an account.
 * This creates a profile with status 'not_invited' or 'invited' (if sendInvite is true).
 * Returns the new profile ID and optionally invite details.
 */
export async function createUnlinkedInstructorAction({
  fullName,
  displayName,
  title,
  bio,
  staffSection = "instructor",
  showOnStaffPage = false,
  role = "instructor",
  email,
  sendInvite = false,
}) {
  const supabase = await createClient();

  // Verify caller is admin
  const auth = await verifyAdmin(supabase);
  if (!auth.isAdmin) {
    return { error: auth.error };
  }

  // Validate required fields
  const trimmedName = (fullName || "").trim();
  if (!trimmedName) {
    return { error: "Name is required" };
  }

  // Validate email if sendInvite is true
  const trimmedEmail = (email || "").trim().toLowerCase();
  if (sendInvite && (!trimmedEmail || !trimmedEmail.includes("@"))) {
    return { error: "Valid email is required to send invite" };
  }

  const adminClient = createAdminClient();

  // Determine profile role and staff section
  const profileRole = role === "admin" ? "admin" : "instructor";
  const finalStaffSection = role === "admin" ? "leadership" : staffSection;

  // Create the profile with no user_id (unlinked)
  // Generate a UUID for the profile since it's not linked to an auth user
  const profileId = crypto.randomUUID();

  const { data: newProfile, error: insertError } = await adminClient
    .from("profiles")
    .insert({
      id: profileId,
      full_name: trimmedName,
      display_name: displayName?.trim() || null,
      title: title?.trim() || null,
      bio: bio?.trim() || null,
      role: profileRole,
      status: "not_invited",
      staff_section: finalStaffSection,
      show_on_staff_page: showOnStaffPage,
      staff_sort_order: 999, // Put at end by default
      user_id: null, // Not linked to any auth user yet
    })
    .select("id")
    .single();

  if (insertError) {
    console.error("Error creating unlinked profile:", insertError);
    return { error: "Failed to create person: " + insertError.message };
  }

  let inviteResult = null;

  // If sendInvite is true and we have an email, send the invite
  if (sendInvite && trimmedEmail) {
    inviteResult = await sendInviteEmailAction(profileId, trimmedEmail);
    if (inviteResult.error) {
      // Profile was created but invite failed - still return success with warning
      revalidatePath("/admin/instructors");
      revalidateTag("staff");
      revalidatePath("/our-team");
      return {
        success: true,
        profileId,
        warning: "Profile created but invite failed: " + inviteResult.error,
      };
    }
  }

  revalidatePath("/admin/instructors");
  revalidateTag("staff");
  revalidatePath("/our-team");

  if (inviteResult) {
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const registerUrl = `${baseUrl}/instructor-login/register?code=${encodeURIComponent(inviteResult.code)}`;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    return {
      success: true,
      profileId,
      code: inviteResult.code,
      registerUrl,
      expiresAt: expiresAt.toISOString(),
      email: trimmedEmail,
    };
  }

  return { success: true, profileId };
}

/**
 * Send an invite email to an unlinked person (instructor or admin).
 * Creates an invite code tied to their profile with 30-day expiry.
 * If resending (profile status is 'invited'), reuses the existing code with new expiry.
 */
export async function sendInviteEmailAction(profileId, email) {
  const supabase = await createClient();

  // Verify caller is admin
  const auth = await verifyAdmin(supabase);
  if (!auth.isAdmin) {
    return { error: auth.error };
  }

  // Validate email
  const trimmedEmail = (email || "").trim().toLowerCase();
  if (!trimmedEmail || !trimmedEmail.includes("@")) {
    return { error: "Valid email is required" };
  }

  const adminClient = createAdminClient();

  // Get the profile to verify it exists
  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id, full_name, status, user_id, role")
    .eq("id", profileId)
    .single();

  if (profileError || !profile) {
    return { error: "Profile not found" };
  }

  if (profile.user_id) {
    return { error: "This person already has an account" };
  }

  // Allow resending if status is 'invited' or 'not_invited'
  if (profile.status !== "not_invited" && profile.status !== "invited") {
    return { error: `Cannot send invite to profile with status: ${profile.status}` };
  }

  // Check for existing unused, non-canceled invite for this profile
  const { data: existingInvite } = await adminClient
    .from("invite_codes")
    .select("id, code, canceled_at")
    .eq("profile_id", profileId)
    .is("used_by", null)
    .is("canceled_at", null)
    .maybeSingle();

  let inviteCode;
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 30);

  if (existingInvite) {
    // Reuse existing invite code, update email and expiry
    inviteCode = existingInvite.code;

    await adminClient
      .from("invite_codes")
      .update({
        sent_to: trimmedEmail,
        sent_at: new Date().toISOString(),
        expires_at: expiresAt.toISOString(),
      })
      .eq("id", existingInvite.id);
  } else {
    // Create new invite code
    inviteCode = generateInviteCodeInternal();

    const { error: inviteError } = await adminClient
      .from("invite_codes")
      .insert({
        code: inviteCode,
        role: profile.role || "instructor",
        profile_id: profileId,
        sent_to: trimmedEmail,
        sent_at: new Date().toISOString(),
        expires_at: expiresAt.toISOString(),
      });

    if (inviteError) {
      console.error("Error creating invite code:", inviteError);
      return { error: "Failed to create invite code" };
    }
  }

  // Send the email (use role for badge in email)
  try {
    await sendProfileInviteEmail({
      to: trimmedEmail,
      code: inviteCode,
      fullName: profile.full_name,
      role: profile.role,
    });
  } catch (emailError) {
    console.error("Failed to send invite email:", emailError);
    return { error: "Failed to send email: " + emailError.message };
  }

  // Update profile status to 'invited'
  await adminClient
    .from("profiles")
    .update({ status: "invited" })
    .eq("id", profileId);

  // Log invite event
  const isResend = profile.status === "invited";
  try {
    await logAccountEvent({
      profileId,
      event: isResend ? "invite_resent" : "invited",
      details: { email: trimmedEmail },
      actorId: auth.user.id,
    });
  } catch (logErr) {
    console.error("Error logging invite event:", logErr);
    // Don't fail the main action
  }

  revalidatePath("/admin/instructors");
  revalidatePath(`/admin/instructors/${profileId}`);

  return {
    success: true,
    email: trimmedEmail,
    code: inviteCode,
    expiresAt: expiresAt.toISOString(),
  };
}

/**
 * Cancel an invite for a profile.
 * Marks the invite code as canceled and sets profile status to 'not_invited'.
 */
export async function cancelInviteAction(profileId) {
  const supabase = await createClient();

  // Verify caller is admin
  const auth = await verifyAdmin(supabase);
  if (!auth.isAdmin) {
    return { error: auth.error };
  }

  const adminClient = createAdminClient();

  // Get the profile
  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id, status, user_id")
    .eq("id", profileId)
    .single();

  if (profileError || !profile) {
    return { error: "Profile not found" };
  }

  if (profile.user_id) {
    return { error: "Cannot cancel invite for a profile that already has an account" };
  }

  // Find the unused invite code for this profile
  const { data: invite, error: inviteError } = await adminClient
    .from("invite_codes")
    .select("id")
    .eq("profile_id", profileId)
    .is("used_by", null)
    .is("canceled_at", null)
    .maybeSingle();

  if (inviteError) {
    console.error("Error finding invite:", inviteError);
    return { error: "Failed to find invite" };
  }

  if (!invite) {
    return { error: "No active invite found for this profile" };
  }

  // Mark invite as canceled
  const { error: cancelError } = await adminClient
    .from("invite_codes")
    .update({
      canceled_at: new Date().toISOString(),
      canceled_by: auth.user.id,
    })
    .eq("id", invite.id);

  if (cancelError) {
    console.error("Error canceling invite:", cancelError);
    return { error: "Failed to cancel invite" };
  }

  // Update profile status to 'not_invited'
  await adminClient
    .from("profiles")
    .update({ status: "not_invited" })
    .eq("id", profileId);

  revalidatePath("/admin/instructors");
  revalidatePath(`/admin/instructors/${profileId}`);

  return { success: true };
}

/**
 * Get invite details for a profile.
 */
export async function getInviteForProfileAction(profileId) {
  const supabase = await createClient();

  // Verify caller is admin
  const auth = await verifyAdmin(supabase);
  if (!auth.isAdmin) {
    return { error: auth.error };
  }

  const adminClient = createAdminClient();

  // Get the latest invite for this profile
  const { data: invite, error } = await adminClient
    .from("invite_codes")
    .select("id, code, sent_to, sent_at, expires_at, used_by, used_at, canceled_at, canceled_by")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Error fetching invite:", error);
    return { error: "Failed to fetch invite" };
  }

  if (!invite) {
    return { invite: null };
  }

  // Generate register URL
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const registerUrl = `${baseUrl}/instructor-login/register?code=${encodeURIComponent(invite.code)}`;

  return {
    invite: {
      ...invite,
      registerUrl,
    },
  };
}

/**
 * Link an existing profile to a newly created auth user.
 * Called during sign-up when using an invite code tied to a profile.
 */
/**
 * Update an instructor's pay rate.
 */
export async function updatePayRateAction(profileId, ratePerClass) {
  const supabase = await createClient();

  // Verify caller is admin
  const auth = await verifyAdmin(supabase);
  if (!auth.isAdmin) {
    return { error: auth.error };
  }

  // Validate rate
  const rate = parseFloat(ratePerClass);
  if (isNaN(rate) || rate < 0) {
    return { error: "Invalid rate" };
  }

  const adminClient = createAdminClient();

  // Upsert the pay rate
  const { error } = await adminClient
    .from("instructor_pay_rates")
    .upsert({
      profile_id: profileId,
      rate_per_class: rate,
      updated_at: new Date().toISOString(),
      updated_by: auth.user.id,
    }, {
      onConflict: "profile_id",
    });

  if (error) {
    console.error("Error updating pay rate:", error);
    return { error: "Failed to update pay rate" };
  }

  revalidatePath(`/admin/instructors/${profileId}`);

  return { success: true };
}

/**
 * Get program rates for an instructor.
 */
export async function getProgramRatesAction(profileId) {
  const supabase = await createClient();

  // Verify caller is admin
  const auth = await verifyAdmin(supabase);
  if (!auth.isAdmin) {
    return { error: auth.error };
  }

  const { data: rates, error } = await supabase
    .from("instructor_program_rates")
    .select("id, program, rate, unit, effective_date")
    .eq("profile_id", profileId)
    .order("effective_date", { ascending: false });

  if (error) {
    console.error("Error fetching program rates:", error);
    return { error: "Failed to fetch program rates" };
  }

  return { rates: rates || [] };
}

/**
 * Save program rates for an instructor.
 * Preserves rate history - only inserts new rows for changed rates.
 * Creates a "pay" note entry listing all changes.
 * rates: Array of { program, rate, unit, effective_date }
 */
export async function saveProgramRatesAction(profileId, rates) {
  const supabase = await createClient();

  // Verify caller is admin
  const auth = await verifyAdmin(supabase);
  if (!auth.isAdmin) {
    return { error: auth.error };
  }

  const adminClient = createAdminClient();
  const today = new Date().toISOString().split("T")[0];

  // Fetch existing rates for this profile
  const { data: existingRates, error: fetchError } = await adminClient
    .from("instructor_program_rates")
    .select("id, program, rate, unit, effective_date")
    .eq("profile_id", profileId)
    .order("effective_date", { ascending: false });

  if (fetchError) {
    console.error("Error fetching existing rates:", fetchError);
    return { error: "Failed to fetch existing rates: " + fetchError.message };
  }

  // Get the current rate for each program (newest row on or before today, or any future row)
  const getCurrentRate = (program) => {
    const programRates = (existingRates || []).filter((r) => r.program === program);
    // First check for a rate effective today or earlier
    const current = programRates.find((r) => r.effective_date <= today);
    // If no current rate, check for a future-dated rate
    const future = programRates.find((r) => r.effective_date > today);
    return current || future || null;
  };

  const changes = [];
  const toInsert = [];

  // Process each rate from the popup
  for (const newRate of rates || []) {
    if (newRate.rate == null || newRate.rate === "" || isNaN(parseFloat(newRate.rate))) {
      continue; // Skip empty rates
    }

    const program = newRate.program;
    const rate = parseFloat(newRate.rate);
    const unit = newRate.unit || "class";
    const effectiveDate = newRate.effective_date || today;

    const currentRate = getCurrentRate(program);

    // Check if this is a change
    const isNew = !currentRate;
    const rateChanged = currentRate && (
      currentRate.rate !== rate ||
      currentRate.unit !== unit ||
      currentRate.effective_date !== effectiveDate
    );

    if (isNew || rateChanged) {
      // Check if there's already a row for this exact (profile, program, effective_date)
      const existingForDate = (existingRates || []).find(
        (r) => r.program === program && r.effective_date === effectiveDate
      );

      if (existingForDate) {
        // Update existing row for this date
        const { error: updateError } = await adminClient
          .from("instructor_program_rates")
          .update({ rate, unit })
          .eq("id", existingForDate.id);

        if (updateError) {
          console.error("Error updating rate:", updateError);
          return { error: "Failed to update rate: " + updateError.message };
        }
      } else {
        // Insert new row
        toInsert.push({
          profile_id: profileId,
          program,
          rate,
          unit,
          effective_date: effectiveDate,
          created_by: auth.user.id,
        });
      }

      // Track change for the note
      const programLabel = program === "training" ? "Training" :
        program.charAt(0).toUpperCase() + program.slice(1);
      const oldValue = currentRate
        ? `$${Number(currentRate.rate).toFixed(0)} / ${currentRate.unit}`
        : "Not set";
      const newValue = `$${rate.toFixed(0)} / ${unit}`;

      changes.push({
        program: programLabel,
        from: oldValue,
        to: newValue,
        effectiveDate,
      });
    }
  }

  // Insert all new rates
  if (toInsert.length > 0) {
    const { error: insertError } = await adminClient
      .from("instructor_program_rates")
      .insert(toInsert);

    if (insertError) {
      console.error("Error inserting rates:", insertError);
      return { error: "Failed to save rates: " + insertError.message };
    }
  }

  // Create a "pay" note entry if there were any changes
  if (changes.length > 0) {
    const changeLines = changes.map((c) =>
      `${c.program}: ${c.from} → ${c.to} from ${c.effectiveDate}`
    );

    const noteData = {
      profile_id: profileId,
      type: "pay",
      title: "Pay rates updated",
      note_date: today,
      body: changeLines.join("\n"),
      details: { changes },
      created_by: auth.user.id,
    };

    const { error: noteError } = await adminClient
      .from("instructor_notes")
      .insert(noteData);

    if (noteError) {
      console.error("Error creating pay note:", noteError);
      // Don't fail the save, just log the error
    }
  }

  revalidatePath(`/admin/instructors/${profileId}`);

  return { success: true, changesCount: changes.length };
}

export async function linkProfileToUserAction(inviteCode, authUserId) {
  const adminClient = createAdminClient();

  // Find the invite code
  const { data: invite, error: inviteError } = await adminClient
    .from("invite_codes")
    .select("id, profile_id, used_by, expires_at, canceled_at")
    .eq("code", inviteCode)
    .single();

  if (inviteError || !invite) {
    return { error: "Invalid invite code" };
  }

  if (invite.used_by) {
    return { error: "Invite code already used" };
  }

  // Check if canceled
  if (invite.canceled_at) {
    return { error: "Invite code has been canceled" };
  }

  // Check expiry
  if (invite.expires_at && new Date(invite.expires_at) < new Date()) {
    return { error: "Invite code has expired" };
  }

  // If invite has a profile_id, link that profile to this user
  if (invite.profile_id) {
    const { error: linkError } = await adminClient
      .from("profiles")
      .update({
        user_id: authUserId,
        status: "active",
      })
      .eq("id", invite.profile_id);

    if (linkError) {
      console.error("Error linking profile:", linkError);
      return { error: "Failed to link profile" };
    }

    // Mark invite as used with timestamp
    await adminClient
      .from("invite_codes")
      .update({
        used_by: authUserId,
        used_at: new Date().toISOString(),
      })
      .eq("id", invite.id);

    // Log joined event
    try {
      await logAccountEvent({
        profileId: invite.profile_id,
        event: "joined",
        actorId: null, // System event
      });
    } catch (logErr) {
      console.error("Error logging joined event:", logErr);
      // Don't fail the main action
    }

    revalidateTag("staff");
    revalidatePath("/our-team");

    return { success: true, profileId: invite.profile_id, linked: true };
  }

  // No profile_id - this is a regular invite (old flow)
  // Mark as used with timestamp, caller will create profile normally
  await adminClient
    .from("invite_codes")
    .update({
      used_by: authUserId,
      used_at: new Date().toISOString(),
    })
    .eq("id", invite.id);

  return { success: true, linked: false };
}
