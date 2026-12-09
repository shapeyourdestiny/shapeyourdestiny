import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeClassOccurrences } from "@/lib/schedule/occurrences";
import { PROGRAMS } from "@/lib/programs";

/**
 * Format a date as YYYY-MM-DD
 */
function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Get today's date as YYYY-MM-DD in America/Los_Angeles timezone
 */
function getTodayLA() {
  const now = new Date();
  const laDate = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  return formatDate(laDate);
}

/**
 * Compute next class date for a given class assignment
 */
function computeNextClass(cls, today, holidays = [], programOffDays = []) {
  if (!cls || !cls.start_date || !cls.days) return null;

  const classHolidays = holidays.map((h) => ({
    date: h.date,
    name: h.name,
    time_period: h.time_period || "all_day",
  }));

  const classOffDays = programOffDays
    .filter((od) => !od.program || od.program === cls.program)
    .map((od) => ({
      date: od.date,
      reason: od.reason,
    }));

  const result = computeClassOccurrences({
    startDate: cls.start_date,
    days: cls.days,
    targetSessions: cls.target_sessions,
    holidays: classHolidays,
    programOffDays: classOffDays,
    classTime: cls.time,
    rangeEnd: null,
  });

  // Find first occurrence >= today
  for (const occ of result.occurrences) {
    if (occ.date >= today) {
      return {
        date: occ.date,
        time: cls.time,
        schoolName: cls.schools?.name,
      };
    }
  }

  return null;
}

/**
 * Get list of all instructors with session counts, district info, and staff page data.
 * Used for the admin instructors list page.
 */
