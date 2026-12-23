/**
 * Payroll Sessions
 * ================
 * Functions for getting instructor sessions in a pay period.
 * Used by payroll computation to calculate pay from the schedule.
 */

import { createClient } from "@/lib/supabase/server";
import { formatDate, parseDate, getTodayLA } from "./schedule.js";
import { getHolidaysForSchool, getProgramOffDays } from "@/lib/schedule/sessions.js";
import { INSTRUCTOR_SLOTS } from "@/lib/schedule/slots.js";

/**
 * Get all sessions in a period for an instructor.
 * Each session is marked as: taught, subbed, off, holiday, or upcoming.
 *
 * @param {string} profileId - Instructor profile ID
 * @param {Object} period - Period object with startDate and endDate
 * @param {string} today - Today's date (YYYY-MM-DD)
 * @returns {Promise<Array>} Array of session objects
 */
export async function getPeriodSessions(profileId, period, today = null) {
  if (!today) {
    today = getTodayLA();
  }

  const supabase = await createClient();
  const { startDate, endDate } = period;

  // Get instructor's class assignments
  const { data: assignments } = await supabase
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
        end_date,
        target_sessions,
        program,
        schools:school_id (
          id,
          name,
          districts:district_id (id)
        )
      )
    `)
    .eq("profile_id", profileId)
    .in("slot_type", INSTRUCTOR_SLOTS);

  if (!assignments || assignments.length === 0) {
    return [];
  }

  // Get session changes for this instructor in this period
  const { data: sessionChanges } = await supabase
    .from("session_changes")
    .select(`
      id,
      class_id,
      session_date,
      slot_type,
      absent_profile_id,
      sub_profile_id,
      reason,
      absentProfile:absent_profile_id (id, full_name),
      subProfile:sub_profile_id (id, full_name)
    `)
    .gte("session_date", startDate)
    .lte("session_date", endDate)
    .or(`absent_profile_id.eq.${profileId},sub_profile_id.eq.${profileId}`);

  // Build indexes
  const absencesByClassDate = new Map();
  const subSessionsByClassDate = new Map();

  (sessionChanges || []).forEach((sc) => {
    const key = `${sc.class_id}|${sc.session_date}`;
    if (sc.absent_profile_id === profileId) {
      absencesByClassDate.set(key, sc);
    }
    if (sc.sub_profile_id === profileId) {
      subSessionsByClassDate.set(key, sc);
    }
  });

  const sessions = [];
  const classIds = assignments.map((a) => a.class_id);

  // Get co-teachers
  const { data: allAssignments } = await supabase
    .from("class_assignments")
    .select(`
      class_id,
      profile_id,
      profiles:profile_id (id, full_name)
    `)
    .in("class_id", classIds)
    .in("slot_type", INSTRUCTOR_SLOTS);

  const coTeacherMap = {};
  (allAssignments || []).forEach((a) => {
    if (a.profile_id !== profileId && a.profiles) {
      coTeacherMap[a.class_id] = a.profiles;
    }
  });

  // Process each class assignment
  for (const assignment of assignments) {
    const cls = assignment.classes;
    if (!cls || !cls.days || !cls.schools) continue;

    const school = cls.schools;
    const districtId = school.districts?.id;

    // Get holidays and program off days
    const [holidays, programOffDays] = await Promise.all([
      getHolidaysForSchool(districtId, school.id, startDate, endDate),
      getProgramOffDays(cls.program || "wellness", startDate, endDate),
    ]);

    const holidayDates = new Set(holidays.map((h) => h.date));
    const holidayNames = {};
    holidays.forEach((h) => {
      holidayNames[h.date] = h.name;
    });

    const programOffDates = new Set(programOffDays.map((d) => d.date));

    // Generate dates for this class
    const classDates = generateClassDates(cls, startDate, endDate);

    for (const date of classDates) {
      const key = `${cls.id}|${date}`;
      const absence = absencesByClassDate.get(key);

      // Check if holiday or program off day
      if (holidayDates.has(date) || programOffDates.has(date)) {
        const holidayName = holidayNames[date] || programOffDays.find((d) => d.date === date)?.reason || "Day off";
        sessions.push({
          id: `${cls.id}-${date}-holiday`,
          classId: cls.id,
          date,
          type: "holiday",
          schoolName: school.name,
          schoolId: school.id,
          program: cls.program || "wellness",
          time: cls.time,
          holidayName,
          coTeacher: coTeacherMap[cls.id] || null,
        });
        continue;
      }

      // Check if instructor was out
      if (absence) {
        sessions.push({
          id: `${cls.id}-${date}-off`,
          classId: cls.id,
          date,
          type: "off",
          schoolName: school.name,
          schoolId: school.id,
          program: cls.program || "wellness",
          time: cls.time,
          reason: absence.reason || "Day off",
          subName: absence.subProfile?.full_name?.split(" ")[0] || null,
          subId: absence.subProfile?.id || null,
          coTeacher: coTeacherMap[cls.id] || null,
        });
        continue;
      }

      // Normal session - taught or upcoming
      const isUpcoming = date > today;
      sessions.push({
        id: `${cls.id}-${date}`,
        classId: cls.id,
        date,
        type: isUpcoming ? "upcoming" : "taught",
        schoolName: school.name,
        schoolId: school.id,
        program: cls.program || "wellness",
        time: cls.time,
        coTeacher: coTeacherMap[cls.id] || null,
      });
    }
  }

  // Add subbed sessions (where this instructor filled in for someone else)
  for (const [, sc] of subSessionsByClassDate) {
    // Skip if this is one of their own classes
    if (classIds.includes(sc.class_id)) continue;

    // Get class info
    const { data: cls } = await supabase
      .from("classes")
      .select(`
        id,
        time,
        program,
        schools:school_id (id, name)
      `)
      .eq("id", sc.class_id)
      .single();

    if (!cls || !cls.schools) continue;

    const isUpcoming = sc.session_date > today;
    sessions.push({
      id: `${sc.class_id}-${sc.session_date}-sub`,
      classId: sc.class_id,
      date: sc.session_date,
      type: isUpcoming ? "upcoming" : "subbed",
      schoolName: cls.schools.name,
      schoolId: cls.schools.id,
      program: cls.program || "wellness",
      time: cls.time,
      coveredFor: sc.absentProfile?.full_name?.split(" ")[0] || null,
      coveredForId: sc.absentProfile?.id || null,
    });
  }

  // Sort by date, then time
  sessions.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return (a.time || "").localeCompare(b.time || "");
  });

  return sessions;
}

/**
 * Generate all dates a class would meet between startDate and endDate.
 */
function generateClassDates(cls, rangeStart, rangeEnd) {
  const dates = [];
  const days = cls.days || [];
  if (days.length === 0) return dates;

  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const targetDays = days.map((d) => dayMap[d]).filter((d) => d !== undefined);

  const classStart = cls.start_date || rangeStart;
  const classEnd = cls.end_date || rangeEnd;

  const start = parseDate(rangeStart > classStart ? rangeStart : classStart);
  const end = parseDate(rangeEnd < classEnd ? rangeEnd : classEnd);

  const current = new Date(start);
  while (current <= end) {
    if (targetDays.includes(current.getDay())) {
      dates.push(formatDate(current));
    }
    current.setDate(current.getDate() + 1);
  }

  return dates;
}

/**
 * Get paid team events for a payroll period.
 * Returns events where the instructor attended.
 *
 * @param {string} profileId - Instructor profile ID
 * @param {Object} period - Period object with startDate and endDate
 * @returns {Promise<Array>} Array of paid team event objects
 */
export async function getPaidTeamEventsForPeriod(profileId, period) {
  const supabase = await createClient();
  const { startDate, endDate } = period;

  const { data, error } = await supabase
    .from("team_events")
    .select(`
      id,
      type,
      title,
      event_date,
      start_time,
      end_time,
      paid,
      pay_classes,
      status,
      team_event_people!inner (
        profile_id,
        attended,
        marked_at
      )
    `)
    .eq("paid", true)
    .eq("status", "scheduled")
    .eq("team_event_people.profile_id", profileId)
    .eq("team_event_people.attended", true)
    .gte("event_date", startDate)
    .lte("event_date", endDate)
    .order("event_date");

  if (error) {
    console.error("Error fetching paid team events:", error);
    return [];
  }

  return (data || []).map((event) => ({
    id: event.id,
    type: event.type,
    title: event.title,
    eventDate: event.event_date,
    startTime: event.start_time,
    endTime: event.end_time,
    payClasses: parseFloat(event.pay_classes) || 0,
    status: event.status,
  }));
}

/**
 * Get team events with unmarked attendance in a period.
 * Used for payroll approval blocker.
 *
 * @param {Object} period - Period object with startDate and endDate
 * @param {string} today - Today's date (YYYY-MM-DD)
 * @returns {Promise<Array>} Array of events that need attendance marking
 */
export async function getEventsWithUnmarkedAttendance(period, today) {
  const supabase = await createClient();
  const { startDate, endDate } = period;

  const { data, error } = await supabase
    .from("team_events")
    .select(`
      id,
      type,
      title,
      event_date,
      team_event_people (
        profile_id,
        attended
      )
    `)
    .eq("paid", true)
    .eq("status", "scheduled")
    .gte("event_date", startDate)
    .lte("event_date", endDate)
    .lt("event_date", today);

  if (error) {
    console.error("Error checking unmarked attendance:", error);
    return [];
  }

  // Filter to events where at least one person has attended = null
  return (data || []).filter((event) =>
    event.team_event_people.some((p) => p.attended === null)
  );
}
