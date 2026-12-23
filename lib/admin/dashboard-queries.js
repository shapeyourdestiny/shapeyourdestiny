/**
 * Admin Dashboard Queries
 * =======================
 * Data fetching for the admin home dashboard.
 */

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { INSTRUCTOR_SLOTS } from "@/lib/schedule/slots";
import { PROGRAMS, programColor } from "@/lib/programs";

/**
 * Format a Date as YYYY-MM-DD
 */
function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Get today in LA timezone
 */
function getTodayLA() {
  const now = new Date();
  const laDate = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  return formatDate(laDate);
}

/**
 * Get start of week (Monday) for a given date
 */
function getWeekStart(dateStr) {
  const date = new Date(dateStr + "T12:00:00");
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  date.setDate(diff);
  return formatDate(date);
}

/**
 * Get end of week (Sunday) for a given date
 */
function getWeekEnd(dateStr) {
  const start = new Date(getWeekStart(dateStr) + "T12:00:00");
  start.setDate(start.getDate() + 6);
  return formatDate(start);
}

/**
 * Get greeting based on time of day in LA
 */
export function getGreeting() {
  const now = new Date();
  const laTime = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const hour = laTime.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/**
 * Get sessions for a week with holiday/break detection
 */
export async function getWeekSessions(weekStartDate) {
  const supabase = await createClient();
  const weekStart = getWeekStart(weekStartDate);
  const weekEnd = getWeekEnd(weekStartDate);

  // Get all classes with assignments
  const { data: classes } = await supabase
    .from("classes")
    .select(`
      id, days, time, end_time, start_date, end_date, target_sessions, program, day_times,
      schools:school_id (id, name, short_name),
      class_assignments (
        profile_id, slot_type,
        profiles:profile_id (id, full_name)
      )
    `)
    .lte("start_date", weekEnd)
    .or(`end_date.is.null,end_date.gte.${weekStart}`);

  // Get holidays
  const { data: holidays } = await supabase
    .from("holidays")
    .select("date, name, time_period")
    .gte("date", weekStart)
    .lte("date", weekEnd);

  // Get program off days
  const { data: programOffDays } = await supabase
    .from("program_off_days")
    .select("date, reason, program")
    .gte("date", weekStart)
    .lte("date", weekEnd);

  // Get session changes (absences)
  const { data: sessionChanges } = await supabase
    .from("session_changes")
    .select(`
      class_id, session_date, slot_type,
      absent_profile_id, sub_profile_id,
      absentProfile:absent_profile_id (id, full_name),
      subProfile:sub_profile_id (id, full_name)
    `)
    .gte("session_date", weekStart)
    .lte("session_date", weekEnd);

  // Build session change map
  const absenceMap = new Map();
  (sessionChanges || []).forEach((sc) => {
    const key = `${sc.class_id}|${sc.session_date}`;
    if (!absenceMap.has(key)) absenceMap.set(key, []);
    absenceMap.get(key).push(sc);
  });

  // Build holiday map (date -> name)
  const holidayMap = new Map();
  const breakDates = new Set();
  (holidays || []).forEach((h) => {
    holidayMap.set(h.date, h.name);
    breakDates.add(h.date);
  });

  // Build program off day set
  const programOffMap = new Map();
  (programOffDays || []).forEach((pod) => {
    if (!programOffMap.has(pod.date)) programOffMap.set(pod.date, new Set());
    programOffMap.get(pod.date).add(pod.program);
  });

  // Build day structure for the week
  const days = [];
  const dateObj = new Date(weekStart + "T12:00:00");
  const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  for (let i = 0; i < 7; i++) {
    const dateStr = formatDate(dateObj);
    const dayOfWeek = dateObj.getDay();
    const weekdayName = weekdayNames[dayOfWeek];

    days.push({
      date: dateStr,
      dayNum: dateObj.getDate(),
      weekday: weekdayName,
      isToday: dateStr === getTodayLA(),
      isBreak: breakDates.has(dateStr),
      holidayName: holidayMap.get(dateStr) || null,
      sessions: [],
    });

    dateObj.setDate(dateObj.getDate() + 1);
  }

  // Find consecutive break days for label
  let breakLabel = null;
  let breakStartIdx = -1;
  let breakEndIdx = -1;
  for (let i = 0; i < 7; i++) {
    if (days[i].isBreak) {
      if (breakStartIdx === -1) breakStartIdx = i;
      breakEndIdx = i;
    }
  }
  if (breakStartIdx !== -1 && breakEndIdx !== -1) {
    const breakName = days[breakStartIdx].holidayName || "Break";
    // Find next non-break day
    const nextNonBreakDate = new Date(days[breakEndIdx].date + "T12:00:00");
    nextNonBreakDate.setDate(nextNonBreakDate.getDate() + 1);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const backDay = weekdayNames[nextNonBreakDate.getDay()];
    const backDate = `${months[nextNonBreakDate.getMonth()]} ${nextNonBreakDate.getDate()}`;
    breakLabel = {
      text: `${breakName} · back ${backDay}, ${backDate}`,
      startIdx: breakStartIdx,
      endIdx: breakEndIdx,
    };
  }

  // Add sessions to days
  (classes || []).forEach((cls) => {
    if (!cls.days || !cls.schools) return;

    const schoolName = cls.schools.short_name || cls.schools.name;
    const color = programColor(cls.program);

    // Check which days this class runs on
    const classDays = cls.days.split(",").map((d) => d.trim().toLowerCase());

    for (let i = 0; i < 7; i++) {
      const day = days[i];
      if (day.isBreak) continue;

      // Check if program off day
      const offPrograms = programOffMap.get(day.date);
      if (offPrograms && offPrograms.has(cls.program)) continue;

      const dayIdx = new Date(day.date + "T12:00:00").getDay();
      const dayName = weekdayNames[dayIdx].toLowerCase();

      if (!classDays.includes(dayName)) continue;

      // Check if class is active on this date
      if (cls.start_date > day.date) continue;
      if (cls.end_date && cls.end_date < day.date) continue;

      // Get time for this day (may be per-day)
      let time = cls.time;
      if (cls.day_times) {
        const dayKey = dayName.charAt(0).toUpperCase() + dayName.slice(1);
        time = cls.day_times[dayKey]?.time || cls.time;
      }

      // Check for absences
      const key = `${cls.id}|${day.date}`;
      const absences = absenceMap.get(key) || [];
      const hasUncoveredAbsence = absences.some((a) => a.absent_profile_id && !a.sub_profile_id);

      day.sessions.push({
        classId: cls.id,
        time,
        schoolName,
        program: cls.program,
        color,
        hasUncoveredAbsence,
      });
    }
  });

  // Sort sessions by time within each day
  days.forEach((day) => {
    day.sessions.sort((a, b) => a.time.localeCompare(b.time));
  });

  return { days, breakLabel };
}

/**
 * Get earliest upcoming class start date (within 30 days)
 */
export async function getNextClassStartDate() {
  const supabase = await createClient();
  const today = getTodayLA();
  const thirtyDaysOut = formatDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));

  const { data: classes } = await supabase
    .from("classes")
    .select("start_date")
    .gt("start_date", today)
    .lte("start_date", thirtyDaysOut)
    .order("start_date", { ascending: true })
    .limit(1);

  if (classes && classes.length > 0) {
    const startDate = new Date(classes[0].start_date + "T12:00:00");
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${months[startDate.getMonth()]} ${startDate.getDate()}`;
  }
  return null;
}

/**
 * Get uncovered absences in next 7 days
 */
export async function getUncoveredAbsences() {
  const supabase = await createClient();
  const today = getTodayLA();
  const sevenDaysOut = formatDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));

  const { data: absences } = await supabase
    .from("session_changes")
    .select(`
      id, class_id, session_date, slot_type,
      classes:class_id (
        time,
        schools:school_id (name, short_name)
      )
    `)
    .gte("session_date", today)
    .lte("session_date", sevenDaysOut)
    .not("absent_profile_id", "is", null)
    .is("sub_profile_id", null);

  // Group by date
  const byDate = new Map();
  (absences || []).forEach((a) => {
    if (!byDate.has(a.session_date)) byDate.set(a.session_date, []);
    byDate.get(a.session_date).push(a);
  });

  const results = [];
  const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  byDate.forEach((items, date) => {
    const d = new Date(date + "T12:00:00");
    const weekday = weekdayNames[d.getDay()];
    const dateLabel = `${weekday}, ${months[d.getMonth()]} ${d.getDate()}`;
    const first = items[0];
    const schoolName = first.classes?.schools?.short_name || first.classes?.schools?.name || "School";
    const time = first.classes?.time || "";

    results.push({
      date,
      dateLabel,
      schoolName,
      time,
      count: items.length,
    });
  });

  results.sort((a, b) => a.date.localeCompare(b.date));
  return results;
}

/**
 * Get open incident reports
 */
export async function getOpenIncidents() {
  const supabase = await createClient();

  const { data: incidents } = await supabase
    .from("incident_reports")
    .select(`
      id, occurred_at,
      schools:school_id (name, short_name)
    `)
    .eq("status", "open")
    .order("occurred_at", { ascending: false });

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  return (incidents || []).map((inc) => {
    const d = new Date(inc.occurred_at);
    return {
      id: inc.id,
      schoolName: inc.schools?.short_name || inc.schools?.name || "Unknown",
      dateLabel: `${months[d.getMonth()]} ${d.getDate()}`,
    };
  });
}

/**
 * Get instructors on upcoming classes with no pay rate
 */
export async function getInstructorsNeedingPayRate() {
  const supabase = await createClient();
  const adminClient = createAdminClient();
  const today = getTodayLA();

  // Get upcoming class assignments
  const { data: assignments } = await supabase
    .from("class_assignments")
    .select(`
      profile_id,
      classes:class_id (
        id, program, start_date,
        schools:school_id (id)
      ),
      profiles:profile_id (id, full_name)
    `)
    .in("slot_type", INSTRUCTOR_SLOTS);

  // Filter to upcoming classes
  const upcomingAssignments = (assignments || []).filter((a) => {
    return a.classes && a.classes.start_date >= today;
  });

  if (upcomingAssignments.length === 0) return { count: 0, names: [] };

  // Get rate info
  const profileIds = [...new Set(upcomingAssignments.map((a) => a.profile_id))];
  const { data: rates } = await adminClient
    .from("instructor_program_rates")
    .select("profile_id, program, rate")
    .in("profile_id", profileIds);

  const rateMap = new Map();
  (rates || []).forEach((r) => {
    const key = `${r.profile_id}|${r.program}`;
    rateMap.set(key, r.rate);
  });

  // Find instructors missing rates for their assigned programs
  const missingRates = new Set();
  const missingNames = [];

  upcomingAssignments.forEach((a) => {
    const key = `${a.profile_id}|${a.classes.program}`;
    if (!rateMap.has(key)) {
      if (!missingRates.has(a.profile_id)) {
        missingRates.add(a.profile_id);
        const firstName = a.profiles?.full_name?.split(" ")[0] || "Unknown";
        missingNames.push(firstName);
      }
    }
  });

  return {
    count: missingRates.size,
    names: missingNames.slice(0, 3),
  };
}

/**
 * Get instructors who haven't signed in after being invited
 */
export async function getInstructorsNotSignedIn() {
  const adminClient = createAdminClient();
  const today = getTodayLA();

  // Get pending invites for instructors on upcoming classes
  const { data: invites } = await adminClient
    .from("invite_codes")
    .select(`
      id, sent_at, profile_id,
      profiles:profile_id (
        id, full_name, status,
        class_assignments (
          classes:class_id (start_date)
        )
      )
    `)
    .is("used_at", null)
    .is("canceled_at", null)
    .not("sent_at", "is", null);

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const results = [];

  (invites || []).forEach((inv) => {
    if (!inv.profiles) return;
    if (inv.profiles.status !== "invited") return;

    // Check if on upcoming classes
    const hasUpcoming = inv.profiles.class_assignments?.some(
      (a) => a.classes?.start_date >= today
    );
    if (!hasUpcoming) return;

    const sentDate = new Date(inv.sent_at);
    const sentLabel = `${months[sentDate.getMonth()]} ${sentDate.getDate()}`;

    results.push({
      profileId: inv.profile_id,
      name: inv.profiles.full_name,
      firstName: inv.profiles.full_name.split(" ")[0],
      sentLabel,
      sentAt: inv.sent_at,
    });
  });

  // Sort by sent date, oldest first
  results.sort((a, b) => a.sentAt.localeCompare(b.sentAt));
  return results.slice(0, 3);
}

/**
 * Get classes needing instructors
 */
export async function getClassesNeedingInstructors() {
  const supabase = await createClient();
  const today = getTodayLA();

  const { data: classes } = await supabase
    .from("classes")
    .select(`
      id, days, time, start_date, program,
      schools:school_id (name, short_name),
      class_assignments (slot_type, profile_id)
    `)
    .gte("start_date", today)
    .or("end_date.is.null,end_date.gte." + today);

  const results = [];

  (classes || []).forEach((cls) => {
    const instructors = (cls.class_assignments || []).filter((a) =>
      INSTRUCTOR_SLOTS.includes(a.slot_type)
    );
    if (instructors.length > 0) return;

    results.push({
      classId: cls.id,
      schoolName: cls.schools?.short_name || cls.schools?.name || "School",
      days: cls.days,
    });
  });

  return results;
}

/**
 * Get unsent schedule drafts
 */
export async function getUnsentDrafts() {
  const supabase = await createClient();
  const today = getTodayLA();

  const { data: drafts } = await supabase
    .from("assignment_drafts")
    .select(`
      id, class_id,
      classes:class_id (start_date)
    `);

  const total = drafts?.length || 0;
  const touchesUpcoming = (drafts || []).some(
    (d) => d.classes?.start_date >= today
  );

  return { count: total, touchesUpcoming };
}

/**
 * Get new applications
 */
export async function getNewApplications() {
  const supabase = await createClient();

  const { data: apps } = await supabase
    .from("instructor_applications")
    .select("id, programs")
    .eq("status", "new")
    .is("opened_at", null);

  if (!apps || apps.length === 0) return { count: 0, programs: [] };

  const programSet = new Set();
  apps.forEach((app) => {
    if (app.programs) {
      app.programs.forEach((p) => programSet.add(p));
    }
  });

  const programNames = [...programSet].map((key) => {
    const prog = PROGRAMS.find((p) => p.key === key);
    return prog?.name || key;
  });

  return {
    count: apps.length,
    programs: programNames.slice(0, 2),
  };
}

/**
 * Get unanswered instructor messages
 */
export async function getUnansweredMessages() {
  const supabase = await createClient();

  // Get inbox threads with no admin reply
  const { data: threads } = await supabase
    .from("instructor_shoutouts")
    .select(`
      id,
      profiles:profile_id (full_name)
    `)
    .is("admin_reply", null)
    .eq("status", "pending");

  if (!threads || threads.length === 0) return { count: 0, names: [] };

  const names = threads
    .map((t) => t.profiles?.full_name?.split(" ")[0])
    .filter(Boolean)
    .slice(0, 3);

  return {
    count: threads.length,
    names,
  };
}

/**
 * Get admin list for team to-dos tabs
 */
export async function getAdminList() {
  const adminClient = createAdminClient();

  const { data: admins } = await adminClient
    .from("profiles")
    .select("id, full_name")
    .eq("role", "admin")
    .order("full_name");

  return (admins || []).map((a) => ({
    id: a.id,
    name: a.full_name,
    firstName: a.full_name.split(" ")[0],
  }));
}

/**
 * Get team to-dos
 */
export async function getTeamTodos(_adminId = null) {
  const supabase = await createClient();

  let query = supabase
    .from("admin_todos")
    .select(`
      id, title, priority, due_date, assignee_id, created_by,
      linked_profile_ids, linked_program,
      created_at, completed_at, completed_by,
      assignee:assignee_id (id, full_name),
      creator:created_by (id, full_name),
      completer:completed_by (id, full_name)
    `)
    .is("archived_at", null)
    .order("created_at", { ascending: false });

  const { data: todos, error } = await query;

  if (error) {
    console.error("Error fetching todos:", error);
    return [];
  }

  return todos || [];
}

/**
 * Get linked profile names for to-dos
 */
export async function getLinkedProfileNames(profileIds) {
  if (!profileIds || profileIds.length === 0) return {};

  const adminClient = createAdminClient();
  const { data: profiles } = await adminClient
    .from("profiles")
    .select("id, full_name")
    .in("id", profileIds);

  const map = {};
  (profiles || []).forEach((p) => {
    map[p.id] = p.full_name;
  });
  return map;
}
