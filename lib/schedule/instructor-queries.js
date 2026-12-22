import { createClient } from "@/lib/supabase/server";
import { getSessionsForClass, getClassProgress, getNextDayOff, getHolidaysForSchool, getProgramOffDays } from "./sessions.js";
import { formatDateDisplay } from "./occurrences.js";
import { getClassTimes, classTimesVary, formatClassTimes, getWeekdayAbbrev, getSessionHours, parseTimeToMinutes } from "./class-times.js";
import { INSTRUCTOR_SLOTS } from "./slots.js";
import { getClassEndDate, hasClassEnded } from "./class-dates.js";
import { getShortName } from "./effective-assignments.js";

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
 * Get Monday of the week containing a date
 */
function getMondayOfWeek(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.getFullYear(), d.getMonth(), diff);
}

/**
 * Get Friday of the week containing a date
 */
function getFridayOfWeek(dateStr) {
  const monday = getMondayOfWeek(dateStr);
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);
  return friday;
}

/**
 * Check if a date falls within the current week (Mon-Sun)
 */
function isThisWeek(dateStr, today) {
  const monday = getMondayOfWeek(today);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const d = new Date(dateStr + "T00:00:00");
  return d >= monday && d <= sunday;
}

/**
 * Format a date range like "Dec 21 to 23" or "Dec 21 to Jan 5"
 */
function formatDateRangeShort(startStr, endStr) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const start = new Date(startStr + "T00:00:00");
  const end = new Date(endStr + "T00:00:00");
  if (start.getMonth() === end.getMonth()) {
    return `${months[start.getMonth()]} ${start.getDate()} to ${end.getDate()}`;
  }
  return `${months[start.getMonth()]} ${start.getDate()} to ${months[end.getMonth()]} ${end.getDate()}`;
}

/**
 * Get a formatted start date like "Jan 11"
 */
function formatStartDate(dateStr) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const d = new Date(dateStr + "T00:00:00");
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

/**
 * Generate a consistent color for a school based on its ID.
 */
function getSchoolColor(schoolId) {
  const palette = [
    "#3E8FA0", // teal
    "#6FCB55", // green
    "#9B59B6", // purple
    "#F2A65E", // orange
    "#E74C3C", // red
    "#3498DB", // blue
    "#1ABC9C", // turquoise
    "#E91E63", // pink
  ];

  let hash = 0;
  for (let i = 0; i < schoolId.length; i++) {
    hash += schoolId.charCodeAt(i);
  }

  return palette[hash % palette.length];
}

/**
 * Get all sessions for an instructor within a date range.
 * This is the single source of truth for instructor sessions used by:
 * - Dashboard (Next class, This week, My classes)
 * - Class details sheet (team per day, Coming up)
 * - Calendar feed
 * - Admin Schedule tab
 *
 * Key features:
 * - Respects per-weekday assignments (class_assignments.weekday)
 * - Deduplicates by (class, date) when instructor has multiple assignment rows
 * - Returns per-day times from getClassTimes (respects day_times)
 * - Excludes sessions where instructor is absent
 * - Includes sessions where instructor is covering for someone
 * - Never includes drafts (drafts are in assignment_drafts, not class_assignments)
 *
 * @param {string} profileId - The instructor's profile ID
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<Array>} Array of session objects
 */