export async function getInstructorsList() {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  // Fetch all instructor profiles with staff page fields
  let profiles;
  let profilesError;

  const { data: profilesWithStatus, error: statusError } = await supabase
    .from("profiles")
    .select(`
      id, full_name, role, status, created_at, phone,
      display_name, title, bio, headshot_path,
      staff_section, staff_sort_order, show_on_staff_page, staff_quote,
      user_id
    `)
    .in("role", ["instructor", "admin"])
    .order("created_at", { ascending: false });

  // Check if error is about missing column (status)
  const isColumnError = statusError && (
    statusError.message?.includes("status") ||
    statusError.message?.includes("column") ||
    statusError.code === "42703" // PostgreSQL undefined_column error
  );

  if (isColumnError) {
    // status column doesn't exist, fall back to archived
    const { data: profilesWithArchived, error: archivedError } = await supabase
      .from("profiles")
      .select("id, full_name, role, archived, created_at")
      .in("role", ["instructor", "admin"])
      .order("created_at", { ascending: false });

    profiles = (profilesWithArchived || []).map((p) => ({
      ...p,
      status: p.archived ? "archived" : "active",
    }));
    profilesError = archivedError;
  } else {
    profiles = profilesWithStatus;
    profilesError = statusError;
  }

  if (profilesError) {
    console.error("Error fetching profiles:", profilesError);
    return [];
  }

  if (!profiles || profiles.length === 0) {
    return [];
  }

  const profileIds = profiles.map((p) => p.id);

  // Get session counts per instructor (count of class_assignments)
  const { data: assignments, error: assignmentsError } = await supabase
    .from("class_assignments")
    .select("profile_id, class_id")
    .in("profile_id", profileIds);

  if (assignmentsError) {
    console.error("Error fetching assignments:", assignmentsError);
  }

  // Count assignments per instructor
  const sessionCounts = {};
  (assignments || []).forEach((a) => {
    sessionCounts[a.profile_id] = (sessionCounts[a.profile_id] || 0) + 1;
  });

  // Get instructor-district relationships
  const { data: instructorDistricts, error: idError } = await supabase
    .from("instructor_districts")
    .select("profile_id, district_id, districts:district_id(name)")
    .in("profile_id", profileIds);

  if (idError) {
    console.error("Error fetching instructor districts:", idError);
  }

  // Group districts by instructor
  const districtsByInstructor = {};
  const districtListByInstructor = {};
  (instructorDistricts || []).forEach((id) => {
    if (!districtsByInstructor[id.profile_id]) {
      districtsByInstructor[id.profile_id] = [];
      districtListByInstructor[id.profile_id] = [];
    }
    if (id.districts?.name) {
      districtsByInstructor[id.profile_id].push(id.districts.name);
      districtListByInstructor[id.profile_id].push({
        id: id.district_id,
        name: id.districts.name,
      });
    }
  });

  // Get programs per instructor from class assignments with full class data
  const { data: classAssignments } = await supabase
    .from("class_assignments")
    .select(`
      profile_id,
      classes:class_id (
        id,
        program,
        days,
        time,
        start_date,
        target_sessions,
        schools:school_id (
          id,
          name
        )
      )
    `)
    .in("profile_id", profileIds);

  const programsByInstructor = {};
  const classesByInstructor = {};
  (classAssignments || []).forEach((ca) => {
    if (!programsByInstructor[ca.profile_id]) {
      programsByInstructor[ca.profile_id] = new Set();
      classesByInstructor[ca.profile_id] = [];
    }
    if (ca.classes?.program) {
      programsByInstructor[ca.profile_id].add(ca.classes.program);
    }
    if (ca.classes) {
      classesByInstructor[ca.profile_id].push(ca.classes);
    }
  });

  // Fetch holidays and program off days for next class calculation
  const today = getTodayLA();
  const { data: holidays } = await supabase
    .from("holidays")
    .select("date, name, time_period")
    .order("date");

  const { data: programOffDays } = await supabase
    .from("program_off_days")
    .select("date, reason, program")
    .order("date");

  // Calculate teaches at and next class for each instructor
  const teachesAtByInstructor = {};
  const nextClassByInstructor = {};

  for (const profileId of profileIds) {
    const classes = classesByInstructor[profileId] || [];

    // Get unique school names (teaches at)
    const schoolNames = [...new Set(
      classes
        .map((c) => c.schools?.name)
        .filter(Boolean)
    )];
    teachesAtByInstructor[profileId] = schoolNames.join(", ") || null;

    // Find next class (earliest upcoming)
    let earliestNext = null;
    for (const cls of classes) {
      const next = computeNextClass(cls, today, holidays || [], programOffDays || []);
      if (next && (!earliestNext || next.date < earliestNext.date)) {
        earliestNext = next;
      }
    }
    nextClassByInstructor[profileId] = earliestNext;
  }

  // Get emails from auth.users (only for profiles with user_id)
  const emailMap = {};
  for (const profile of profiles) {
    // Use user_id if available, otherwise fall back to id (for legacy profiles)
    const authId = profile.user_id || profile.id;
    if (!authId) continue; // Skip profiles with no auth user
    try {
      const { data: authUser } = await adminClient.auth.admin.getUserById(authId);
      if (authUser?.user?.email) {
        emailMap[profile.id] = authUser.user.email;
      }
    } catch {
      // Skip if user doesn't exist
    }
  }

  // Generate headshot URLs
  const headshotUrls = {};
  for (const profile of profiles) {
    if (profile.headshot_path) {
      const { data: signedData } = await adminClient.storage
        .from("staff-headshots")
        .createSignedUrl(profile.headshot_path, 3600); // 1 hour
      headshotUrls[profile.id] = signedData?.signedUrl || null;
    }
  }

  // Fetch instructor notes for attention flags
  // Check for overdue follow-ups and overdue reviews
  const needsAttentionMap = {};

  try {
    // Fetch notes with overdue follow-ups
    const { data: overdueFollowUps } = await supabase
      .from("instructor_notes")
      .select("profile_id, follow_up_date")
      .is("archived_at", null)
      .is("follow_up_done_at", null)
      .lt("follow_up_date", today);

    (overdueFollowUps || []).forEach((n) => {
      needsAttentionMap[n.profile_id] = true;
    });

    // Fetch review notes with overdue next_review_date
    const { data: overdueReviews } = await supabase
      .from("instructor_notes")
      .select("profile_id, details")
      .eq("type", "review")
      .is("archived_at", null);

    (overdueReviews || []).forEach((n) => {
      if (n.details?.next_review_date && n.details.next_review_date < today) {
        needsAttentionMap[n.profile_id] = true;
      }
    });
  } catch {
    // instructor_notes table may not exist yet
  }

  // Build final list with all data
  const results = profiles.map((profile) => {
    const showOnStaffPage = profile.show_on_staff_page ?? true;
    const isActive = profile.status === "active";
    const hasHeadshot = !!profile.headshot_path;
    const hasBio = !!profile.bio;
    const isAdmin = profile.role === "admin";

    // Determine staff page label
    let staffPageLabel = "Off the site";
    let staffPageStatus = "off";
    if (profile.status === "not_invited") {
      // Not invited yet - show on staff page but no account
      if (showOnStaffPage) {
        staffPageLabel = "Live (no account)";
        staffPageStatus = "live";
        if (!hasHeadshot && !hasBio) {
          staffPageStatus = "live-incomplete";
        }
      } else {
        staffPageLabel = "Hidden";
        staffPageStatus = "hidden";
      }
    } else if (profile.status === "invited") {
      staffPageLabel = "Invited";
      staffPageStatus = "pending";
    } else if (isActive) {
      if (showOnStaffPage) {
        staffPageLabel = "Live";
        staffPageStatus = "live";
        if (!hasHeadshot && !hasBio) {
          staffPageLabel = "Live";
          staffPageStatus = "live-incomplete";
        }
      } else {
        staffPageLabel = "Hidden";
        staffPageStatus = "hidden";
      }
    }

    // Needs profile = Live but missing photo or bio
    const needsProfile = staffPageStatus === "live" && (!hasHeadshot || !hasBio);

    // Has account = user_id is set
    const hasAccount = !!profile.user_id;

    // Default admins to leadership section
    const staffSection = profile.staff_section || (isAdmin ? "leadership" : "instructor");

    return {
      id: profile.id,
      full_name: profile.full_name,
      role: profile.role,
      status: profile.status || "active",
      sessionCount: sessionCounts[profile.id] || 0,
      districts: districtsByInstructor[profile.id]?.join(", ") || "—",
      districtList: districtListByInstructor[profile.id] || [],
      programs: Array.from(programsByInstructor[profile.id] || []),
      created_at: profile.created_at,
      email: emailMap[profile.id] || null,
      phone: profile.phone,
      // Staff page fields
      display_name: profile.display_name,
      title: profile.title,
      bio: profile.bio,
      headshot_path: profile.headshot_path,
      headshotUrl: headshotUrls[profile.id] || null,
      staff_section: staffSection,
      staff_sort_order: profile.staff_sort_order || 0,
      show_on_staff_page: showOnStaffPage,
      staff_quote: profile.staff_quote,
      staffPageLabel,
      staffPageStatus,
      needsProfile,
      hasHeadshot,
      hasBio,
      hasAccount,
      user_id: profile.user_id,
      needsAttention: needsAttentionMap[profile.id] || false,
      teachesAt: teachesAtByInstructor[profile.id] || null,
      nextClass: nextClassByInstructor[profile.id] || null,
    };
  });

  // Sort: admins first, then by name
  results.sort((a, b) => {
    // Admins first
    if (a.role === "admin" && b.role !== "admin") return -1;
    if (a.role !== "admin" && b.role === "admin") return 1;
    // Then by name
    return a.full_name.localeCompare(b.full_name);
  });

  return results;
}

