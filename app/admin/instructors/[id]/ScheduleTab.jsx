"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import styles from "./InstructorDetail.module.css";
import { isSportsProgram } from "@/lib/programs";
import { formatTimeRange } from "@/lib/format";
import EditAvailabilityPopup from "./EditAvailabilityPopup";
import { useToast } from "../../components/Toast";

/**
 * Get a short name from a full name (e.g., "Heather Smith" -> "Heather S.")
 * Uses last word as surname, not second word
 */
function getShortName(fullName) {
  if (!fullName) return "";
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].charAt(0)}.`;
}

const AVATAR_COLORS = [
  "#3E8FA0",
  "#6FCB55",
  "#3FC0E8",
  "#2B4FA3",
  "#2C6E7D",
  "#1F3F91",
  "#7FCFE0",
  "#8BCB6A",
];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

function getAvatarColor(name) {
  const hash = (name || "").split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function getInitial(name) {
  return (name || "?").charAt(0).toUpperCase();
}

function getWeekLabel(date, today) {
  const d = new Date(date + "T00:00:00");
  const t = new Date(today + "T00:00:00");

  // Get start of week (Monday)
  const getMonday = (dt) => {
    const day = dt.getDay();
    const diff = dt.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(dt.getFullYear(), dt.getMonth(), diff);
  };

  const sessionMonday = getMonday(d);
  const todayMonday = getMonday(t);

  const weekDiff = Math.round((sessionMonday - todayMonday) / (7 * 24 * 60 * 60 * 1000));

  if (weekDiff === 0) return "This week";
  if (weekDiff === 1) return "Next week";

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `Week of ${months[sessionMonday.getMonth()]} ${sessionMonday.getDate()}`;
}

function getWeekRange(date) {
  const d = new Date(date + "T00:00:00");
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.getFullYear(), d.getMonth(), diff);
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[monday.getMonth()]} ${monday.getDate()} to ${friday.getDate()}`;
}

function getWeekKey(date) {
  const d = new Date(date + "T00:00:00");
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.getFullYear(), d.getMonth(), diff);
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
}

function getProgramClass(program) {
  if (program === "soccer") return "soccer";
  if (program === "softball") return "softball";
  if (isSportsProgram(program)) return "soccer"; // Other sports use soccer styling
  return ""; // wellness has no special styling
}

function getProgramLabel(program) {
  if (program === "soccer") return "Soccer";
  if (program === "softball") return "Softball";
  if (isSportsProgram(program)) return program.charAt(0).toUpperCase() + program.slice(1);
  return "Wellness";
}

