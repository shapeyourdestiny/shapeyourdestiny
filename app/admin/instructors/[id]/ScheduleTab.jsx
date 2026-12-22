"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import styles from "./InstructorDetail.module.css";
import { isSportsProgram } from "@/lib/programs";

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

const CALENDAR_APPS = {
  apple: "Apple Calendar",
  google: "Google",
  outlook: "Outlook",
  other: "other app",
};

function getAvatarColor(name) {
  const hash = (name || "").split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function getInitial(name) {
  return (name || "?").charAt(0).toUpperCase();
}

function formatTimeRange(startTime, endTime) {
  if (!startTime) return "";
  const formatTime = (t) => {
    if (!t) return "";
    // Parse time like "3:00pm" or "12:00 PM"
    const match = t.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
    if (!match) return t;
    let hour = parseInt(match[1], 10);
    const min = match[2];
    const meridiem = (match[3] || "").toUpperCase();
    if (meridiem === "PM" && hour < 12) hour += 12;
    if (meridiem === "AM" && hour === 12) hour = 0;
    const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
    const displayMeridiem = hour >= 12 ? "PM" : "AM";
    return `${displayHour}:${min} ${displayMeridiem}`;
  };
  const start = formatTime(startTime);
  const end = formatTime(endTime);
  if (!end) return start;
  // Remove duplicate meridiem
  const startParts = start.split(" ");
  const endParts = end.split(" ");
  if (startParts[1] === endParts[1]) {
    return `${startParts[0]} to ${end}`;
  }
  return `${start} to ${end}`;
}

function formatTermDates(start, end) {
  if (!start || !end) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const startDate = new Date(start + "T00:00:00");
  const endDate = new Date(end + "T00:00:00");
  return `${months[startDate.getMonth()]} ${startDate.getDate()} to ${months[endDate.getMonth()]} ${endDate.getDate()}`;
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

export default function ScheduleTab({ scheduleData, calendarSyncStatus, instructorName }) {
  const router = useRouter();
  const [showFullTerm, setShowFullTerm] = useState(false);
  const [showOlderTerms, setShowOlderTerms] = useState(false);
  const [expandedPeriods, setExpandedPeriods] = useState([]);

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

  const { stats, weeklyPattern, schedulePeriods, periodBreaks, sessions, conflicts, classHistory } = scheduleData || {};
  const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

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

      {/* Stats Row */}
      <div className={styles.scheduleStats}>
        <div className={styles.scheduleStat}>
          <b>{stats.classesPerWeek}</b>
          <span>classes a week</span>
        </div>
        <div className={styles.scheduleStat}>
          <b>{stats.hoursPerWeek} hrs</b>
          <span>a week</span>
        </div>
        <div className={styles.scheduleStat}>
          <b>{stats.schoolCount}</b>
          <span>schools</span>
        </div>
        <div className={styles.scheduleStat}>
          <b>{formatTermDates(stats.termStart, stats.termEnd)}</b>
          <span>{stats.termLabel || "current term"}</span>
        </div>
        <div className={`${styles.scheduleStat} ${styles.scheduleStatCal}`}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          <span>
            Calendar sync{" "}
            <b>{calendarSyncStatus?.enabled ? "on" : "off"}</b>
            {calendarSyncStatus?.enabled && calendarSyncStatus?.calendar_app && (
              <> · {CALENDAR_APPS[calendarSyncStatus.calendar_app] || calendarSyncStatus.calendar_app}</>
            )}
          </span>
        </div>
      </div>

      {/* Weekly Pattern Card */}
      <div className={styles.scheduleCard}>
        <div className={styles.scheduleCardHeader}>
          <h3>Weekly pattern</h3>
          <span className={styles.scheduleCardSub}>What {firstName} teaches, by schedule period</span>
        </div>

        {/* Schedule Periods */}
        {schedulePeriods && schedulePeriods.length > 0 ? (
          schedulePeriods.map((period, periodIdx) => {
            // Skip collapsed periods (render them as collapsed rows)
            if (period.collapsed && !expandedPeriods.includes(periodIdx)) {
              return (
                <div
                  key={periodIdx}
                  className={styles.collapsedPeriod}
                  onClick={() => setExpandedPeriods([...expandedPeriods, periodIdx])}
                >
                  <span className={styles.collapsedDot} />
                  <b>{period.title}</b>
                  <span className={styles.collapsedInfo}>
                    {period.classCount} {period.classCount === 1 ? "class" : "classes"} · {period.schools?.join(", ")}
                  </span>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </div>
              );
            }

            const isNow = period.type === "now";
            const pattern = period.pattern || {};

            return (
              <div key={periodIdx} className={`${styles.periodSection} ${isNow ? styles.periodNow : styles.periodUpcoming}`}>
                <div className={styles.periodHeader}>
                  <span className={styles.periodDot} />
                  <b>{period.title}</b>
                  <span className={styles.periodRange}>
                    {period.periodName ? `${period.periodName} · ` : ""}{period.dateRange}
                  </span>
                  <em className={styles.periodHours}>{period.hoursLabel}</em>
                  {period.tag && (
                    <span className={`${styles.periodTag} ${isNow ? styles.periodTagNow : styles.periodTagUpcoming}`}>
                      {period.tag}
                    </span>
                  )}
                </div>
                {period.contextLine && (
                  <div className={styles.periodContext}>{period.contextLine}</div>
                )}
                <div className={styles.weeklyPattern}>
                  {WEEKDAYS.map((day) => {
                    const dayClasses = pattern[day] || [];
                    const dayHours = dayClasses.reduce((sum, c) => sum + (c.hours || 0), 0);
                    const isFree = dayClasses.length === 0;

                    // For Now period, use real dates; for Upcoming, use weekday names
                    const dayLabel = isNow && period.weekDates?.[day]
                      ? `${day} ${new Date(period.weekDates[day] + "T00:00:00").getDate()}`
                      : day;

                    // Check if this day's sessions are "done" (past sessions in Now)
                    const dayDate = period.weekDates?.[day];
                    const isDone = isNow && dayDate && dayDate < today;
                    const isLastSession = isNow && dayDate && dayDate === period.lastSessionDate;

                    return (
                      <div key={day} className={`${styles.patternCol} ${isFree ? styles.patternColOff : ""}`}>
                        <div className={styles.patternDayHeader}>
                          <b>{dayLabel}</b>
                          <span>{dayHours > 0 ? `${dayHours} hrs` : ""}</span>
                        </div>
                        {isFree ? (
                          <div className={styles.patternFree}>Free</div>
                        ) : (
                          dayClasses.map((cls, idx) => {
                            const programClass = getProgramClass(cls.program);
                            return (
                              <div
                                key={idx}
                                className={`${styles.patternClass} ${programClass ? styles[programClass] : styles.wellness} ${isDone ? styles.patternPast : ""}`}
                              >
                                <span className={styles.patternClassProgram}>
                                  {getProgramLabel(cls.program)}
                                </span>
                                <b>{formatTimeRange(cls.startTime, cls.endTime)}</b>
                                <span className={styles.patternClassName}>{cls.schoolName}</span>
                                {cls.coInstructors && cls.coInstructors.length > 0 && (
                                  <span className={styles.patternClassWith}>
                                    with {cls.coInstructors.map(c => c.shortName || getShortName(c.name)).join(", ")}
                                  </span>
                                )}
                                {isDone && <span className={styles.patternNote}>Done</span>}
                                {isLastSession && !isDone && <span className={`${styles.patternNote} ${styles.patternNoteLast}`}>Last session</span>}
                              </div>
                            );
                          })
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        ) : (
          // Fallback: use legacy weeklyPattern if no schedule periods
          <div className={styles.weeklyPattern}>
            {WEEKDAYS.map((day) => {
              const dayClasses = weeklyPattern[day] || [];
              const dayHours = dayClasses.reduce((sum, c) => sum + (c.hours || 0), 0);
              const isFree = dayClasses.length === 0;

              return (
                <div key={day} className={`${styles.patternCol} ${isFree ? styles.patternColOff : ""}`}>
                  <div className={styles.patternDayHeader}>
                    <b>{day}</b>
                    <span>{dayHours > 0 ? `${dayHours} hrs` : ""}</span>
                  </div>
                  {isFree ? (
                    <div className={styles.patternFree}>Free</div>
                  ) : (
                    dayClasses.map((cls, idx) => {
                      const programClass = getProgramClass(cls.program);
                      return (
                        <div
                          key={idx}
                          className={`${styles.patternClass} ${programClass ? styles[programClass] : styles.wellness}`}
                        >
                          <span className={styles.patternClassProgram}>
                            {getProgramLabel(cls.program)}
                          </span>
                          <b>{formatTimeRange(cls.startTime, cls.endTime)}</b>
                          <span className={styles.patternClassName}>{cls.schoolName}</span>
                          {cls.coInstructors && cls.coInstructors.length > 0 && (
                            <span className={styles.patternClassWith}>
                              with {cls.coInstructors.map(c => c.shortName || getShortName(c.name)).join(", ")}
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        )}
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
                <b>{classHistory.totalSessionsTaught}</b> sessions taught
              </span>
              <span className={styles.historyPill}>
                <b>{classHistory.totalHours} hrs</b> incl. covers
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
                      onClick={() => router.push(`/admin/programs?class=${cls.classId}`)}
                      style={{ cursor: "pointer" }}
                    >
                      <div className={styles.historySchool}>
                        <b>{cls.schoolName}</b>
                        <span className={`${styles.programPill} ${programClass ? styles[programClass] : ""}`}>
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

          {/* Show older terms button */}
          {!showOlderTerms && classHistory.terms.length > 1 && (
            <button
              type="button"
              className={styles.showMoreBtn}
              onClick={() => setShowOlderTerms(true)}
            >
              Show older terms
            </button>
          )}
        </div>
      )}
    </div>
  );
}