/**
 * Get detailed information about a single instructor.
 * Used for the admin instructor detail page.
 */
export async function getInstructorDetail(profileId) {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  // Fetch profile - try with new columns, fall back if they don't exist
  let profile;
  let profileError;

  const { data: profileWithNew, error: newError } = await supabase
    .from("profiles")
    .select(`
      id, full_name, role, status, phone, created_at, user_id,
      display_name, title, bio, headshot_path, staff_section, staff_sort_order, show_on_staff_page, staff_quote
    `)
    .eq("id", profileId)
    .single();

  // Check if error is about missing columns
  const isColumnError = newError && (
    newError.message?.includes("status") ||
    newError.message?.includes("phone") ||
    newError.message?.includes("column") ||
    newError.code === "42703" // PostgreSQL undefined_column error
  );

  if (isColumnError) {
    // New columns don't exist, fall back
    const { data: profileOld, error: oldError } = await supabase
      .from("profiles")
      .select("id, full_name, role, archived, created_at, user_id")
      .eq("id", profileId)
      .single();

    if (profileOld) {
      profile = {
        ...profileOld,
        status: profileOld.archived ? "archived" : "active",
        phone: null,
        display_name: null,
        title: null,
        bio: null,
        headshot_path: null,
        staff_section: "instructor",
        staff_sort_order: 0,
        show_on_staff_page: true,
        staff_quote: null,
      };
    }
    profileError = oldError;
  } else {
    profile = profileWithNew;
    profileError = newError;
  }

  if (profileError || !profile) {
    console.error("Error fetching profile:", profileError);
    return null;
  }

  // Get email from auth.users via admin client
  let email = null;
  try {
    const { data: authUser, error: authError } =
      await adminClient.auth.admin.getUserById(profileId);
    if (!authError && authUser?.user) {
      email = authUser.user.email;
    }
  } catch (err) {
    console.error("Error fetching auth user:", err);
  }

  // Get class assignments with class and school info
  const { data: assignments, error: assignmentsError } = await supabase
    .from("class_assignments")
    .select(`
      id,
      class_id,
      slot_type,
      classes:class_id (
        id,
        days,
        time,
        start_date,
        target_sessions,
        program,
        schools:school_id (
          id,
          name,
          districts:district_id (
            id,
            name
          )
        )
      )
    `)
    .eq("profile_id", profileId);

  if (assignmentsError) {
    console.error("Error fetching assignments:", assignmentsError);
  }

  const assignmentsList = assignments || [];

  // Calculate session breakdown by program
  const sessionsByProgram = {};
  PROGRAMS.forEach(p => { sessionsByProgram[p.key] = 0; });
  assignmentsList.forEach((a) => {
    const program = a.classes?.program || "wellness";
    sessionsByProgram[program] = (sessionsByProgram[program] || 0) + 1;
  });

  // Calculate sessions per district
  const sessionsByDistrict = {};
  assignmentsList.forEach((a) => {
    const districtName = a.classes?.schools?.districts?.name;
    if (districtName) {
      sessionsByDistrict[districtName] =
        (sessionsByDistrict[districtName] || 0) + 1;
    }
  });

  // Get instructor's assigned districts
  const { data: instructorDistricts, error: idError } = await supabase
    .from("instructor_districts")
    .select("district_id, districts:district_id(name)")
    .eq("profile_id", profileId);

  if (idError) {
    console.error("Error fetching instructor districts:", idError);
  }

  const districts = (instructorDistricts || [])
    .filter((id) => id.districts?.name)
    .map((id) => ({
      id: id.district_id,
      name: id.districts.name,
      sessionCount: sessionsByDistrict[id.districts.name] || 0,
    }));

  // Fetch holidays for upcoming sessions calculation
  const { data: holidays, error: holidaysError } = await supabase
    .from("holidays")
    .select("date, name, time_period")
    .order("date");

  if (holidaysError) {
    console.error("Error fetching holidays:", holidaysError);
  }

  // Fetch program off days
  const { data: programOffDays, error: podError } = await supabase
    .from("program_off_days")
    .select("date, reason, program")
    .order("date");

  if (podError) {
    console.error("Error fetching program off days:", podError);
  }

  // Calculate upcoming sessions
  const today = formatDate(new Date());
  const upcomingSessions = [];

  assignmentsList.forEach((a) => {
    const cls = a.classes;
    if (!cls || !cls.start_date || !cls.days) return;

    const school = cls.schools;
    if (!school) return;

    // Filter holidays and off days for this class's program
    const classHolidays = (holidays || []).map((h) => ({
      date: h.date,
      name: h.name,
      time_period: h.time_period || 'all_day',
    }));

    const classOffDays = (programOffDays || [])
      .filter((od) => !od.program || od.program === cls.program)
      .map((od) => ({
        date: od.date,
        reason: od.reason,
      }));

    // Compute occurrences
    const result = computeClassOccurrences({
      startDate: cls.start_date,
      days: cls.days,
      targetSessions: cls.target_sessions,
      holidays: classHolidays,
      programOffDays: classOffDays,
      classTime: cls.time,
      rangeEnd: null, // Use targetSessions to determine end
    });

    // Filter to future dates
    result.occurrences.forEach((occ) => {
      if (occ.date >= today) {
        upcomingSessions.push({
          date: occ.date,
          weekday: occ.weekday,
          time: cls.time,
          schoolName: school.name,
          schoolId: school.id,
          classId: cls.id,
          program: cls.program,
        });
      }
    });
  });

  // Sort by date and take first 5
  upcomingSessions.sort((a, b) => a.date.localeCompare(b.date));
  const nextSessions = upcomingSessions.slice(0, 5);

  // Total session count
  const totalSessions = assignmentsList.length;

  // Get headshot signed URL if exists
  let headshotUrl = null;
  if (profile.headshot_path) {
    const { data: signedData } = await adminClient.storage
      .from("staff-headshots")
      .createSignedUrl(profile.headshot_path, 300);
    headshotUrl = signedData?.signedUrl || null;
  }

  // Determine staff page live status
  let staffLiveStatus = "Deactivated";
  if (profile.status === "active") {
    staffLiveStatus = profile.show_on_staff_page ? "Live" : "Hidden";
  }

  return {
    id: profile.id,
    full_name: profile.full_name,
    role: profile.role,
    status: profile.status || "active",
    phone: profile.phone,
    email,
    created_at: profile.created_at,
    totalSessions,
    sessionsByProgram,
    districts,
    upcomingSessions: nextSessions,
    upcomingCount: upcomingSessions.length,
    // Staff page fields
    display_name: profile.display_name,
    title: profile.title,
    bio: profile.bio,
    headshot_path: profile.headshot_path,
    headshotUrl,
    staff_section: profile.staff_section || "instructor",
    staff_sort_order: profile.staff_sort_order || 0,
    show_on_staff_page: profile.show_on_staff_page ?? true,
    staff_quote: profile.staff_quote,
    staffLiveStatus,
    hasAccount: !!profile.user_id,
  };
}

