import { createClient } from "@/lib/supabase/server";
import { getSessionsForClass, getClassProgress, getNextDayOff } from "./sessions.js";
import { formatDateDisplay } from "./occurrences.js";
import { getClassTimes, classTimesVary, formatClassTimes, getWeekdayAbbrev, getSessionHours, parseTimeToMinutes } from "./class-times.js";
import { INSTRUCTOR_SLOTS } from "./slots.js";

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
 * Properly accounts for holidays, program off days, and session changes (absences/subs).
 * - Excludes sessions where the instructor is marked as absent
 * - Includes sessions where the instructor is subbing for someone else
 *
 * @param {string} profileId - The instructor's profile ID
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<Array>} Array of session objects
 */
export async function getInstructorSessions(profileId, startDate, endDate) {
  const supabase = await createClient();

  // Get all class assignments for this instructor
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
        end_time,
        day_times,
        is_review_day,
        start_date,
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

  if (assignmentsError) {
    console.error("Error fetching instructor assignments:", assignmentsError);
    return [];
  }

  if (!assignments || assignments.length === 0) {
    return [];
  }

  // Get class IDs to find co-teachers
  const classIds = assignments.map((a) => a.class_id);

  // Fetch all assignments for these classes to find co-teachers
  const { data: allAssignments } = await supabase
    .from("class_assignments")
    .select(`
      class_id,
      slot_type,
      profile_id,
      profiles:profile_id (
        id,
        full_name
      )
    `)
    .in("class_id", classIds)
    .in("slot_type", INSTRUCTOR_SLOTS);

  // Build a map of class_id -> array of co-instructors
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
        });
      }
    }
  });

  // Fetch session changes within the date range for this instructor
  // 1. Sessions where they are absent (exclude these)
  // 2. Sessions where they are subbing (include these)
  const { data: sessionChanges } = await supabase
    .from("session_changes_instructor_view")
    .select(`
      id,
      class_id,
      session_date,
      slot_type,
      absent_profile_id,
      sub_profile_id,
      absence_group_id
    `)
    .gte("session_date", startDate)
    .lte("session_date", endDate)
    .or(`absent_profile_id.eq.${profileId},sub_profile_id.eq.${profileId}`);

  // Index absences and sub sessions
  const absencesByClassDate = new Map();
  const subSessions = [];

  (sessionChanges || []).forEach((sc) => {
    if (sc.absent_profile_id === profileId) {
      // This instructor is absent for this session
      absencesByClassDate.set(`${sc.class_id}|${sc.session_date}`, sc);
    }
    if (sc.sub_profile_id === profileId) {
      // This instructor is subbing
      subSessions.push(sc);
    }
  });

  // Fetch class info for sub sessions (classes they don't regularly teach)
  const subClassIds = [...new Set(subSessions.map((sc) => sc.class_id))];
  let subClassesMap = {};

  if (subClassIds.length > 0) {
    const { data: subClasses } = await supabase
      .from("classes")
      .select(`
        id,
        days,
        time,
        end_time,
        day_times,
        program,
        start_date,
        is_review_day,
        schools!inner (
          id,
          name,
          address,
          districts (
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

    // Also fetch who the absent instructor is for each sub session
    const absentProfileIds = [...new Set(subSessions.map((sc) => sc.absent_profile_id))];
    if (absentProfileIds.length > 0) {
      const { data: absentProfiles } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", absentProfileIds);

      const absentProfilesMap = {};
      (absentProfiles || []).forEach((p) => {
        absentProfilesMap[p.id] = p;
      });

      // Attach absent profile info to sub sessions
      subSessions.forEach((sc) => {
        sc.absentProfile = absentProfilesMap[sc.absent_profile_id] || null;
      });
    }
  }

  // Generate sessions for each class
  const sessions = [];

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
      // Skip if instructor is absent for this session
      const absenceKey = `${cls.id}|${occurrence.date}`;
      if (absencesByClassDate.has(absenceKey)) {
        continue;
      }

      // Get the correct time for this specific date
      const { start: sessionTime } = getClassTimes(cls, occurrence.date);

      sessions.push({
        id: `${cls.id}-${occurrence.date}`,
        classId: cls.id,
        date: occurrence.date,
        dayName: occurrence.weekday,
        time: sessionTime || cls.time,
        isReviewDay: cls.is_review_day,
        program: cls.program || "wellness",
        school: {
          id: school.id,
          name: school.name,
          address: school.address,
          color: getSchoolColor(school.id),
        },
        district: district
          ? {
              id: district.id,
              name: district.name,
              color: district.color,
            }
          : null,
        coInstructors: coInstructorsMap[cls.id] || [],
        isCovering: false,
        timesVary: classTimesVary(cls),
      });
    }
  }

  // Add sub sessions (where this instructor is filling in)
  for (const sc of subSessions) {
    const cls = subClassesMap[sc.class_id];
    if (!cls) continue;

    const school = cls.schools;
    const district = school.districts;

    // Get the correct time for this specific session date
    const { start: sessionTime } = getClassTimes(cls, sc.session_date);

    sessions.push({
      id: `${sc.class_id}-${sc.session_date}-sub`,
      classId: sc.class_id,
      date: sc.session_date,
      dayName: new Date(sc.session_date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short" }),
      time: sessionTime || cls.time,
      isReviewDay: cls.is_review_day,
      program: cls.program || "wellness",
      school: {
        id: school.id,
        name: school.name,
        address: school.address,
        color: getSchoolColor(school.id),
      },
      district: district
        ? {
            id: district.id,
            name: district.name,
            color: district.color,
          }
        : null,
      coInstructors: [], // Could be enhanced to include co-instructors
      isCovering: true,
      coveringFor: sc.absentProfile
        ? {
            id: sc.absentProfile.id,
            name: sc.absentProfile.full_name,
          }
        : null,
      timesVary: classTimesVary(cls),
    });
  }

  // Sort by date, then time
  sessions.sort((a, b) => {
    if (a.date !== b.date) {
      return a.date.localeCompare(b.date);
    }
    return a.time.localeCompare(b.time);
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

  // Filter out completed classes (all sessions done)
  const activeClasses = classes.filter((cls) => {
    // If no target sessions (ongoing), always show
    if (!cls.totalSessions || cls.totalSessions === 0) {
      return true;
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
 * This is the unified helper that provides all data needed for:
 * - The dashboard (next class, this week, my classes)
 * - The class details sheet
 * - The calendar feed
 *
 * Key features:
 * - Respects per-weekday assignments (class_assignments.weekday)
 * - Returns per-day times (start, end, length)
 * - Returns full team for each session (all 4 possible instructors)
 * - Handles covering/being covered from session_changes
 * - Never includes drafts
 *
 * @param {string} profileId - The instructor's profile ID
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<Array>} Array of detailed session objects
 */
export async function getInstructorSessionsDetailed(profileId, startDate, endDate) {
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

  // Get class IDs
  const classIds = [...new Set(assignments.map((a) => a.class_id))];

  // Fetch ALL assignments for these classes (to get full team)
  const { data: allClassAssignments } = await supabase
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

  // Build a map of class_id -> { weekday -> { slot -> instructor } }
  const teamMap = new Map();
  (allClassAssignments || []).forEach((a) => {
    if (!a.profiles) return;

    const classId = a.class_id;
    if (!teamMap.has(classId)) {
      teamMap.set(classId, new Map());
    }
    const classTeam = teamMap.get(classId);

    // weekday null means all days
    const weekday = a.weekday || "ALL";
    if (!classTeam.has(weekday)) {
      classTeam.set(weekday, new Map());
    }
    const dayTeam = classTeam.get(weekday);

    dayTeam.set(a.slot_type, {
      id: a.profiles.id,
      name: a.profiles.full_name,
      phone: a.profiles.phone || null,
      avatarUrl: a.profiles.avatar_url || null,
      slot: a.slot_type,
      weekday: a.weekday,
    });
  });

  // Fetch session changes within the date range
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
      if (!absencesByClassDate.has(key)) {
        absencesByClassDate.set(key, []);
      }
      absencesByClassDate.get(key).push(sc);
    }
    if (sc.sub_profile_id === profileId) {
      subSessions.push(sc);
    }
  });

  // Fetch class info for sub sessions (classes they don't regularly teach)
  const subClassIds = [...new Set(subSessions.map((sc) => sc.class_id).filter(id => !classIds.includes(id)))];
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

    // Fetch team for sub classes too
    const { data: subClassAssignments } = await supabase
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
      .in("class_id", subClassIds)
      .in("slot_type", INSTRUCTOR_SLOTS);

    (subClassAssignments || []).forEach((a) => {
      if (!a.profiles) return;
      const classId = a.class_id;
      if (!teamMap.has(classId)) {
        teamMap.set(classId, new Map());
      }
      const classTeam = teamMap.get(classId);
      const weekday = a.weekday || "ALL";
      if (!classTeam.has(weekday)) {
        classTeam.set(weekday, new Map());
      }
      const dayTeam = classTeam.get(weekday);
      dayTeam.set(a.slot_type, {
        id: a.profiles.id,
        name: a.profiles.full_name,
        phone: a.profiles.phone || null,
        avatarUrl: a.profiles.avatar_url || null,
        slot: a.slot_type,
        weekday: a.weekday,
      });
    });
  }

  // Helper to get team for a class on a specific date
  function getTeamForDate(classId, dateStr) {
    const weekday = getWeekdayAbbrev(dateStr);
    const classTeam = teamMap.get(classId);
    if (!classTeam) return [];

    const team = [];
    const dayTeam = classTeam.get(weekday) || new Map();
    const allDaysTeam = classTeam.get("ALL") || new Map();

    // Merge: specific day overrides ALL
    for (const slot of INSTRUCTOR_SLOTS) {
      const instructor = dayTeam.get(slot) || allDaysTeam.get(slot);
      if (instructor) {
        team.push(instructor);
      }
    }

    return team;
  }

  // Helper to check if instructor teaches on a specific weekday
  function instructorTeachesOnDay(assignment, weekday) {
    if (!assignment.weekday) return true;
    return assignment.weekday === weekday;
  }

  // Generate sessions for each class
  const sessions = [];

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

      // Get the correct times for this specific date
      const { start: sessionStart, end: sessionEnd } = getClassTimes(cls, occurrence.date);
      const sessionLength = getSessionHours(cls, occurrence.date);

      // Get full team for this date
      const team = getTeamForDate(cls.id, occurrence.date);

      sessions.push({
        id: `${cls.id}-${occurrence.date}`,
        classId: cls.id,
        date: occurrence.date,
        weekday: sessionWeekday,
        startTime: sessionStart || cls.time,
        endTime: sessionEnd || cls.end_time,
        lengthHours: sessionLength,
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
        team,
        isCovering: false,
        coveringFor: null,
        timesVary: classTimesVary(cls),
        classData: {
          days: cls.days,
          time: cls.time,
          endTime: cls.end_time,
          dayTimes: cls.day_times,
          startDate: cls.start_date,
          endDate: cls.end_date,
          targetSessions: cls.target_sessions,
        },
      });
    }
  }

  // Add sub sessions (where this instructor is filling in)
  for (const sc of subSessions) {
    let cls = assignments.find((a) => a.class_id === sc.class_id)?.classes;
    if (!cls) {
      cls = subClassesMap[sc.class_id];
    }
    if (!cls || !cls.schools) continue;

    const school = cls.schools;
    const district = school.districts;
    const sessionWeekday = getWeekdayAbbrev(sc.session_date);

    const { start: sessionStart, end: sessionEnd } = getClassTimes(cls, sc.session_date);
    const sessionLength = getSessionHours(cls, sc.session_date);

    // Get full team for this date (excluding absent, adding current user as sub)
    const team = getTeamForDate(sc.class_id, sc.session_date)
      .filter((t) => t.id !== sc.absent_profile_id);

    sessions.push({
      id: `${sc.class_id}-${sc.session_date}-sub`,
      classId: sc.class_id,
      date: sc.session_date,
      weekday: sessionWeekday,
      startTime: sessionStart || cls.time,
      endTime: sessionEnd || cls.end_time,
      lengthHours: sessionLength,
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
      team,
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
        startDate: cls.start_date,
        endDate: cls.end_date,
        targetSessions: cls.target_sessions,
      },
    });
  }

  // Sort by date, then start time
  sessions.sort((a, b) => {
    if (a.date !== b.date) {
      return a.date.localeCompare(b.date);
    }
    return (a.startTime || "").localeCompare(b.startTime || "");
  });

  return sessions;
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
 * - stats: classes/week, hours/week, schools count, term dates
 * - weeklyPattern: what they teach each day of the week
 * - sessions: all sessions for the term with subs/absences/days off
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
      stats: { classesPerWeek: 0, hoursPerWeek: 0, schoolCount: 0, termStart: null, termEnd: null },
      weeklyPattern: {},
      sessions: [],
      conflicts: [],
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

  // Find term date range
  let termStart = null;
  let termEnd = null;
  for (const a of assignments) {
    const cls = a.classes;
    if (!cls) continue;
    if (!termStart || cls.start_date < termStart) termStart = cls.start_date;
    if (cls.end_date && (!termEnd || cls.end_date > termEnd)) termEnd = cls.end_date;
  }
  if (!termEnd) termEnd = farEnd;

  // Fetch session changes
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
    .gte("session_date", termStart || today)
    .lte("session_date", termEnd)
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

  // Build weekly pattern and sessions
  const weeklyPattern = { Mon: [], Tue: [], Wed: [], Thu: [], Fri: [], Sat: [], Sun: [] };
  const allSessions = [];
  const schoolsSet = new Set();
  let totalWeeklyHours = 0;

  for (const assignment of assignments) {
    const cls = assignment.classes;
    if (!cls || !cls.schools) continue;

    const school = cls.schools;
    schoolsSet.add(school.id);

    // Determine which days this instructor teaches
    const assignedDays = assignment.weekday ? [assignment.weekday] : (cls.days || []);

    // Add to weekly pattern
    for (const day of assignedDays) {
      const dayData = cls.day_times?.[day] || {};
      const startTime = dayData.time || cls.time;
      const endTime = dayData.end_time || cls.end_time;
      const hours = getSessionHours(cls, null);

      totalWeeklyHours += hours;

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
      termStart || today,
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
      });
    }

    // Add skipped days (holidays/off days) as "No class" rows
    for (const skip of result.skipped || []) {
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

  // Calculate classes per week (unique class assignments)
  const classesPerWeek = assignments.length;

  return {
    stats: {
      classesPerWeek,
      hoursPerWeek: totalWeeklyHours,
      schoolCount: schoolsSet.size,
      termStart,
      termEnd,
    },
    weeklyPattern,
    sessions: dedupedSessions,
    conflicts,
  };
}