export async function getInstructorSessions(profileId, startDate, endDate) {
  const supabase = await createClient();

  // Get all class assignments for this instructor INCLUDING weekday
  const { data: assignments, error: assignmentsError } = await supabase
    .from("class_assignments")
    .select(`
      id,
      class_id,
      slot_type,
      weekday,
      classes:class_id (
        id,
        days,
        time,
        end_time,
        day_times,
        hours_per_day,
        is_review_day,
        start_date,
        end_date,
        target_sessions,
        program,
        schools:school_id (
          id,
          name,
          address,
          instructions,
          office_contact,
          office_phone,
          districts:district_id (
            id,
            name,
            color
          )
        )
      )
    `)
    .eq("profile_id", profileId)
    .in("slot_type", INSTRUCTOR_SLOTS);

  if (assignmentsError) {
    console.error("Error fetching instructor assignments:", assignmentsError);
    return [];
  }

  if (!assignments || assignments.length === 0) {
    return [];
  }

  // Get unique class IDs
  const classIds = [...new Set(assignments.map((a) => a.class_id))];

  // Fetch ALL assignments for these classes (to get co-instructors per weekday)
  const { data: allAssignments } = await supabase
    .from("class_assignments")
    .select(`
      class_id,
      slot_type,
      weekday,
      profile_id,
      profiles:profile_id (
        id,
        full_name,
        phone,
        avatar_url
      )
    `)
    .in("class_id", classIds)
    .in("slot_type", INSTRUCTOR_SLOTS);

  // Build a map of class_id -> { weekday -> instructors[] }
  // weekday null -> "ALL" means all days
  const teamMap = new Map();
  (allAssignments || []).forEach((a) => {
    if (!a.profiles) return;
    const classId = a.class_id;
    if (!teamMap.has(classId)) {
      teamMap.set(classId, new Map());
    }
    const classTeam = teamMap.get(classId);
    const weekday = a.weekday || "ALL";
    if (!classTeam.has(weekday)) {
      classTeam.set(weekday, []);
    }
    // Avoid duplicates
    const dayTeam = classTeam.get(weekday);
    if (!dayTeam.some((t) => t.id === a.profiles.id)) {
      dayTeam.push({
        id: a.profiles.id,
        name: a.profiles.full_name,
        phone: a.profiles.phone || null,
        avatarUrl: a.profiles.avatar_url || null,
        slot: a.slot_type,
        weekday: a.weekday,
      });
    }
  });

  // Helper to get co-instructors for a class on a specific date (excluding current user)
  function getCoInstructorsForDate(classId, dateStr) {
    const weekday = getWeekdayAbbrev(dateStr);
    const classTeam = teamMap.get(classId);
    if (!classTeam) return [];

    const result = [];
    const seen = new Set();

    // Day-specific assignments take priority
    const dayTeam = classTeam.get(weekday) || [];
    const allDaysTeam = classTeam.get("ALL") || [];

    // Add day-specific instructors
    for (const t of dayTeam) {
      if (t.id !== profileId && !seen.has(t.id)) {
        seen.add(t.id);
        result.push(t);
      }
    }
    // Add all-days instructors (if not overridden)
    for (const t of allDaysTeam) {
      if (t.id !== profileId && !seen.has(t.id)) {
        seen.add(t.id);
        result.push(t);
      }
    }

    return result;
  }

  // Fetch session changes within the date range for this instructor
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
      absentProfile:absent_profile_id (id, full_name, phone, avatar_url),
      subProfile:sub_profile_id (id, full_name, phone, avatar_url)
    `)
    .gte("session_date", startDate)
    .lte("session_date", endDate)
    .or(`absent_profile_id.eq.${profileId},sub_profile_id.eq.${profileId}`);

  // Index absences and sub sessions
  const absencesByClassDate = new Map();
  const subSessions = [];

  (sessionChanges || []).forEach((sc) => {
    const key = `${sc.class_id}|${sc.session_date}`;
    if (sc.absent_profile_id === profileId) {
      // This instructor is absent for this session
      if (!absencesByClassDate.has(key)) {
        absencesByClassDate.set(key, []);
      }
      absencesByClassDate.get(key).push(sc);
    }
    if (sc.sub_profile_id === profileId) {
      // This instructor is subbing
      subSessions.push(sc);
    }
  });

  // Fetch class info for sub sessions (classes they don't regularly teach)
  const subClassIds = [...new Set(subSessions.map((sc) => sc.class_id).filter((id) => !classIds.includes(id)))];
  const subClassesMap = {};

  if (subClassIds.length > 0) {
    const { data: subClasses } = await supabase
      .from("classes")
      .select(`
        id,
        days,
        time,
        end_time,
        day_times,
        hours_per_day,
        program,
        start_date,
        end_date,
        is_review_day,
        schools:school_id (
          id,
          name,
          address,
          instructions,
          office_contact,
          office_phone,
          districts:district_id (
            id,
            name,
            color
          )
        )
      `)
      .in("id", subClassIds);

    (subClasses || []).forEach((cls) => {
      subClassesMap[cls.id] = cls;
    });
  }

  // Helper to check if instructor teaches on a specific weekday
  function instructorTeachesOnDay(assignment, weekday) {
    if (!assignment.weekday) return true; // NULL weekday = all days
    return assignment.weekday === weekday;
  }

  // Generate sessions for each class - dedupe by (class, date)
  const sessionMap = new Map(); // key: classId|date -> session

  for (const assignment of assignments) {
    const cls = assignment.classes;
    if (!cls || !cls.days || !cls.schools) continue;

    const school = cls.schools;
    const district = school.districts;

    // Get sessions using the proper calendar logic
    const result = await getSessionsForClass(
      {
        startDate: cls.start_date,
        days: cls.days,
        targetSessions: cls.target_sessions,
        program: cls.program || "wellness",
        districtId: district?.id,
        schoolId: school.id,
      },
      startDate,
      endDate
    );

    // Convert occurrences to session objects
    for (const occurrence of result.occurrences) {
      const sessionWeekday = getWeekdayAbbrev(occurrence.date);

      // Skip if instructor doesn't teach on this weekday
      if (!instructorTeachesOnDay(assignment, sessionWeekday)) {
        continue;
      }

      // Skip if instructor is absent for this session
      const absenceKey = `${cls.id}|${occurrence.date}`;
      if (absencesByClassDate.has(absenceKey)) {
        continue;
      }

      // Dedupe: only add if not already present
      const dedupeKey = `${cls.id}|${occurrence.date}`;
      if (sessionMap.has(dedupeKey)) {
        continue;
      }

      // Get the correct times for this specific date
      const { start: sessionStart, end: sessionEnd } = getClassTimes(cls, occurrence.date);
      const sessionHours = getSessionHours(cls, occurrence.date);

      sessionMap.set(dedupeKey, {
        id: `${cls.id}-${occurrence.date}`,
        classId: cls.id,
        date: occurrence.date,
        weekday: sessionWeekday,
        dayName: occurrence.weekday, // Keep for backward compatibility
        time: sessionStart || cls.time, // Keep for backward compatibility
        startTime: sessionStart || cls.time,
        endTime: sessionEnd || cls.end_time,
        lengthHours: sessionHours,
        isReviewDay: cls.is_review_day,
        program: cls.program || "wellness",
        school: {
          id: school.id,
          name: school.name,
          address: school.address,
          instructions: school.instructions || null,
          officeContact: school.office_contact || null,
          officePhone: school.office_phone || null,
          color: getSchoolColor(school.id),
        },
        district: district
          ? {
              id: district.id,
              name: district.name,
              color: district.color,
            }
          : null,
        coInstructors: getCoInstructorsForDate(cls.id, occurrence.date),
        isCovering: false,
        coveringFor: null,
        timesVary: classTimesVary(cls),
        classData: {
          days: cls.days,
          time: cls.time,
          endTime: cls.end_time,
          dayTimes: cls.day_times,
          hoursPerDay: cls.hours_per_day,
          startDate: cls.start_date,
          endDate: cls.end_date,
          targetSessions: cls.target_sessions,
        },
      });
    }
  }

  // Add sub sessions (where this instructor is filling in)
  for (const sc of subSessions) {
    // Try to find class in regular assignments first, then sub classes
    let cls = assignments.find((a) => a.class_id === sc.class_id)?.classes;
    if (!cls) {
      cls = subClassesMap[sc.class_id];
    }
    if (!cls || !cls.schools) continue;

    const school = cls.schools;
    const district = school.districts;
    const sessionWeekday = getWeekdayAbbrev(sc.session_date);

    // Get the correct times for this specific date
    const { start: sessionStart, end: sessionEnd } = getClassTimes(cls, sc.session_date);
    const sessionHours = getSessionHours(cls, sc.session_date);

    // For sub sessions, use a different deduplication key to allow both regular and sub
    const dedupeKey = `${sc.class_id}|${sc.session_date}|sub`;
    if (sessionMap.has(dedupeKey)) {
      continue;
    }

    sessionMap.set(dedupeKey, {
      id: `${sc.class_id}-${sc.session_date}-sub`,
      classId: sc.class_id,
      date: sc.session_date,
      weekday: sessionWeekday,
      dayName: sessionWeekday,
      time: sessionStart || cls.time,
      startTime: sessionStart || cls.time,
      endTime: sessionEnd || cls.end_time,
      lengthHours: sessionHours,
      isReviewDay: cls.is_review_day,
      program: cls.program || "wellness",
      school: {
        id: school.id,
        name: school.name,
        address: school.address,
        instructions: school.instructions || null,
        officeContact: school.office_contact || null,
        officePhone: school.office_phone || null,
        color: getSchoolColor(school.id),
      },
      district: district
        ? {
            id: district.id,
            name: district.name,
            color: district.color,
          }
        : null,
      coInstructors: getCoInstructorsForDate(sc.class_id, sc.session_date),
      isCovering: true,
      coveringFor: sc.absentProfile
        ? {
            id: sc.absentProfile.id,
            name: sc.absentProfile.full_name,
            phone: sc.absentProfile.phone,
            avatarUrl: sc.absentProfile.avatar_url,
          }
        : null,
      timesVary: classTimesVary(cls),
      classData: {
        days: cls.days,
        time: cls.time,
        endTime: cls.end_time,
        dayTimes: cls.day_times,
        hoursPerDay: cls.hours_per_day,
        startDate: cls.start_date,
        endDate: cls.end_date,
        targetSessions: cls.target_sessions,
      },
    });
  }

  // Convert map to array and sort by date, then time
  const sessions = Array.from(sessionMap.values());
  sessions.sort((a, b) => {
    if (a.date !== b.date) {
      return a.date.localeCompare(b.date);
    }
    return (a.startTime || a.time || "").localeCompare(b.startTime || b.time || "");
  });

  return sessions;
}

/**
 * Get holidays within a date range.
 *
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<Array>} Array of holiday objects
 */
export async function getHolidaysInRange(startDate, endDate) {
  const supabase = await createClient();

  const { data: holidays, error } = await supabase
    .from("holidays")
    .select("id, date, name, district_id, school_id, time_period")
    .gte("date", startDate)
    .lte("date", endDate)
    .order("date");

  if (error) {
    console.error("Error fetching holidays:", error);
    return [];
  }

  return holidays || [];
}

/**
 * Get the next upcoming session for an instructor.
 *
 * @param {string} profileId - The instructor's profile ID
 * @returns {Promise<Object|null>} Next session or null if none scheduled
 */
export async function getNextSession(profileId) {
  const today = formatDate(new Date());

  // Look ahead 90 days for the next session
  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + 90);
  const endDate = formatDate(futureDate);

  const sessions = await getInstructorSessions(profileId, today, endDate);

  if (sessions.length === 0) {
    return null;
  }

  // Find the first session from today onwards
  const now = new Date();
  const todayStr = formatDate(now);

  for (const session of sessions) {
    if (session.date >= todayStr) {
      // Calculate days until session
      const sessionDate = new Date(session.date + "T00:00:00");
      const diffTime = sessionDate.getTime() - now.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      return {
        ...session,
        daysUntil: diffDays,
      };
    }
  }

  return null;
}

/**
 * Get all classes an instructor is assigned to with full details.
 * Used for the "My Classes" roster on the schedule page.
 *
 * @param {string} profileId - The instructor's profile ID
 * @returns {Promise<Array>} Array of class objects with school, schedule, and duration info
 */
export async function getInstructorClasses(profileId) {
  const supabase = await createClient();

  // Get all class assignments for this instructor
  const { data: assignments, error } = await supabase
    .from("class_assignments")
    .select(`
      id,
      class_id,
      slot_type,
      weekday,
      classes:class_id (
        id,
        days,
        time,
        end_time,
        day_times,
        start_date,
        target_sessions,
        program,
        schools:school_id (
          id,
          name,
          address,
          instructions,
          office_contact,
          office_phone,
          districts:district_id (
            id,
            name
          )
        )
      )
    `)
    .eq("profile_id", profileId)
    .in("slot_type", INSTRUCTOR_SLOTS);

  if (error) {
    console.error("Error fetching instructor classes:", error);
    return [];
  }

  if (!assignments || assignments.length === 0) {
    return [];
  }

  // Get co-teachers with phone and avatar
  const classIds = assignments.map((a) => a.class_id);
  const { data: allAssignments } = await supabase
    .from("class_assignments")
    .select(`
      class_id,
      profile_id,
      profiles:profile_id (
        id,
        full_name,
        phone,
        avatar_url
      )
    `)
    .in("class_id", classIds)
    .in("slot_type", INSTRUCTOR_SLOTS);

  const coInstructorsMap = {};
  (allAssignments || []).forEach((a) => {
    if (a.profile_id !== profileId && a.profiles) {
      if (!coInstructorsMap[a.class_id]) {
        coInstructorsMap[a.class_id] = [];
      }
      // Avoid duplicates (same instructor could be assigned to multiple days)
      if (!coInstructorsMap[a.class_id].some((c) => c.id === a.profiles.id)) {
        coInstructorsMap[a.class_id].push({
          id: a.profiles.id,
          name: a.profiles.full_name,
          phone: a.profiles.phone || null,
          avatarUrl: a.profiles.avatar_url || null,
        });
      }
    }
  });

  const today = formatDate(new Date());
  const classes = [];

  for (const assignment of assignments) {
    const cls = assignment.classes;
    if (!cls || !cls.schools) continue;

    const school = cls.schools;
    const district = school.districts;

    const classData = {
      startDate: cls.start_date,
      days: cls.days || [],
      time: cls.time,
      dayTimes: cls.day_times,
      targetSessions: cls.target_sessions,
      program: cls.program || "wellness",
      districtId: district?.id,
      schoolId: school.id,
    };

    // Get progress (sessions done / total)
    const progress = await getClassProgress(classData);

    // Get next day off
    const nextDayOff = await getNextDayOff(classData, today);

    // Get assigned weekday (if per-day assignment)
    const assignedWeekday = assignment.weekday || null;

    // Build days display based on what this instructor is assigned to
    let assignedDays = cls.days || [];
    if (assignedWeekday) {
      // Only assigned to specific weekday
      assignedDays = [assignedWeekday];
    }

    // Check if times vary by day (only relevant if assigned to multiple days)
    const timesVary = assignedDays.length > 1 && classTimesVary(cls);

    // Build time display for the assigned days only
    let timeDisplay;
    if (assignedWeekday) {
      // Single day - show that day's time with range
      const dayData = cls.day_times?.[assignedWeekday] || {};
      const startTime = dayData.time || cls.time;
      const endTime = dayData.end_time || cls.end_time;
      timeDisplay = endTime ? `${startTime}-${endTime}` : startTime;
    } else if (timesVary) {
      timeDisplay = formatClassTimes(cls);
    } else {
      timeDisplay = cls.end_time ? `${cls.time}-${cls.end_time}` : cls.time;
    }

    // Build upcoming dates with per-day times (filter to assigned days)
    const upcoming = buildUpcomingDates(
      progress.allOccurrences || [],
      progress.skipped || [],
      cls.target_sessions,
      cls,
      today,
      assignedWeekday  // Pass the assigned weekday to filter
    );

    // Format days display
    const daysDisplay = assignedDays.join(" & ") || "";

    // Build duration text
    let durationText = "Ongoing";
    if (cls.start_date && progress.endDate) {
      durationText = `${formatDateDisplay(cls.start_date)} – ${formatDateDisplay(progress.endDate)}`;
    } else if (cls.start_date) {
      durationText = `Started ${formatDateDisplay(cls.start_date)} · ongoing`;
    }

    classes.push({
      id: cls.id,
      program: cls.program || "wellness",
      school: {
        id: school.id,
        name: school.name,
        address: school.address,
        instructions: school.instructions || null,
        officeContact: school.office_contact || null,
        officePhone: school.office_phone || null,
        color: getSchoolColor(school.id),
      },
      district: district ? { id: district.id, name: district.name } : null,
      days: assignedDays,  // Only the days this instructor is assigned to
      daysDisplay,
      time: cls.time,
      dayTimes: cls.day_times,
      timeDisplay,
      timesVary,
      assignedWeekday,  // Track the specific weekday if applicable
      startDate: cls.start_date,
      endDate: progress.endDate,
      durationText,
      targetSessions: cls.target_sessions,
      sessionsDone: progress.sessionsDone,
      totalSessions: progress.totalSessions,
      coInstructors: coInstructorsMap[cls.id] || [],
      nextDayOff,
      upcoming,
    });
  }

  // Filter out ended classes (using the computed end date)
  const activeClasses = classes.filter((cls) => {
    // If no target sessions (ongoing), always show
    if (!cls.totalSessions || cls.totalSessions === 0) {
      return true;
    }
    // Check if the class end date is before today
    if (cls.endDate && cls.endDate < today) {
      return false;
    }
    // If sessions remaining, show
    return cls.sessionsDone < cls.totalSessions;
  });

  // Sort by school name, then time
  activeClasses.sort((a, b) => {
    if (a.school.name !== b.school.name) {
      return a.school.name.localeCompare(b.school.name);
    }
    return (a.time || "").localeCompare(b.time || "");
  });

  return activeClasses;
}

/**
 * Build the upcoming dates array for a class.
 * Merges sessions and skipped (off) days, sorted by date.
 *
 * @param {Array} allOccurrences - All session occurrences
 * @param {Array} skipped - Skipped dates (holidays/off days)
 * @param {number|null} targetSessions - Target sessions per weekday, or null for ongoing
 * @param {Object} classRow - Class record with time and day_times
 * @param {string} today - Today's date (YYYY-MM-DD)
 * @param {string|null} assignedWeekday - Only show this weekday if set (e.g., "Tue")
 * @returns {Array} Upcoming dates array
 */
function buildUpcomingDates(allOccurrences, skipped, targetSessions, classRow, today, assignedWeekday = null) {
  // Filter to only future dates, and to assigned weekday if specified
  let futureOccurrences = allOccurrences.filter((o) => o.date >= today);
  let futureSkipped = skipped.filter((s) => s.date >= today);

  // If assigned to specific weekday, filter occurrences to only that day
  if (assignedWeekday) {
    futureOccurrences = futureOccurrences.filter((o) => {
      const weekday = getWeekdayAbbrev(o.date);
      return weekday === assignedWeekday;
    });
    futureSkipped = futureSkipped.filter((s) => {
      const weekday = getWeekdayAbbrev(s.date);
      return weekday === assignedWeekday;
    });
  }

  // For ongoing classes, limit to next 8 weeks
  let maxDate = null;
  if (!targetSessions) {
    const eightWeeksOut = new Date();
    eightWeeksOut.setDate(eightWeeksOut.getDate() + 56);
    maxDate = formatDate(eightWeeksOut);
  }

  // Build combined array
  const items = [];
  // Count sessions done (past sessions, filtered to assigned weekday if applicable)
  let pastOccurrences = allOccurrences.filter((o) => o.date < today);
  if (assignedWeekday) {
    pastOccurrences = pastOccurrences.filter((o) => getWeekdayAbbrev(o.date) === assignedWeekday);
  }
  let sessionNumber = pastOccurrences.length;

  for (const occ of futureOccurrences) {
    if (maxDate && occ.date > maxDate) break;
    sessionNumber++;

    // Get the correct time for this specific date
    const { start: sessionTime } = getClassTimes(classRow, occ.date);

    items.push({
      date: occ.date,
      type: "session",
      sessionNumber,
      reason: null,
      time: sessionTime || classRow.time,
    });
  }

  for (const skip of futureSkipped) {
    if (maxDate && skip.date > maxDate) continue;
    items.push({
      date: skip.date,
      type: "off",
      sessionNumber: null,
      reason: skip.reason,
      time: null,
    });
  }

  // Sort by date
  items.sort((a, b) => a.date.localeCompare(b.date));

  // Mark first as isNext, last session as isLast
  const lastSessionDate = futureOccurrences.length > 0 ? futureOccurrences[futureOccurrences.length - 1].date : null;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    item.isNext = i === 0 && item.type === "session";
    item.isLast = item.type === "session" && item.date === lastSessionDate && targetSessions;
    item.totalSessions = targetSessions ? allOccurrences.length : null;
  }

  // Handle case where first item is an off day - find first session
  if (items.length > 0 && items[0].type === "off") {
    for (const item of items) {
      if (item.type === "session") {
        item.isNext = true;
        break;
      }
    }
  }

  return items;
}

/**
 * Get detailed sessions for an instructor within a date range.
 * @deprecated Use getInstructorSessions instead - this is now an alias.
 */
export async function getInstructorSessionsDetailed(profileId, startDate, endDate) {
  return getInstructorSessions(profileId, startDate, endDate);
}

/**
 * Get this week's sessions for an instructor.
 * Returns sessions from Monday to Sunday of the current week.
 *
 * @param {string} profileId - The instructor's profile ID
 * @returns {Promise<Object>} { sessions, weekStart, weekEnd, today }
 */
export async function getThisWeekSessions(profileId) {
  const now = new Date();
  const today = formatDate(now);

  // Get Monday of this week
  const dayOfWeek = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
  const weekStart = formatDate(monday);

  // Get Sunday of this week
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const weekEnd = formatDate(sunday);

  const sessions = await getInstructorSessionsDetailed(profileId, weekStart, weekEnd);

  // Mark sessions as done or next
  let foundNext = false;
  for (const session of sessions) {
    session.isDone = session.date < today;
    session.isToday = session.date === today;
    if (!session.isDone && !foundNext) {
      session.isNext = true;
      foundNext = true;
    } else {
      session.isNext = false;
    }
  }

  return {
    sessions,
    weekStart,
    weekEnd,
    today,
  };
}

/**
 * Get the next upcoming session for an instructor using the detailed helper.
 *
 * @param {string} profileId - The instructor's profile ID
 * @returns {Promise<Object|null>} Next session with full details or null
 */
export async function getNextSessionDetailed(profileId) {
  const today = formatDate(new Date());

  // Look ahead 90 days
  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + 90);
  const endDate = formatDate(futureDate);

  const sessions = await getInstructorSessionsDetailed(profileId, today, endDate);

  if (sessions.length === 0) {
    return null;
  }

  // First session is the next one (already sorted by date/time)
  const nextSession = sessions[0];

  // Calculate days until
  const now = new Date();
  const sessionDate = new Date(nextSession.date + "T00:00:00");
  const diffTime = sessionDate.getTime() - now.getTime();
  const daysUntil = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  return {
    ...nextSession,
    daysUntil,
    isToday: nextSession.date === today,
  };
}

/**
 * Get comprehensive schedule data for the admin instructor profile Schedule tab.
 * Returns:
 * - stats: classes/week, hours/week, schools count, term dates (active classes only)
 * - weeklyPattern: what they teach each day of the week (active classes only)
 * - sessions: all sessions for the term with subs/absences/days off (active classes only)
 * - classHistory: ended classes with taught counts
 *
 * @param {string} profileId - The instructor's profile ID
 * @returns {Promise<Object>}
 */
export async function getInstructorScheduleForAdmin(profileId) {
  const supabase = await createClient();
  const today = formatDate(new Date());

  // Get 90 days ahead for term end calculation
  const futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + 90);
  const farEnd = formatDate(futureDate);

  // Get all class assignments for this instructor INCLUDING weekday
  const { data: assignments, error: assignmentsError } = await supabase
    .from("class_assignments")
    .select(`
      id,
      class_id,
      slot_type,
      weekday,
      classes:class_id (
        id,
        days,
        time,
        end_time,
        day_times,
        hours_per_day,
        start_date,
        end_date,
        target_sessions,
        program,
        schools:school_id (
          id,
          name,
          address,
          districts:district_id (
            id,
            name,
            color
          )
        )
      )
    `)
    .eq("profile_id", profileId)
    .in("slot_type", INSTRUCTOR_SLOTS);

  if (assignmentsError || !assignments || assignments.length === 0) {
    return {
      stats: { classesPerWeek: 0, hoursPerWeek: 0, schoolCount: 0, termStart: null, termEnd: null, termLabel: "current term" },
      weeklyPattern: {},
      schedulePeriods: [],
      periodBreaks: [],
      sessions: [],
      conflicts: [],
      classHistory: null,
    };
  }

  // Get class IDs
  const classIds = [...new Set(assignments.map((a) => a.class_id))];

  // Fetch ALL assignments for these classes (to get co-instructors)
  const { data: allClassAssignments } = await supabase
    .from("class_assignments")
    .select(`
      class_id,
      slot_type,
      weekday,
      profile_id,
      profiles:profile_id (
        id,
        full_name
      )
    `)
    .in("class_id", classIds)
    .in("slot_type", INSTRUCTOR_SLOTS);

  // Build a map of class_id -> { weekday -> co-instructors }
  const coInstructorsMap = new Map();
  (allClassAssignments || []).forEach((a) => {
    if (!a.profiles || a.profile_id === profileId) return;
    const classId = a.class_id;
    if (!coInstructorsMap.has(classId)) {
      coInstructorsMap.set(classId, new Map());
    }
    const classCoInstructors = coInstructorsMap.get(classId);
    const weekday = a.weekday || "ALL";
    if (!classCoInstructors.has(weekday)) {
      classCoInstructors.set(weekday, []);
    }
    const list = classCoInstructors.get(weekday);
    if (!list.some((c) => c.id === a.profiles.id)) {
      list.push({
        id: a.profiles.id,
        name: a.profiles.full_name,
        shortName: getShortName(a.profiles.full_name),
        initial: a.profiles.full_name?.charAt(0) || "?",
      });
    }
  });

  // Helper to get co-instructors for a specific day
  function getCoInstructorsForDay(classId, weekday) {
    const classCoInstructors = coInstructorsMap.get(classId);
    if (!classCoInstructors) return [];
    const dayList = classCoInstructors.get(weekday) || [];
    const allList = classCoInstructors.get("ALL") || [];
    // Merge: specific day + ALL, dedup
    const merged = [...dayList];
    for (const c of allList) {
      if (!merged.some((m) => m.id === c.id)) {
        merged.push(c);
      }
    }
    return merged;
  }

  // Separate active classes (running or upcoming) from ended classes
  // We need holidays/off days to accurately compute end dates
  const activeAssignments = [];
  const endedAssignments = [];

  // Build cache for holidays/offdays per school
  const holidayCache = new Map();
  const offDayCache = new Map();

  for (const assignment of assignments) {
    const cls = assignment.classes;
    if (!cls || !cls.schools) continue;

    const school = cls.schools;
    const district = school.districts;
    const program = cls.program || "wellness";

    // Fetch holidays if not cached
    const schoolKey = `${district?.id || "null"}|${school.id}`;
    if (!holidayCache.has(schoolKey)) {
      const holidays = await getHolidaysForSchool(district?.id, school.id, cls.start_date, farEnd);
      holidayCache.set(schoolKey, holidays);
    }

    // Fetch off days if not cached
    if (!offDayCache.has(program)) {
      const offDays = await getProgramOffDays(program, cls.start_date, farEnd);
      offDayCache.set(program, offDays);
    }

    const holidays = holidayCache.get(schoolKey) || [];
    const offDays = offDayCache.get(program) || [];

    // Check if class has ended
    const ended = hasClassEnded(cls, today, holidays, offDays);

    if (ended) {
      // Compute the actual end date for display
      const endDate = getClassEndDate(cls, holidays, offDays);
      endedAssignments.push({ ...assignment, computedEndDate: endDate, holidays, offDays });
    } else {
      activeAssignments.push({ ...assignment, holidays, offDays });
    }
  }

  // Separate active assignments into "Now" (running this week) and "Upcoming" (starting later)
  // A class is "Now" if: start_date <= today (already started or starting today)
  // A class is "Upcoming" if: start_date > today
  const nowAssignments = [];
  const upcomingAssignments = [];

  for (const a of activeAssignments) {
    const cls = a.classes;
    if (!cls) continue;

    // Compute end date for this class
    const endDate = getClassEndDate(cls, a.holidays, a.offDays);
    const enrichedAssignment = { ...a, computedEndDate: endDate };

    if (cls.start_date <= today) {
      // Class has started - it's "Now"
      nowAssignments.push(enrichedAssignment);
    } else {
      // Class hasn't started yet - it's "Upcoming"
      upcomingAssignments.push(enrichedAssignment);
    }
  }

  // Group upcoming assignments by start date (within 7 days go in same group)
  const upcomingPeriods = [];
  const sortedUpcoming = [...upcomingAssignments].sort((a, b) =>
    a.classes.start_date.localeCompare(b.classes.start_date)
  );

  for (const a of sortedUpcoming) {
    const startDate = a.classes.start_date;
    // Find or create a period for this start date
    let period = upcomingPeriods.find(p => {
      const pStart = new Date(p.startDate + "T00:00:00");
      const aStart = new Date(startDate + "T00:00:00");
      const diff = Math.abs(aStart - pStart) / (1000 * 60 * 60 * 24);
      return diff <= 7;
    });
    if (!period) {
      period = { startDate, assignments: [] };
      upcomingPeriods.push(period);
    }
    period.assignments.push(a);
    // Update period start to earliest
    if (startDate < period.startDate) {
      period.startDate = startDate;
    }
  }

  // Find term date range from ACTIVE classes only (for stats - use longest/main period)
  let termStart = null;
  let termEnd = null;
  let termLabel = "current term";
  let hasRunningClass = nowAssignments.length > 0;

  // Find the "main" period (longest one) for stats
  // If we have running classes, use their date range
  // If only upcoming, use the first upcoming period
  const allActiveAssignments = [...nowAssignments, ...upcomingAssignments];
  for (const a of allActiveAssignments) {
    const cls = a.classes;
    if (!cls) continue;

    if (!termStart || cls.start_date < termStart) termStart = cls.start_date;

    const endDate = a.computedEndDate || getClassEndDate(cls, a.holidays, a.offDays);
    if (endDate && (!termEnd || endDate > termEnd)) termEnd = endDate;
  }

  // If no classes are running but classes are upcoming, label as "next term"
  if (!hasRunningClass && termStart && termStart > today) {
    termLabel = "next term";
  }

  if (!termEnd) termEnd = farEnd;

  // Fetch session changes for all classes (active and ended)
  const allClassIds = [...new Set(assignments.map((a) => a.class_id))];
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
    .in("class_id", allClassIds)
    .or(`absent_profile_id.eq.${profileId},sub_profile_id.eq.${profileId}`);

  // Index changes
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

  // Build schedule periods with separate patterns
  const schedulePeriods = [];
  const allSessions = [];
  const schoolsSet = new Set();
  let totalWeeklyHours = 0;

  // Helper to build a weekly pattern from assignments
  const buildPatternFromAssignments = (periodAssignments) => {
    const pattern = { Mon: [], Tue: [], Wed: [], Thu: [], Fri: [], Sat: [], Sun: [] };
    let hours = 0;
    for (const assignment of periodAssignments) {
      const cls = assignment.classes;
      if (!cls || !cls.schools) continue;
      const school = cls.schools;
      const assignedDays = assignment.weekday ? [assignment.weekday] : (cls.days || []);
      for (const day of assignedDays) {
        const dayData = cls.day_times?.[day] || {};
        const startTime = dayData.time || cls.time;
        const endTime = dayData.end_time || cls.end_time;
        const dayHours = getSessionHours(cls, null);
        hours += dayHours;
        // Check if we already have this class on this day (avoid duplicates from multiple weekday assignments)
        if (!pattern[day].some(c => c.classId === cls.id)) {
          pattern[day].push({
            classId: cls.id,
            program: cls.program || "wellness",
            schoolName: school.name,
            startTime,
            endTime,
            hours: dayHours,
            coInstructors: getCoInstructorsForDay(cls.id, day),
          });
        }
      }
    }
    return { pattern, hours };
  };

  // Helper to get this week's dates (Mon-Fri)
  const getThisWeekDates = () => {
    const monday = getMondayOfWeek(today);
    const dates = {};
    const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri"];
    for (let i = 0; i < 5; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      dates[weekdays[i]] = formatDate(d);
    }
    return dates;
  };
  const thisWeekDates = getThisWeekDates();

  // Build "Now" period if we have running classes
  if (nowAssignments.length > 0) {
    const { pattern: nowPattern, hours: nowHours } = buildPatternFromAssignments(nowAssignments);

    // Find this week's end date (last session of the period within this week)
    let nowEndDate = null;
    let lastSessionDay = null;
    for (const a of nowAssignments) {
      const endDate = a.computedEndDate;
      if (endDate && isThisWeek(endDate, today)) {
        if (!nowEndDate || endDate > nowEndDate) {
          nowEndDate = endDate;
          lastSessionDay = getWeekdayAbbrev(endDate);
        }
      }
    }

    // Calculate period date range (this week)
    const friday = getFridayOfWeek(today);
    const periodEndDate = nowEndDate || formatDate(friday);

    // Find earliest end date among Now classes for "Ends X" tag
    let earliestEndDate = null;
    for (const a of nowAssignments) {
      const endDate = a.computedEndDate;
      if (endDate && (!earliestEndDate || endDate < earliestEndDate)) {
        earliestEndDate = endDate;
      }
    }

    // Create tag: "Ends Wed" if period ends this week
    let nowTag = null;
    let nowTagType = "now";
    if (earliestEndDate && isThisWeek(earliestEndDate, today)) {
      const endDay = getWeekdayAbbrev(earliestEndDate);
      nowTag = `Ends ${endDay}`;
    }

    // Find "Now" period schools for "Also continues" line in upcoming
    const nowSchools = new Set();
    for (const a of nowAssignments) {
      if (a.classes?.schools?.name) nowSchools.add(a.classes.schools.name);
    }

    schedulePeriods.push({
      type: "now",
      title: "Now",
      dateRange: formatDateRangeShort(formatDate(getMondayOfWeek(today)), periodEndDate),
      periodName: null, // Could add "Liberty winter session" if we had season data
      hoursLabel: `${nowHours} hrs this week`,
      tag: nowTag,
      tagType: nowTagType,
      pattern: nowPattern,
      weekDates: thisWeekDates,
      lastSessionDate: nowEndDate,
      lastSessionDay,
      schools: Array.from(nowSchools),
    });

    totalWeeklyHours += nowHours;
  }

  // Build "Upcoming" periods
  for (let i = 0; i < upcomingPeriods.length; i++) {
    const period = upcomingPeriods[i];
    const { pattern: upPattern, hours: upHours } = buildPatternFromAssignments(period.assignments);

    // Find the end date of this period (latest end date among assignments)
    let periodEndDate = null;
    for (const a of period.assignments) {
      const endDate = a.computedEndDate;
      if (endDate && (!periodEndDate || endDate > periodEndDate)) {
        periodEndDate = endDate;
      }
    }

    // Hours label for this period
    const hoursLabel = `${upHours} hrs a week`;

    // Context line: how this period fits with others
    let contextLine = null;
    if (i > 0 || nowAssignments.length > 0) {
      // Check if earlier classes are still running when this starts
      const stillRunning = [];
      for (const p of schedulePeriods) {
        if (p.type === "now" || (p.type === "upcoming" && schedulePeriods.indexOf(p) < schedulePeriods.length)) {
          // Check if any class from earlier period overlaps with this one
          // For now, just check if Now classes continue
          if (p.type === "now" && p.schools) {
            for (const s of p.schools) {
              stillRunning.push(s);
            }
          }
        }
      }
      if (stillRunning.length > 0) {
        contextLine = `Also continues: ${stillRunning.slice(0, 2).join(", ")}${stillRunning.length > 2 ? "..." : ""}`;
      }
    }

    schedulePeriods.push({
      type: "upcoming",
      title: `Starting ${formatStartDate(period.startDate)}`,
      dateRange: periodEndDate ? formatDateRangeShort(period.startDate, periodEndDate) : `${formatStartDate(period.startDate)}`,
      periodName: null, // "Spring term" - would need season data
      hoursLabel,
      tag: "Upcoming",
      tagType: "upcoming",
      pattern: upPattern,
      startDate: period.startDate,
      endDate: periodEndDate,
      contextLine,
      collapsed: i > 0, // Collapse periods after the first upcoming one
      classCount: period.assignments.length,
      schools: [...new Set(period.assignments.map(a => a.classes?.schools?.name).filter(Boolean))],
    });

    if (i === 0 && nowAssignments.length === 0) {
      totalWeeklyHours += upHours;
    }
  }

  // Build legacy weeklyPattern for backward compatibility (combine all active classes)
  const weeklyPattern = { Mon: [], Tue: [], Wed: [], Thu: [], Fri: [], Sat: [], Sun: [] };
  for (const assignment of [...nowAssignments, ...upcomingAssignments]) {
    const cls = assignment.classes;
    if (!cls || !cls.schools) continue;
    const school = cls.schools;
    schoolsSet.add(school.id);
    const assignedDays = assignment.weekday ? [assignment.weekday] : (cls.days || []);
    for (const day of assignedDays) {
      const dayData = cls.day_times?.[day] || {};
      const startTime = dayData.time || cls.time;
      const endTime = dayData.end_time || cls.end_time;
      const hours = getSessionHours(cls, null);
      if (!weeklyPattern[day].some(c => c.classId === cls.id)) {
        weeklyPattern[day].push({
          classId: cls.id,
          program: cls.program || "wellness",
          schoolName: school.name,
          startTime,
          endTime,
          hours,
          coInstructors: getCoInstructorsForDay(cls.id, day),
        });
      }
    }
  }

  // Generate all sessions from all active assignments
  for (const assignment of [...nowAssignments, ...upcomingAssignments]) {
    const cls = assignment.classes;
    if (!cls || !cls.schools) continue;

    const school = cls.schools;
    const assignedDays = assignment.weekday ? [assignment.weekday] : (cls.days || []);

    // Generate all sessions
    const result = await getSessionsForClass(
      {
        startDate: cls.start_date,
        days: cls.days,
        targetSessions: cls.target_sessions,
        program: cls.program || "wellness",
        districtId: school.districts?.id,
        schoolId: school.id,
      },
      today, // Start from today for upcoming
      termEnd
    );

    // Add session occurrences
    for (const occ of result.occurrences) {
      const occWeekday = getWeekdayAbbrev(occ.date);
      if (!assignedDays.includes(occWeekday)) continue;

      const absenceKey = `${cls.id}|${occ.date}`;
      const absence = absencesByClassDate.get(absenceKey);
      const { start: startTime, end: endTime } = getClassTimes(cls, occ.date);
      const hours = getSessionHours(cls, occ.date);

      allSessions.push({
        id: `${cls.id}-${occ.date}`,
        classId: cls.id,
        date: occ.date,
        weekday: occWeekday,
        startTime: startTime || cls.time,
        endTime: endTime || cls.end_time,
        hours,
        program: cls.program || "wellness",
        schoolName: school.name,
        schoolId: school.id,
        coInstructors: getCoInstructorsForDay(cls.id, occWeekday),
        isOut: !!absence,
        outReason: absence?.reason || null,
        subName: absence?.subProfile?.full_name || null,
        isCovering: false,
        coveringFor: null,
        type: "session",
        // Track which period this session belongs to
        periodType: cls.start_date <= today ? "now" : "upcoming",
        periodStartDate: cls.start_date <= today ? null : cls.start_date,
      });
    }

    // Add skipped days (holidays/off days) as "No class" rows
    for (const skip of result.skipped || []) {
      if (skip.date < today) continue; // Only show future off days
      const skipWeekday = getWeekdayAbbrev(skip.date);
      if (!assignedDays.includes(skipWeekday)) continue;

      allSessions.push({
        id: `${cls.id}-${skip.date}-off`,
        classId: cls.id,
        date: skip.date,
        weekday: skipWeekday,
        startTime: null,
        endTime: null,
        hours: 0,
        program: cls.program || "wellness",
        schoolName: school.name,
        schoolId: school.id,
        coInstructors: [],
        isOut: false,
        outReason: null,
        subName: null,
        isCovering: false,
        coveringFor: null,
        type: "off",
        offReason: skip.reason,
      });
    }
  }

  // Add covering sessions (where this instructor subs for someone else)
  for (const [_key, sc] of subSessionsByClassDate) {
    // Skip past covering sessions
    if (sc.session_date < today) continue;

    // Skip if already in allSessions (they also teach this class)
    if (allSessions.some((s) => s.classId === sc.class_id && s.date === sc.session_date && s.type === "session")) {
      continue;
    }

    // Need to fetch class info for this sub session
    const { data: subCls } = await supabase
      .from("classes")
      .select(`
        id,
        days,
        time,
        end_time,
        day_times,
        hours_per_day,
        program,
        schools:school_id (id, name)
      `)
      .eq("id", sc.class_id)
      .single();

    if (subCls && subCls.schools) {
      const { start: startTime, end: endTime } = getClassTimes(subCls, sc.session_date);
      const hours = getSessionHours(subCls, sc.session_date);

      allSessions.push({
        id: `${sc.class_id}-${sc.session_date}-covering`,
        classId: sc.class_id,
        date: sc.session_date,
        weekday: getWeekdayAbbrev(sc.session_date),
        startTime: startTime || subCls.time,
        endTime: endTime || subCls.end_time,
        hours,
        program: subCls.program || "wellness",
        schoolName: subCls.schools.name,
        schoolId: subCls.schools.id,
        coInstructors: [],
        isOut: false,
        outReason: null,
        subName: null,
        isCovering: true,
        coveringFor: sc.absentProfile?.full_name || null,
        type: "session",
      });
    }
  }

  // Sort sessions by date then time
  allSessions.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return (a.startTime || "").localeCompare(b.startTime || "");
  });

  // Dedupe sessions by classId + date (keep only first occurrence)
  const seen = new Set();
  const dedupedSessions = [];
  for (const s of allSessions) {
    const key = `${s.classId}|${s.date}`;
    if (!seen.has(key)) {
      seen.add(key);
      dedupedSessions.push(s);
    }
  }

  // Check for conflicts (overlapping sessions on same date)
  const conflicts = [];
  const sessionsByDate = new Map();
  for (const s of dedupedSessions) {
    if (s.type !== "session" || s.isOut) continue;
    if (!sessionsByDate.has(s.date)) {
      sessionsByDate.set(s.date, []);
    }
    sessionsByDate.get(s.date).push(s);
  }

  for (const [date, dateSessions] of sessionsByDate) {
    if (dateSessions.length < 2) continue;
    // Check for time overlaps
    for (let i = 0; i < dateSessions.length; i++) {
      for (let j = i + 1; j < dateSessions.length; j++) {
        const a = dateSessions[i];
        const b = dateSessions[j];
        const aStart = parseTimeToMinutes(a.startTime);
        const aEnd = parseTimeToMinutes(a.endTime);
        const bStart = parseTimeToMinutes(b.startTime);
        const bEnd = parseTimeToMinutes(b.endTime);
        if (aStart != null && aEnd != null && bStart != null && bEnd != null) {
          if (aStart < bEnd && bStart < aEnd) {
            conflicts.push({
              date,
              time: a.startTime,
              schoolA: a.schoolName,
              schoolB: b.schoolName,
            });
          }
        }
      }
    }
  }

  // Calculate classes per week from ACTIVE assignments only
  const classesPerWeek = nowAssignments.length + upcomingAssignments.length;

  // Build class history from ended assignments
  let classHistory = null;
  if (endedAssignments.length > 0) {
    classHistory = await buildClassHistory(profileId, endedAssignments, absencesByClassDate, subSessionsByClassDate, coInstructorsMap, supabase);
  }

  // Add period transition markers to sessions for Upcoming list
  // Find gaps between periods and add dividers
  const periodBreaks = [];
  if (schedulePeriods.length > 1) {
    for (let i = 0; i < schedulePeriods.length - 1; i++) {
      const current = schedulePeriods[i];
      const next = schedulePeriods[i + 1];
      // Find last session of current period and first session of next
      let lastDate = null;
      let nextStartDate = next.startDate || null;

      if (current.type === "now" && current.lastSessionDate) {
        lastDate = current.lastSessionDate;
      }

      if (lastDate && nextStartDate) {
        const lastD = new Date(lastDate + "T00:00:00");
        const nextD = new Date(nextStartDate + "T00:00:00");
        const gapDays = Math.floor((nextD - lastD) / (1000 * 60 * 60 * 24));
        if (gapDays >= 7) {
          // Add a break divider
          const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
          const breakStart = new Date(lastD);
          breakStart.setDate(breakStart.getDate() + 1);
          const breakEnd = new Date(nextD);
          breakEnd.setDate(breakEnd.getDate() - 1);
          periodBreaks.push({
            type: "break",
            afterDate: lastDate,
            beforeDate: nextStartDate,
            label: `Dec ${breakStart.getDate()} to ${months[breakEnd.getMonth()]} ${breakEnd.getDate()}`,
            breakName: "Winter break", // Could be computed from holiday data
          });
        }
        // Add period start marker
        periodBreaks.push({
          type: "periodStart",
          date: nextStartDate,
          title: next.periodName || "Spring term",
          subtitle: `${formatStartDate(nextStartDate)} · new schedule`,
        });
      }
    }
  }

  return {
    stats: {
      classesPerWeek,
      hoursPerWeek: totalWeeklyHours,
      schoolCount: schoolsSet.size,
      termStart,
      termEnd,
      termLabel,
    },
    weeklyPattern,
    schedulePeriods,
    periodBreaks,
    sessions: dedupedSessions,
    conflicts,
    classHistory,
  };
}

/**
 * Build class history data for ended classes.
 */
async function buildClassHistory(profileId, endedAssignments, absencesByClassDate, subSessionsByClassDate, coInstructorsMap, supabase) {
  // Group ended assignments by class (may have multiple weekday assignments)
  const classMap = new Map();
  for (const a of endedAssignments) {
    const cls = a.classes;
    if (!cls) continue;
    if (!classMap.has(cls.id)) {
      classMap.set(cls.id, {
        cls,
        assignment: a,
        assignedDays: [],
        holidays: a.holidays,
        offDays: a.offDays,
        computedEndDate: a.computedEndDate,
      });
    }
    const entry = classMap.get(cls.id);
    if (a.weekday) {
      if (!entry.assignedDays.includes(a.weekday)) {
        entry.assignedDays.push(a.weekday);
      }
    } else {
      // NULL weekday = all days
      entry.assignedDays = [...(cls.days || [])];
    }
  }

  // Build ended class data
  const endedClasses = [];
  let totalSessionsTaught = 0;
  let totalHours = 0;

  for (const [_classId, entry] of classMap) {
    const cls = entry.cls;
    const school = cls.schools;

    // Compute all occurrences for this class
    const result = await getSessionsForClass(
      {
        startDate: cls.start_date,
        days: cls.days,
        targetSessions: cls.target_sessions,
        program: cls.program || "wellness",
        districtId: school?.districts?.id,
        schoolId: school?.id,
      },
      cls.start_date,
      entry.computedEndDate || "2099-12-31"
    );

    // Filter to only this instructor's assigned days
    const assignedDays = entry.assignedDays;
    const instructorOccurrences = result.occurrences.filter((o) => {
      const weekday = getWeekdayAbbrev(o.date);
      return assignedDays.includes(weekday);
    });

    // Count sessions taught (total minus absences)
    let sessionsOut = 0;
    let coveredBy = null;
    for (const occ of instructorOccurrences) {
      const key = `${cls.id}|${occ.date}`;
      if (absencesByClassDate.has(key)) {
        sessionsOut++;
        const absence = absencesByClassDate.get(key);
        if (absence.subProfile) {
          coveredBy = getShortName(absence.subProfile.full_name);
        }
      }
    }

    const totalSessions = instructorOccurrences.length;
    const sessionsTaught = totalSessions - sessionsOut;
    const hoursPerSession = getSessionHours(cls, null);
    const hours = sessionsTaught * hoursPerSession;

    totalSessionsTaught += sessionsTaught;
    totalHours += hours;

    // Get co-instructors for the assigned days
    const coInstructors = [];
    for (const day of assignedDays) {
      const dayCoInstructors = coInstructorsMap.get(cls.id)?.get(day) || [];
      const allDayCoInstructors = coInstructorsMap.get(cls.id)?.get("ALL") || [];
      for (const c of [...dayCoInstructors, ...allDayCoInstructors]) {
        if (!coInstructors.some((co) => co.id === c.id)) {
          coInstructors.push(c);
        }
      }
    }

    // Build time display
    const { start: startTime, end: endTime } = getClassTimes(cls, null);
    const timeDisplay = endTime ? `${startTime || cls.time} to ${endTime}` : (startTime || cls.time);

    endedClasses.push({
      classId: cls.id,
      schoolName: school?.name || "Unknown",
      program: cls.program || "wellness",
      days: assignedDays,
      daysDisplay: assignedDays.join(", "),
      time: timeDisplay,
      startDate: cls.start_date,
      endDate: entry.computedEndDate,
      sessionsTaught,
      totalSessions,
      sessionsOut,
      coveredBy,
      coInstructors,
      hours,
    });
  }

  // Get covers for others on ended classes
  const coversForOthers = [];
  for (const [key, sc] of subSessionsByClassDate) {
    // Find if this was for an ended class
    const [classId, sessionDate] = key.split("|");

    // Fetch class info if needed
    const { data: subCls } = await supabase
      .from("classes")
      .select(`
        id,
        program,
        start_date,
        end_date,
        target_sessions,
        days,
        schools:school_id (id, name, districts:district_id(id))
      `)
      .eq("id", classId)
      .single();

    if (!subCls) continue;

    // Check if this class has ended
    const holidays = await getHolidaysForSchool(subCls.schools?.districts?.id, subCls.schools?.id, subCls.start_date, "2099-12-31");
    const offDays = await getProgramOffDays(subCls.program || "wellness", subCls.start_date, "2099-12-31");
    const ended = hasClassEnded(subCls, formatDate(new Date()), holidays, offDays);

    if (ended) {
      const dateObj = new Date(sessionDate + "T00:00:00");
      const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

      coversForOthers.push({
        date: sessionDate,
        dateDisplay: `${weekdayNames[dateObj.getDay()]}, ${monthNames[dateObj.getMonth()]} ${dateObj.getDate()}`,
        schoolName: subCls.schools?.name || "Unknown",
        forName: getShortName(sc.absentProfile?.full_name),
      });

      // Add cover hours to total
      totalHours += getSessionHours(subCls, sessionDate);
    }
  }

  // Group by term (using month range from class dates)
  const termGroups = new Map();
  for (const cls of endedClasses) {
    const termKey = getMonthRange(cls.startDate, cls.endDate);
    if (!termGroups.has(termKey)) {
      termGroups.set(termKey, {
        name: termKey,
        startDate: cls.startDate,
        endDate: cls.endDate,
        classes: [],
      });
    }
    const term = termGroups.get(termKey);
    term.classes.push(cls);
    // Expand term date range
    if (cls.startDate < term.startDate) term.startDate = cls.startDate;
    if (cls.endDate > term.endDate) term.endDate = cls.endDate;
  }

  // Sort terms by start date (newest first)
  const terms = Array.from(termGroups.values()).sort((a, b) => b.startDate.localeCompare(a.startDate));

  return {
    totalSessionsTaught,
    totalHours,
    coversForOthers,
    terms,
  };
}

/**
 * Get a month range string from start and end dates (e.g., "Oct - Dec 2026")
 */
function getMonthRange(startDate, endDate) {
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const start = new Date(startDate + "T00:00:00");
  const end = new Date((endDate || startDate) + "T00:00:00");

  if (start.getFullYear() === end.getFullYear()) {
    if (start.getMonth() === end.getMonth()) {
      return `${monthNames[start.getMonth()]} ${start.getFullYear()}`;
    }
    return `${monthNames[start.getMonth()]} - ${monthNames[end.getMonth()]} ${start.getFullYear()}`;
  }
  return `${monthNames[start.getMonth()]} ${start.getFullYear()} - ${monthNames[end.getMonth()]} ${end.getFullYear()}`;
}