/**
 * Get invite history - all invite codes with profile info.
 * Returns codes sorted by sent_at descending.
 */
export async function getInviteHistory() {
  const adminClient = createAdminClient();

  // Fetch all invite codes with profile info
  const { data: invites, error } = await adminClient
    .from("invite_codes")
    .select(`
      id,
      code,
      role,
      sent_to,
      sent_at,
      expires_at,
      used_by,
      used_at,
      canceled_at,
      canceled_by,
      profile_id,
      created_at
    `)
    .order("sent_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching invite history:", error);
    return { invites: [], counts: { waiting: 0, expired: 0, signedUp: 0, canceled: 0 } };
  }

  // Get profile info for invites with profile_id
  const profileIds = [...new Set((invites || []).map(i => i.profile_id).filter(Boolean))];
  const profileMap = {};

  if (profileIds.length > 0) {
    const { data: profiles } = await adminClient
      .from("profiles")
      .select("id, full_name, role, headshot_path")
      .in("id", profileIds);

    (profiles || []).forEach(p => {
      profileMap[p.id] = p;
    });
  }

  // Get canceler names
  const cancelerIds = [...new Set((invites || []).map(i => i.canceled_by).filter(Boolean))];
  const cancelerMap = {};

  if (cancelerIds.length > 0) {
    const { data: cancelers } = await adminClient
      .from("profiles")
      .select("id, full_name")
      .in("id", cancelerIds);

    (cancelers || []).forEach(p => {
      cancelerMap[p.id] = p.full_name;
    });
  }

  // Get signed headshot URLs for profiles with headshots
  const headshotUrls = {};
  for (const profile of Object.values(profileMap)) {
    if (profile.headshot_path) {
      const { data: signedData } = await adminClient.storage
        .from("staff-headshots")
        .createSignedUrl(profile.headshot_path, 3600);
      headshotUrls[profile.id] = signedData?.signedUrl || null;
    }
  }

  const now = new Date();
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

  // Count statuses
  let waiting = 0;
  let expired = 0;
  let signedUp = 0;
  let canceled = 0;

  const enrichedInvites = (invites || []).map(invite => {
    const profile = invite.profile_id ? profileMap[invite.profile_id] : null;

    // Determine status
    let status;
    let statusDetail = null;

    if (invite.used_by) {
      status = "signed_up";
      statusDetail = invite.used_at;
      signedUp++;
    } else if (invite.canceled_at) {
      status = "canceled";
      statusDetail = {
        at: invite.canceled_at,
        by: cancelerMap[invite.canceled_by] || "Unknown",
      };
      canceled++;
    } else if (invite.expires_at && new Date(invite.expires_at) < now) {
      status = "expired";
      statusDetail = invite.expires_at;
      expired++;
    } else {
      status = "waiting";
      statusDetail = invite.expires_at;
      waiting++;
    }

    return {
      id: invite.id,
      code: invite.code,
      role: invite.role,
      sentTo: invite.sent_to,
      sentAt: invite.sent_at,
      expiresAt: invite.expires_at,
      status,
      statusDetail,
      profileId: invite.profile_id,
      profileName: profile?.full_name || null,
      profileRole: profile?.role || invite.role,
      headshotUrl: profile ? headshotUrls[profile.id] || null : null,
      registerUrl: `${baseUrl}/instructor-login/register?code=${encodeURIComponent(invite.code)}`,
    };
  });

  return {
    invites: enrichedInvites,
    counts: { waiting, expired, signedUp, canceled },
  };
}
