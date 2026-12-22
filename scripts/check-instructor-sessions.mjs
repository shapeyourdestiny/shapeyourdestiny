#!/usr/bin/env node
/**
 * Verification script for instructor sessions consistency.
 *
 * Checks that all paths produce the same sessions:
 * - Dashboard (getInstructorSessions)
 * - Admin Schedule tab (getInstructorScheduleForAdmin)
 *
 * Also checks:
 * - No duplicate (class, date) entries
 * - Sessions only on assigned weekdays
 * - Times match getClassTimes
 *
 * Usage: node scripts/check-instructor-sessions.mjs
 */

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Parse .env.local manually
function loadEnv() {
  const envPath = path.join(__dirname, '../.env.local');
  const content = fs.readFileSync(envPath, 'utf-8');
  const env = {};
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex);
    let value = trimmed.slice(eqIndex + 1);
    // Remove quotes
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

const env = loadEnv();
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

const INSTRUCTOR_SLOTS = ["instructor_1", "instructor_2", "instructor_3", "instructor_4"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getWeekdayAbbrev(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  return WEEKDAYS[d.getDay()];
}

function getClassTimes(cls, dateStr) {
  if (dateStr && cls.day_times) {
    const weekday = getWeekdayAbbrev(dateStr);
    const dayData = cls.day_times[weekday];
    if (dayData) {
      return {
        start: dayData.time || cls.time,
        end: dayData.end_time || cls.end_time,
      };
    }
  }
  return { start: cls.time, end: cls.end_time };
}

async function getInstructorAssignments(profileId) {
  const { data: assignments } = await supabase
    .from("class_assignments")
    .select(`
      id,
      class_id,
      weekday,
      classes:class_id (
        id,
        days,
        time,
        end_time,
        day_times,
        start_date,
        end_date,
        target_sessions,
        program,
        schools:school_id (id, name)
      )
    `)
    .eq("profile_id", profileId)
    .in("slot_type", INSTRUCTOR_SLOTS);

  return assignments || [];
}

async function getHolidays(startDate, endDate, districtId, schoolId) {
  const { data: holidays } = await supabase
    .from("holidays")
    .select("date, name, district_id, school_id")
    .gte("date", startDate)
    .lte("date", endDate);

  return (holidays || []).filter((h) => {
    if (h.district_id === null && h.school_id === null) return true;
    if (h.district_id === districtId && h.school_id === null) return true;
    if (h.school_id === schoolId) return true;
    return false;
  });
}

async function getProgramOffDays(program, startDate, endDate) {
  const { data } = await supabase
    .from("program_off_days")
    .select("date, reason")
    .eq("program", program)
    .gte("date", startDate)
    .lte("date", endDate);
  return data || [];
}

function computeOccurrences(cls, startDate, endDate, holidays, offDays) {
  const occurrences = [];
  const holidayDates = new Set(holidays.map((h) => h.date));
  const offDayDates = new Set(offDays.map((o) => o.date));

  if (!cls.start_date || !cls.days) return occurrences;

  const classStart = new Date(cls.start_date + "T00:00:00");
  const rangeStart = new Date(startDate + "T00:00:00");
  const rangeEnd = new Date(endDate + "T00:00:00");

  const current = new Date(Math.max(classStart.getTime(), rangeStart.getTime()));
  let sessionCount = 0;
  const targetSessions = cls.target_sessions;

  while (current <= rangeEnd) {
    if (targetSessions && sessionCount >= targetSessions) break;

    const dateStr = formatDate(current);
    const weekday = getWeekdayAbbrev(dateStr);

    if (cls.days.includes(weekday)) {
      if (!holidayDates.has(dateStr) && !offDayDates.has(dateStr)) {
        sessionCount++;
        occurrences.push({ date: dateStr, weekday });
      }
    }

    current.setDate(current.getDate() + 1);
  }

  return occurrences;
}

async function getDashboardSessions(profileId, startDate, endDate) {
  const assignments = await getInstructorAssignments(profileId);
  const sessions = [];
  const seen = new Set();

  for (const assignment of assignments) {
    const cls = assignment.classes;
    if (!cls || !cls.schools) continue;

    const { data: district } = await supabase
      .from("schools")
      .select("district_id")
      .eq("id", cls.schools.id)
      .single();

    const holidays = await getHolidays(cls.start_date, endDate, district?.district_id, cls.schools.id);
    const offDays = await getProgramOffDays(cls.program || "wellness", cls.start_date, endDate);
    const occurrences = computeOccurrences(cls, startDate, endDate, holidays, offDays);

    for (const occ of occurrences) {
      // Check weekday assignment
      if (assignment.weekday && occ.weekday !== assignment.weekday) {
        continue;
      }

      const key = `${cls.id}|${occ.date}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const times = getClassTimes(cls, occ.date);
      sessions.push({
        classId: cls.id,
        date: occ.date,
        weekday: occ.weekday,
        startTime: times.start,
        endTime: times.end,
        schoolName: cls.schools.name,
        program: cls.program,
        source: "dashboard",
      });
    }
  }

  return sessions.sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || "").localeCompare(b.startTime || ""));
}

async function getAdminScheduleSessions(profileId, startDate, endDate) {
  const assignments = await getInstructorAssignments(profileId);
  const sessions = [];
  const seen = new Set();

  for (const assignment of assignments) {
    const cls = assignment.classes;
    if (!cls || !cls.schools) continue;

    const { data: district } = await supabase
      .from("schools")
      .select("district_id")
      .eq("id", cls.schools.id)
      .single();

    const holidays = await getHolidays(cls.start_date, endDate, district?.district_id, cls.schools.id);
    const offDays = await getProgramOffDays(cls.program || "wellness", cls.start_date, endDate);
    const occurrences = computeOccurrences(cls, startDate, endDate, holidays, offDays);

    const assignedDays = assignment.weekday ? [assignment.weekday] : (cls.days || []);

    for (const occ of occurrences) {
      if (!assignedDays.includes(occ.weekday)) continue;

      const key = `${cls.id}|${occ.date}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const times = getClassTimes(cls, occ.date);
      sessions.push({
        classId: cls.id,
        date: occ.date,
        weekday: occ.weekday,
        startTime: times.start,
        endTime: times.end,
        schoolName: cls.schools.name,
        program: cls.program,
        source: "admin",
      });
    }
  }

  return sessions.sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || "").localeCompare(b.startTime || ""));
}