export default function ScheduleTab({ scheduleData, instructorName, availability, attendanceData, profileId }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [showFullTerm, setShowFullTerm] = useState(false);
  const [showOlderTerms, setShowOlderTerms] = useState(false);
  const [showAvailabilityPopup, setShowAvailabilityPopup] = useState(false);
  const [selectedClass, setSelectedClass] = useState(null);

  // Get first name for personalization
  const firstName = useMemo(() => {
    if (!instructorName) return "they";
    return instructorName.split(" ")[0];
  }, [instructorName]);

  const today = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }, []);

  const { schedulePeriods, periodBreaks, sessions, conflicts, classHistory } = scheduleData || {};

  // Check if any class block hasn't started yet (for showing the legend item)
  const hasAnyUpcomingClass = useMemo(() => {
    if (!schedulePeriods || schedulePeriods.length === 0) return false;
    const activePeriod = schedulePeriods.find(p => p.type === "now") || schedulePeriods[0];
    if (!activePeriod?.pattern) return false;
    for (const day of WEEKDAYS) {
      const classes = activePeriod.pattern[day] || [];
      for (const cls of classes) {
        const firstSessionDate = cls.firstSessionDate || cls.startDate;
        if (firstSessionDate && firstSessionDate > today) return true;
      }
    }
    return false;
  }, [schedulePeriods, today]);

  // Format date range for class history
  const formatHistoryDateRange = (startDate, endDate) => {
    if (!startDate) return "";
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const start = new Date(startDate + "T00:00:00");
    const end = endDate ? new Date(endDate + "T00:00:00") : start;
    return `${months[start.getMonth()]} ${start.getDate()} to ${months[end.getMonth()]} ${end.getDate()}`;
  };

  // Group sessions by week
  const sessionsByWeek = useMemo(() => {
    const groups = new Map();
    for (const session of sessions || []) {
      const weekKey = getWeekKey(session.date);
      if (!groups.has(weekKey)) {
        groups.set(weekKey, []);
      }
      groups.get(weekKey).push(session);
    }
    return groups;
  }, [sessions]);

  // Get weeks to display (3 weeks from today, or full term)
  const weeksToShow = useMemo(() => {
    const allWeeks = Array.from(sessionsByWeek.keys()).sort();
    if (showFullTerm) return allWeeks;

    // Find weeks starting from this week
    const thisWeekKey = getWeekKey(today);
    const relevantWeeks = allWeeks.filter(w => w >= thisWeekKey);
    return relevantWeeks.slice(0, 3);
  }, [sessionsByWeek, showFullTerm, today]);

  const remainingSessionCount = useMemo(() => {
    if (showFullTerm) return 0;
    const thisWeekKey = getWeekKey(today);
    const allWeeks = Array.from(sessionsByWeek.keys()).sort();
    const relevantWeeks = allWeeks.filter(w => w >= thisWeekKey);
    const shownWeeks = new Set(relevantWeeks.slice(0, 3));
    let count = 0;
    for (const [weekKey, weekSessions] of sessionsByWeek) {
      if (weekKey >= thisWeekKey && !shownWeeks.has(weekKey)) {
        count += weekSessions.length;
      }
    }
    return count;
  }, [sessionsByWeek, showFullTerm, today]);

  if (!scheduleData) {
    return (
      <div className={styles.scheduleCard}>
        <p className={styles.scheduleCardSub}>No schedule data available.</p>
      </div>
    );
  }

  // Calculate back-to-back sessions
  const getBackToBackInfo = (session, allDaySessions) => {
    if (session.type !== "session" || session.isOut) return null;

    const others = allDaySessions.filter(
      s => s.id !== session.id && s.type === "session" && !s.isOut
    );

    for (const other of others) {
      const sessionEnd = parseTimeToMinutes(session.endTime);
      const otherStart = parseTimeToMinutes(other.startTime);
      const otherEnd = parseTimeToMinutes(other.endTime);
      const sessionStart = parseTimeToMinutes(session.startTime);

      if (sessionEnd != null && otherStart != null) {
        const gap = otherStart - sessionEnd;
        if (gap >= 0 && gap <= 120) {
          return { gap: Math.round(gap / 60) };
        }
      }
      if (otherEnd != null && sessionStart != null) {
        const gap = sessionStart - otherEnd;
        if (gap >= 0 && gap <= 120) {
          return { gap: Math.round(gap / 60) };
        }
      }
    }
    return null;
  };

  function parseTimeToMinutes(time) {
    if (!time) return null;
    const match = time.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
    if (!match) return null;
    let hour = parseInt(match[1], 10);
    const min = parseInt(match[2], 10);
    const meridiem = (match[3] || "").toLowerCase();
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    return hour * 60 + min;
  }

  // Calculate week hours and out info
  const getWeekInfo = (weekSessions) => {
    let totalHours = 0;
    const outDays = new Set();

    for (const session of weekSessions) {
      if (session.type === "session" && !session.isOut) {
        totalHours += session.hours || 0;
      }
      if (session.isOut) {
        outDays.add(session.weekday);
      }
    }

    return {
      hours: totalHours,
      outDays: Array.from(outDays),
    };
  };

  const handleSessionClick = (session) => {
    // Open Programs page with class selected
    router.push(`/admin/programs?class=${session.classId}`);
  };

  // Parse time string to minutes from 6 AM
  const timeToMinutesFrom6AM = (time) => {
    if (!time) return null;
    const match = time.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
    if (!match) return null;
    let hour = parseInt(match[1], 10);
    const min = parseInt(match[2], 10);
    const meridiem = (match[3] || "").toLowerCase();
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    // Calculate minutes from 6 AM
    const totalMinutes = hour * 60 + min;
    return totalMinutes - 6 * 60; // 6 AM = 0
  };

  // Convert minutes to pixel position (36px per hour = 0.6px per minute)
  const minutesToPixels = (minutes) => minutes * 0.6;

  // Format time range for availability blocks
  const formatAvailTimeRange = (start, end) => {
    if (!start || !end) return "";
    return `${start} to ${end}`;
  };

  // Build availability blocks from availability.hours
  const getAvailabilityBlocks = (day) => {
    if (!availability?.hours?.[day]) return [];
    const blocks = availability.hours[day];
    if (!Array.isArray(blocks)) return [];
    return blocks.map(block => {
      const startMin = timeToMinutesFrom6AM(block.start);
      const endMin = timeToMinutesFrom6AM(block.end);
      if (startMin == null || endMin == null) return null;
      return {
        top: minutesToPixels(startMin),
        height: minutesToPixels(endMin - startMin),
        label: formatAvailTimeRange(block.start, block.end),
      };
    }).filter(Boolean);
  };

  // Get classes for a specific day from schedulePeriods
  const getClassesForDay = (day) => {
    if (!schedulePeriods || schedulePeriods.length === 0) return [];
    // Use the first "now" period if available, otherwise first period
    const activePeriod = schedulePeriods.find(p => p.type === "now") || schedulePeriods[0];
    if (!activePeriod?.pattern?.[day]) return [];
    return activePeriod.pattern[day].map(cls => {
      const startMin = timeToMinutesFrom6AM(cls.startTime);
      const endMin = timeToMinutesFrom6AM(cls.endTime);
      if (startMin == null || endMin == null) return null;
      return {
        ...cls,
        top: minutesToPixels(startMin),
        height: minutesToPixels(endMin - startMin),
        program: cls.program || "wellness",
      };
    }).filter(Boolean);
  };

  return (
    <div>
      {/* Conflict Alert */}
      {conflicts && conflicts.length > 0 && (
        <div className={styles.scheduleAlert}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 8v4M12 16h.01" />
          </svg>
          <div className={styles.scheduleAlertContent}>
            <b>Double-booked {conflicts[0].date.split("-").slice(1).join("/")} at {conflicts[0].time}</b>
            <span>{conflicts[0].schoolA} and {conflicts[0].schoolB} overlap. Fix on the Programs page.</span>
          </div>
          <button
            type="button"
            className={styles.scheduleAlertBtn}
            onClick={() => router.push("/admin/programs")}
          >
            Open Programs
          </button>
        </div>
      )}

      {/* Week Card - Availability with class overlays */}
      <div className={styles.weekCard}>
        <div className={styles.weekCardHeader}>
          <h3>Week</h3>
          <span className={styles.weekCardSub}>Classes on top of when {firstName} can teach</span>
          <button type="button" className={styles.editAvailBtn} onClick={() => setShowAvailabilityPopup(true)}>Edit availability</button>
        </div>
        {/* Showing note - when there's only one schedule period */}
        {schedulePeriods && schedulePeriods.length <= 1 && schedulePeriods[0]?.startDate && (
          <div className={styles.weekNote}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <rect x="3" y="5" width="18" height="16" rx="2"/>
              <path d="M16 3v4M8 3v4M3 10h18"/>
            </svg>
            Showing {firstName}&apos;s classes from {new Date(schedulePeriods[0].startDate + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}. Nothing is scheduled before then.
          </div>
        )}
        <div className={styles.weekLegendRow}>
          <div className={styles.weekLegend}>
            <span><i className={styles.availLeg} />Can teach</span>
            <span><i className={styles.classLeg} />Class</span>
            {hasAnyUpcomingClass && (
              <span>
                <i className={styles.upcomingLeg}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <rect x="3" y="5" width="18" height="16" rx="2"/>
                    <path d="M16 3v4M8 3v4M3 10h18"/>
                  </svg>
                </i>
                First day, for classes that haven&apos;t started
              </span>
            )}
          </div>
        </div>
        <div className={styles.weekGrid}>
          <div className={styles.weekHours}>
            <span style={{ top: "0px" }}>6 AM</span>
            <span style={{ top: "72px" }}>8 AM</span>
            <span style={{ top: "144px" }}>10 AM</span>
            <span style={{ top: "216px" }}>12 PM</span>
            <span style={{ top: "288px" }}>2 PM</span>
            <span style={{ top: "360px" }}>4 PM</span>
            <span style={{ top: "432px" }}>6 PM</span>
          </div>
          {WEEKDAYS.map(day => {
            const availBlocks = getAvailabilityBlocks(day);
            const classes = getClassesForDay(day);
            const hasAvail = availBlocks.length > 0;
            // Format availability time for day header
            const availTimeLabel = hasAvail
              ? availBlocks.map(b => b.label).join(" · ")
              : null;

            return (
              <div key={day} className={styles.weekCol}>
                <div className={styles.weekColHeader}>
                  <b>{day}</b>
                  {hasAvail ? (
                    <span className={styles.availTime}>{availTimeLabel}</span>
                  ) : (
                    <span className={styles.offLabel}>Off</span>
                  )}
                </div>
                <div className={styles.weekBody}>
                  {/* Availability blocks - no label inside anymore */}
                  {availBlocks.map((block, idx) => (
                    <div
                      key={`avail-${idx}`}
                      className={styles.availBlock}
                      style={{ top: `${block.top}px`, height: `${block.height}px` }}
                    />
                  ))}
                  {/* Class overlays */}
                  {classes.map((cls, idx) => {
                    const programClass = getProgramClass(cls.program);
                    const firstSessionDate = cls.firstSessionDate || cls.startDate;
                    const hasNotStarted = firstSessionDate && firstSessionDate > today;
                    return (
                      <div
                        key={`cls-${idx}`}
                        className={`${styles.classBlock} ${styles[programClass || "wellness"]} ${selectedClass?.classId === cls.classId ? styles.classBlockSelected : ""}`}
                        style={{ top: `${cls.top}px`, height: `${cls.height}px` }}
                        onClick={() => setSelectedClass(cls)}
                      >
                        {hasNotStarted && (
                          <div className={`${styles.startsTag} ${programClass === "softball" ? styles.softballTag : ""}`}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                              <rect x="3" y="5" width="18" height="16" rx="2"/>
                              <path d="M16 3v4M8 3v4M3 10h18"/>
                            </svg>
                            {new Date(firstSessionDate + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          </div>
                        )}
                        <b>{formatTimeRange(cls.startTime, cls.endTime)}</b>
                        <span className={styles.classBlockSchool}>{cls.schoolName}</span>
                        {cls.coInstructors && cls.coInstructors.length > 0 && (
                          <span className={styles.classBlockInis}>
                            {cls.coInstructors.slice(0, 3).map((co, i) => (
                              <i key={i}>{getInitial(co.name)}{getInitial((co.name || "").split(" ").pop())}</i>
                            ))}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <div className={styles.weekFooter}>
          <span>
            Availability last updated by {firstName} on {availability?.updated_at
              ? new Date(availability.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })
              : "unknown"}
          </span>
        </div>
      </div>

      {/* Upcoming Sessions Card */}
      <div className={styles.scheduleCard}>
        <div className={styles.scheduleCardHeader}>
          <h3>Upcoming</h3>
          <span className={styles.scheduleCardSub}>Every session, with subs and days off</span>
          <div className={styles.scheduleToggle}>
            <span
              className={!showFullTerm ? styles.active : ""}
              onClick={() => setShowFullTerm(false)}
            >
              3 weeks
            </span>
            <span
              className={showFullTerm ? styles.active : ""}
              onClick={() => setShowFullTerm(true)}
            >
              This term
            </span>
          </div>
        </div>

        {weeksToShow.map((weekKey, weekIdx) => {
          const weekSessions = sessionsByWeek.get(weekKey) || [];
          const weekLabel = getWeekLabel(weekKey, today);
          const weekRange = getWeekRange(weekKey);
          const weekInfo = getWeekInfo(weekSessions);
          const isCurrentWeek = weekLabel === "This week";

          // Group sessions by date for back-to-back detection
          const sessionsByDate = new Map();
          for (const s of weekSessions) {
            if (!sessionsByDate.has(s.date)) {
              sessionsByDate.set(s.date, []);
            }
            sessionsByDate.get(s.date).push(s);
          }

          // Check for period breaks to show before this week
          const firstSessionDate = weekSessions[0]?.date;
          const breaksToShow = (periodBreaks || []).filter(b =>
            b.beforeDate && firstSessionDate && b.beforeDate <= firstSessionDate &&
            (weekIdx === 0 || b.afterDate >= (sessionsByWeek.get(weeksToShow[weekIdx - 1])?.[0]?.date || ""))
          );

          return (
            <div key={weekKey}>
              {/* Show period breaks before this week */}
              {breaksToShow.map((brk, brkIdx) => (
                <div key={`brk-${brkIdx}`}>
                  {brk.type === "break" && (
                    <div className={styles.breakDivider}>
                      <span>{brk.breakName} · {brk.label}</span>
                    </div>
                  )}
                  {brk.type === "periodStart" && (
                    <div className={styles.periodStartBar}>
                      <b>{brk.title} starts</b>
                      <span>{brk.subtitle}</span>
                    </div>
                  )}
                </div>
              ))}

              <div className={styles.upcomingWeek}>
                <div className={`${styles.weekHeader} ${isCurrentWeek ? styles.current : ""}`}>
                  <b>{weekLabel}</b>
                  <span>{weekRange}</span>
                  <em className={styles.weekHeaderPill}>
                    {weekInfo.hours} hrs
                    {weekInfo.outDays.length > 0 && ` · out ${weekInfo.outDays.join(", ")}`}
                  </em>
                </div>
                <div className={styles.sessionRows}>
                  {weekSessions.map((session) => {
                  const dateObj = new Date(session.date + "T00:00:00");
                  const dayNum = dateObj.getDate();
                  const programClass = getProgramClass(session.program);
                  const dateSessions = sessionsByDate.get(session.date) || [];
                  const backToBack = getBackToBackInfo(session, dateSessions);

                  if (session.type === "off") {
                    return (
                      <div
                        key={session.id}
                        className={`${styles.sessionRowNew} ${styles.offRow}`}
                      >
                        <div className={styles.sessionDate}>
                          <span>{session.weekday}</span>
                          <b>{dayNum}</b>
                        </div>
                        <div className={styles.offDayText}>
                          <b>No class</b> · {session.schoolName} · {session.offReason || "Day off"}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={session.id}
                      className={`${styles.sessionRowNew} ${session.isOut ? styles.outRow : ""}`}
                      onClick={() => handleSessionClick(session)}
                      style={{ cursor: "pointer" }}
                    >
                      <div className={styles.sessionDate}>
                        <span>{session.weekday}</span>
                        <b>{dayNum}</b>
                      </div>
                      <div className={styles.sessionTime}>
                        <b>{formatTimeRange(session.startTime, session.endTime)}</b>
                        <span>{session.hours} hrs</span>
                      </div>
                      <div className={styles.sessionSchool}>
                        <b>{session.schoolName}</b>
                        <span className={`${styles.programPill} ${programClass ? styles[programClass] : ""}`}>
                          {getProgramLabel(session.program)}
                        </span>
                      </div>
                      <span className={styles.sessionTeam}>
                        {session.coInstructors && session.coInstructors.length > 0 && (
                          <>
                            <span className={styles.sessionAvatars}>
                              {session.coInstructors.slice(0, 3).map((co, i) => (
                                <span
                                  key={i}
                                  className={styles.sessionAvatar}
                                  style={{ background: getAvatarColor(co.name) }}
                                >
                                  {getInitial(co.name)}
                                </span>
                              ))}
                            </span>
                            <span className={styles.sessionNames}>
                              {session.coInstructors.map(c => c.shortName || getShortName(c.name)).join(", ")}
                            </span>
                          </>
                        )}
                      </span>
                      <div className={styles.sessionTags}>
                        {session.isOut && session.subName && (
                          <span className={`${styles.sessionTag} ${styles.out}`}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M17 1l4 4-4 4" />
                              <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                              <path d="M7 23l-4-4 4-4" />
                              <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                            </svg>
                            Out · {session.subName.split(" ")[0]} covering
                          </span>
                        )}
                        {session.isCovering && session.coveringFor && (
                          <span className={`${styles.sessionTag} ${styles.covering}`}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M17 1l4 4-4 4" />
                              <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                              <path d="M7 23l-4-4 4-4" />
                              <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                            </svg>
                            Covering for {session.coveringFor.split(" ")[0]}
                          </span>
                        )}
                        {backToBack && !session.isOut && (
                          <span className={`${styles.sessionTag} ${styles.backToBack}`}>
                            Back-to-back · {backToBack.gap} hr gap
                          </span>
                        )}
                      </div>
                      <span className={styles.sessionChevron}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M9 18l6-6-6-6" />
                        </svg>
                      </span>
                    </div>
                  );
                })}
                </div>
              </div>
            </div>
          );
        })}

        {!showFullTerm && remainingSessionCount > 0 && (
          <button
            type="button"
            className={styles.showMoreBtn}
            onClick={() => setShowFullTerm(true)}
          >
            Show the rest of the term ({remainingSessionCount} more sessions)
          </button>
        )}
      </div>

      {/* Attendance Card */}
      {attendanceData && (
        <div className={styles.attendanceCard}>
          <div className={styles.attendanceHeader}>
            <h3>Attendance</h3>
            <span className={styles.attendanceSub}>This school year</span>
            <div className={styles.attendanceNums}>
              <span><b>{attendanceData.stats?.totalDaysOut || 0}</b> days out</span>
              <span className={styles.ok}><b>{attendanceData.stats?.classesWithoutSub || 0}</b> left without a sub</span>
            </div>
            <button type="button" className={styles.markOutBtn}>Mark a day out</button>
          </div>
          {attendanceData.daysOut && attendanceData.daysOut.length > 0 && (
            <div className={styles.sessionRows}>
              {attendanceData.daysOut.slice(0, 3).map((day, idx) => {
                const dateObj = new Date(day.date + "T00:00:00");
                const dayNum = dateObj.getDate();
                const dayName = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][dateObj.getDay()];
                const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
                const monthName = months[dateObj.getMonth()];
                const noticeDays = day.noticeDays ?? null;

                return (
                  <div key={idx} className={styles.attendanceRow}>
                    <div className={styles.sessionDate}>
                      <span>{dayName}</span>
                      <b>{dayNum}</b>
                    </div>
                    <span className={styles.attendanceMonth}>{monthName} {dateObj.getFullYear()}</span>
                    <div className={styles.attendanceDetails}>
                      <b>{day.schoolName || "School"}</b>
                      <span>{day.time || ""} · {day.program || "Class"}</span>
                    </div>
                    <span className={styles.attendanceReason}>{day.reason || "Personal"}</span>
                    <span className={`${styles.attendanceNotice} ${noticeDays === 0 ? styles.warn : ""}`}>
                      {noticeDays === 0 ? "Same day" : noticeDays != null ? `${noticeDays} days notice` : ""}
                    </span>
                    <span className={styles.attendanceSub2}>
                      {day.coveredBy ? `${day.coveredBy} covered` : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <button
            type="button"
            className={styles.showMoreBtn}
            onClick={() => router.push(`/admin/attendance`)}
          >
            See all attendance (month by month, reasons)
          </button>
        </div>
      )}

      {/* Class History Card */}
      {classHistory && classHistory.terms && classHistory.terms.length > 0 && (
        <div className={styles.scheduleCard}>
          <div className={styles.historyHeader}>
            <div className={styles.historyTitleRow}>
              <h3>Class history</h3>
              <span className={styles.scheduleCardSub}>Classes {firstName} has finished</span>
            </div>
            <div className={styles.historySummary}>
              <span className={styles.historyPill}>
                <b>{classHistory.totalSessionsTaught}</b> sessions taught all time
              </span>
              <span className={styles.historyPill}>
                <b>{classHistory.totalHours} hrs</b> all time incl. covers
              </span>
              {classHistory.coversForOthers && classHistory.coversForOthers.length > 0 && (
                <span className={styles.historyPill}>
                  <b>{classHistory.coversForOthers.length}</b> covers for others
                </span>
              )}
            </div>
          </div>

          {/* Terms (show first term, or all if showOlderTerms) */}
          {(showOlderTerms ? classHistory.terms : classHistory.terms.slice(0, 1)).map((term, termIdx) => (
            <div key={termIdx} className={styles.historyTerm}>
              <div className={styles.historyTermHeader}>
                <b>{term.name}</b>
                <span>
                  {formatHistoryDateRange(term.startDate, term.endDate)} · {term.classes.length} {term.classes.length === 1 ? "class" : "classes"}
                </span>
              </div>
              <div className={styles.historyRows}>
                {term.classes.map((cls, clsIdx) => {
                  const programClass = getProgramClass(cls.program);
                  const progressPercent = cls.totalSessions > 0 ? Math.round((cls.sessionsTaught / cls.totalSessions) * 100) : 100;

                  return (
                    <div
                      key={clsIdx}
                      className={styles.historyRow}
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/admin/programs?class=${cls.classId}`);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          router.push(`/admin/programs?class=${cls.classId}`);
                        }
                      }}
                      style={{ cursor: "pointer" }}
                    >
                      <div className={styles.historySchool}>
                        <b title={cls.schoolName}>{cls.schoolName}</b>
                        <span className={`${styles.programPill} ${styles[programClass || "wellness"]}`}>
                          {getProgramLabel(cls.program)}
                        </span>
                      </div>
                      <div className={styles.historyDays}>
                        <b>{cls.daysDisplay}</b>
                        <span>{cls.time}</span>
                      </div>
                      <div className={styles.historyDateRange}>
                        {formatHistoryDateRange(cls.startDate, cls.endDate)}
                      </div>
                      <div className={styles.historyProgress}>
                        <div className={styles.historyProgressText}>
                          <b>{cls.sessionsTaught} of {cls.totalSessions}</b> taught
                        </div>
                        <div className={styles.historyProgressBar}>
                          <i style={{ width: `${progressPercent}%` }} />
                        </div>
                        {cls.sessionsOut > 0 && (
                          <span className={styles.historyOutNote}>
                            Out {cls.sessionsOut}{cls.coveredBy && ` · ${cls.coveredBy} covered`}
                          </span>
                        )}
                      </div>
                      <span className={styles.sessionTeam}>
                        {cls.coInstructors && cls.coInstructors.length > 0 && (
                          <>
                            <span className={styles.sessionAvatars}>
                              {cls.coInstructors.slice(0, 3).map((co, i) => (
                                <span
                                  key={i}
                                  className={styles.sessionAvatar}
                                  style={{ background: getAvatarColor(co.name) }}
                                >
                                  {getInitial(co.name)}
                                </span>
                              ))}
                            </span>
                            <span className={styles.sessionNames}>
                              {cls.coInstructors.map(c => c.shortName || getShortName(c.name)).join(", ")}
                            </span>
                          </>
                        )}
                      </span>
                      <span className={styles.sessionChevron}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M9 18l6-6-6-6" />
                        </svg>
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Covers for others (only in first/most recent term) */}
              {termIdx === 0 && classHistory.coversForOthers && classHistory.coversForOthers.length > 0 && (
                <div className={styles.historyCovers}>
                  <b>COVERED FOR OTHERS</b>
                  {classHistory.coversForOthers.map((cover, coverIdx) => (
                    <span key={coverIdx} className={styles.historyCoverPill}>
                      {cover.dateDisplay} · {cover.schoolName} · for {cover.forName}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}

          {/* Show/Hide older terms button */}
          {classHistory.terms.length > 1 && (
            <button
              type="button"
              className={styles.showMoreBtn}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setShowOlderTerms(!showOlderTerms);
              }}
            >
              {showOlderTerms ? "Hide older terms" : "Show older terms"}
            </button>
          )}
        </div>
      )}

      {/* Edit Availability Popup */}
      <EditAvailabilityPopup
        open={showAvailabilityPopup}
        onClose={() => setShowAvailabilityPopup(false)}
        profileId={profileId}
        availability={availability}
        onSaved={() => {
          showToast({ message: "Availability saved", type: "success" });
          router.refresh();
        }}
      />

      {/* Class Details Popup */}
      {selectedClass && (
        <div
          className={styles.classPopupOverlay}
          onClick={() => setSelectedClass(null)}
          onKeyDown={(e) => { if (e.key === "Escape") setSelectedClass(null); }}
        >
          <div className={styles.classPopup} onClick={(e) => e.stopPropagation()}>
            <div className={styles.classPopupHeader}>
              <div>
                <span className={`${styles.popupProgramPill} ${styles[getProgramClass(selectedClass.program) || "wellness"]}`}>
                  {getProgramLabel(selectedClass.program)}
                </span>
                <h2>{selectedClass.schoolName}</h2>
                {selectedClass.schoolAddress && (
                  <div className={styles.popupAddress}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/>
                      <circle cx="12" cy="10" r="2.5"/>
                    </svg>
                    {selectedClass.schoolAddress}
                  </div>
                )}
              </div>
              <button type="button" className={styles.popupCloseBtn} onClick={() => setSelectedClass(null)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                  <path d="M6 6l12 12M18 6L6 18"/>
                </svg>
              </button>
            </div>
            <div className={styles.classPopupBody}>
              {/* Starts box - if hasn't started */}
              {selectedClass.firstSessionDate && selectedClass.firstSessionDate > today && (
                <div className={styles.popupStartsBox}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                    <rect x="3" y="5" width="18" height="16" rx="2"/>
                    <path d="M16 3v4M8 3v4M3 10h18"/>
                  </svg>
                  <div>
                    <b>Starts {new Date(selectedClass.firstSessionDate + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</b>
                    <span>{firstName}&apos;s first session. Runs {selectedClass.classStartDate ? new Date(selectedClass.classStartDate + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""} to {selectedClass.classEndDate ? new Date(selectedClass.classEndDate + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""}.</span>
                  </div>
                </div>
              )}
              {/* Info rows */}
              <div className={styles.popupRow}>
                <span className={styles.popupLabel}>{firstName} teaches</span>
                <b>{selectedClass.weekdaysDisplay || selectedClass.weekday} · {formatTimeRange(selectedClass.startTime, selectedClass.endTime)}</b>
              </div>
              {selectedClass.classMeets && (
                <div className={styles.popupRow}>
                  <span className={styles.popupLabel}>Class meets</span>
                  <b>{selectedClass.classMeets}</b>
                </div>
              )}
              {selectedClass.sessionCount && (
                <div className={styles.popupRow}>
                  <span className={styles.popupLabel}>{firstName === "they" ? "Their" : (firstName.endsWith("s") ? `${firstName}'` : `${firstName}'s`)} sessions</span>
                  <b>{selectedClass.sessionCount} · {selectedClass.sessionRange}</b>
                </div>
              )}
              {/* Coaches by day */}
              {selectedClass.coachesByDay && Object.entries(selectedClass.coachesByDay).map(([day, coaches]) => (
                <div key={day} className={styles.popupRow}>
                  <span className={styles.popupLabel}>Coaches on {day}</span>
                  <div className={styles.popupCoaches}>
                    {coaches.map((coach, i) => (
                      <span key={i} className={styles.popupCoach}>
                        <i style={{ background: getAvatarColor(coach.name) }}>{getInitial(coach.name)}{getInitial((coach.name || "").split(" ").pop())}</i>
                        {coach.name}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className={styles.classPopupFooter}>
              <button type="button" className={styles.popupCloseText} onClick={() => setSelectedClass(null)}>Close</button>
              <button
                type="button"
                className={styles.popupOpenBtn}
                onClick={() => {
                  router.push(`/admin/programs?class=${selectedClass.classId}`);
                  setSelectedClass(null);
                }}
              >
                Open in Programs
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