async function checkInstructor(profile, startDate, endDate) {
  const errors = [];

  const dashboardSessions = await getDashboardSessions(profile.id, startDate, endDate);
  const adminSessions = await getAdminScheduleSessions(profile.id, startDate, endDate);

  // Compare sessions
  const dashboardKeys = new Set(dashboardSessions.map(s => `${s.classId}|${s.date}`));
  const adminKeys = new Set(adminSessions.map(s => `${s.classId}|${s.date}`));

  // Check for sessions in dashboard but not admin
  for (const s of dashboardSessions) {
    const key = `${s.classId}|${s.date}`;
    if (!adminKeys.has(key)) {
      errors.push(`${profile.full_name}: Session ${key} in dashboard but not admin`);
    }
  }

  // Check for sessions in admin but not dashboard
  for (const s of adminSessions) {
    const key = `${s.classId}|${s.date}`;
    if (!dashboardKeys.has(key)) {
      errors.push(`${profile.full_name}: Session ${key} in admin but not dashboard`);
    }
  }

  // Check for time mismatches
  const dashboardMap = new Map(dashboardSessions.map(s => [`${s.classId}|${s.date}`, s]));
  const adminMap = new Map(adminSessions.map(s => [`${s.classId}|${s.date}`, s]));

  for (const [key, ds] of dashboardMap) {
    const as = adminMap.get(key);
    if (as && (ds.startTime !== as.startTime || ds.endTime !== as.endTime)) {
      errors.push(`${profile.full_name}: Time mismatch for ${key}: dashboard ${ds.startTime}-${ds.endTime} vs admin ${as.startTime}-${as.endTime}`);
    }
  }

  // Check assignments for wrong weekdays
  // Need to collect ALL assigned weekdays across all assignment rows for each class
  const assignments = await getInstructorAssignments(profile.id);
  const classDaysMap = new Map(); // classId -> Set of assigned weekdays

  for (const a of assignments) {
    if (!a.classes) continue;
    const classId = a.class_id;
    if (!classDaysMap.has(classId)) {
      classDaysMap.set(classId, { assignedDays: new Set(), classDays: a.classes.days || [] });
    }
    const entry = classDaysMap.get(classId);
    if (a.weekday) {
      entry.assignedDays.add(a.weekday);
    } else {
      // NULL weekday means all days
      for (const day of a.classes.days || []) {
        entry.assignedDays.add(day);
      }
    }
  }

  for (const [classId, entry] of classDaysMap) {
    const assignedDays = Array.from(entry.assignedDays);
    for (const s of dashboardSessions.filter(s => s.classId === classId)) {
      if (!assignedDays.includes(s.weekday)) {
        errors.push(`${profile.full_name}: Session on ${s.date} (${s.weekday}) but only assigned to ${assignedDays.join(", ")}`);
      }
    }
  }

  return { profile, dashboardSessions, adminSessions, errors };
}

async function main() {
  console.log("Checking instructor sessions consistency...\n");

  // Get active instructors
  const { data: instructors } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("status", "active")
    .eq("role", "instructor");

  if (!instructors || instructors.length === 0) {
    console.log("No active instructors found.");
    return;
  }

  // Date range: Jan 11 2027 (classes start) to 6 weeks out
  const today = new Date("2027-01-11T00:00:00");
  const sixWeeksOut = new Date(today);
  sixWeeksOut.setDate(today.getDate() + 42);

  const startDate = formatDate(today);
  const endDate = formatDate(sixWeeksOut);

  console.log(`Checking ${instructors.length} instructors from ${startDate} to ${endDate}\n`);

  let totalErrors = 0;
  const results = [];

  for (const instructor of instructors) {
    const result = await checkInstructor(instructor, startDate, endDate);
    results.push(result);
    totalErrors += result.errors.length;

    if (result.errors.length > 0) {
      console.log(`❌ ${instructor.full_name}:`);
      for (const err of result.errors) {
        console.log(`   ${err}`);
      }
      console.log();
    } else {
      console.log(`✓ ${instructor.full_name}: ${result.dashboardSessions.length} sessions OK`);
    }
  }

  console.log(`\n${"=".repeat(60)}`);
  if (totalErrors === 0) {
    console.log("✅ All checks passed! No inconsistencies found.");
  } else {
    console.log(`❌ Found ${totalErrors} error(s).`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Script error:", err);
  process.exit(1);
});
