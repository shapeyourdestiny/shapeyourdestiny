"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import styles from "./InstructorSchedule.module.css";
import ClassDetailsSheet from "./ClassDetailsSheet";
import { getDirectionsUrl } from "@/lib/maps";
import { programLabel, programColor } from "@/lib/programs";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Format a date string for display.
 * Returns "Today", "Tomorrow", or "Thu, Oct 22"
 */
function formatSessionDate(dateStr) {
  const sessionDate = new Date(dateStr + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const sessionDay = new Date(sessionDate);
  sessionDay.setHours(0, 0, 0, 0);

  if (sessionDay.getTime() === today.getTime()) {
    return "Today";
  }
  if (sessionDay.getTime() === tomorrow.getTime()) {
    return "Tomorrow";
  }

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dayName = dayNames[sessionDate.getDay()];
  const month = SHORT_MONTHS[sessionDate.getMonth()];
  return `${dayName}, ${month} ${sessionDate.getDate()}`;
}

/**
 * Format time for display (e.g., "3:00 pm")
 */
function formatTime(timeStr) {
  if (!timeStr) return "";
  // Assume timeStr is like "15:00" or "3:00 PM"
  const parts = timeStr.match(/(\d+):(\d+)\s*(AM|PM)?/i);
  if (!parts) return timeStr;

  let hours = parseInt(parts[1], 10);
  const minutes = parts[2];
  const ampm = parts[3];

  if (ampm) {
    // Already has AM/PM
    return `${hours}:${minutes} ${ampm.toLowerCase()}`;
  }

  // Convert 24h to 12h
  const suffix = hours >= 12 ? "pm" : "am";
  if (hours > 12) hours -= 12;
  if (hours === 0) hours = 12;

  return `${hours}:${minutes} ${suffix}`;
}

/**
 * Format date range display (e.g., "Sep 15 – Nov 19")
 */
function formatDateRange(startDate, endDate) {
  if (!startDate) return "";

  const start = new Date(startDate + "T00:00:00");
  const startMonth = SHORT_MONTHS[start.getMonth()];
  const startStr = `${startMonth} ${start.getDate()}`;

  if (!endDate) {
    return `Started ${startStr} · ongoing`;
  }

  const end = new Date(endDate + "T00:00:00");
  const endMonth = SHORT_MONTHS[end.getMonth()];
  const endStr = `${endMonth} ${end.getDate()}`;

  return `${startStr} – ${endStr}`;
}

/**
 * Format next day off note (e.g., "No class Thu, Nov 12 (Veterans Day)")
 */
function formatDayOffNote(nextDayOff) {
  if (!nextDayOff) return null;

  const start = new Date(nextDayOff.startDate + "T00:00:00");
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  if (nextDayOff.startDate === nextDayOff.endDate) {
    // Single day
    const dayName = dayNames[start.getDay()];
    const month = SHORT_MONTHS[start.getMonth()];
    return `No class ${dayName}, ${month} ${start.getDate()} (${nextDayOff.reason})`;
  }

  // Range
  const end = new Date(nextDayOff.endDate + "T00:00:00");
  const startMonth = SHORT_MONTHS[start.getMonth()];
  const endMonth = SHORT_MONTHS[end.getMonth()];

  const startStr = `${startMonth} ${start.getDate()}`;
  const endStr = `${endMonth} ${end.getDate()}`;

  return `No class ${startStr} – ${endStr} (${nextDayOff.reason})`;
}

// Check localStorage outside component to avoid effect
function getInitialPromoVisible() {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem("calendarPromoDismissed") !== "true";
  } catch {
    return true;
  }
}

/**
 * Get today's date in YYYY-MM-DD format
 */
function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function InstructorSchedule({ nextSession, classes, calendarEnabled, pendingReviews = [], availability = null }) {
  const [selectedClass, setSelectedClass] = useState(null);
  const [promoVisible, setPromoVisible] = useState(getInitialPromoVisible);
  const [availabilityNudgeDismissed, setAvailabilityNudgeDismissed] = useState(false);
  const hasClasses = classes && classes.length > 0;
  const today = getTodayStr();

  // Check if availability is stale (older than 90 days)
  const updatedAt = availability?.updated_at;
  const availabilityStale = useMemo(() => {
    if (!updatedAt) return false;
    const now = new Date();
    const updated = new Date(updatedAt);
    const diffMs = now.getTime() - updated.getTime();
    return diffMs > 90 * 24 * 60 * 60 * 1000;
  }, [updatedAt]);

  // Show availability prompt when no availability is set
  const hasAvailability = availability && Object.keys(availability.hours || {}).length > 0;

  // Check if there are pending semester reviews
  const hasPendingReviews = pendingReviews.length > 0;
  const pendingReviewClassIds = new Set(pendingReviews.map((r) => r.class_id));

  const handleDismissPromo = (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      localStorage.setItem("calendarPromoDismissed", "true");
    } catch {
      // localStorage not available
    }
    setPromoVisible(false);
  };

  // Show promo if: not enabled, has classes, visible (not dismissed)
  const showCalendarPromo = !calendarEnabled && hasClasses && promoVisible;

  // Find the most recent end date among all classes (for empty state)
  const mostRecentEndDate = classes.reduce((latest, cls) => {
    if (cls.endDate && (!latest || cls.endDate > latest)) {
      return cls.endDate;
    }
    return latest;
  }, null);

  const handleClassClick = (cls) => {
    setSelectedClass(cls);
  };

  const handleDirectionsClick = (e) => {
    e.stopPropagation();
  };

  return (
    <div className={styles.schedule}>
      {/* Semester Review Banner */}
      {hasPendingReviews && (
        <Link href={`/instructor/review/${pendingReviews[0].id}`} className={styles.reviewBanner}>
          <div className={styles.reviewBannerIcon}>
            <svg viewBox="0 0 24 24" fill="currentColor">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </div>
          <div className={styles.reviewBannerText}>
            <span className={styles.reviewBannerTitle}>
              {pendingReviews.length === 1
                ? `${pendingReviews[0].school_name} is a wrap!`
                : `${pendingReviews.length} semester reviews waiting`}
            </span>
            <span className={styles.reviewBannerSub}>Complete your semester review</span>
          </div>
          <svg className={styles.reviewBannerChevron} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>
      )}

      {/* Next Class Card */}
      {nextSession ? (
        <div className={`${styles.nextCard} ${nextSession.isCovering ? styles.coveringCard : ""}`}>
          <div className={styles.nextHeader}>
            <span className={styles.nextLabel}>Next class</span>
            <span
              className={styles.nextProgram}
              data-program={nextSession.program}
            >
              {programLabel(nextSession.program)}
            </span>
          </div>

          {nextSession.isCovering && nextSession.coveringFor && (
            <div className={styles.coveringBadge}>
              Covering for {nextSession.coveringFor.name?.split(" ")[0]}
            </div>
          )}

          <div className={styles.nextDateTime}>
            {formatSessionDate(nextSession.date)}, {formatTime(nextSession.time)}
          </div>

          <div className={styles.nextSchool}>{nextSession.school.name}</div>

          {nextSession.school.address && (
            <div className={styles.nextAddress}>{nextSession.school.address}</div>
          )}

          {nextSession.coInstructors?.length > 0 && (
            <div className={styles.nextCoTeacher}>
              Teaching with {nextSession.coInstructors.map((i) => i.name).join(", ")}
            </div>
          )}

          <div className={styles.nextActions}>
            {nextSession.school.address && (
              <a
                href={getDirectionsUrl(nextSession.school.address)}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.directionsBtn}
                aria-label={`Directions to ${nextSession.school.name}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="3 11 22 2 13 21 11 13 3 11" />
                </svg>
                Directions
              </a>
            )}
          </div>
        </div>
      ) : hasClasses ? (
        /* Has classes but no upcoming sessions */
        <div className={styles.emptyNextCard}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          <p>No upcoming classes</p>
          {mostRecentEndDate && (
            <span>
              Last class ended {formatDateRange(mostRecentEndDate, null).replace("Started ", "").replace(" · ongoing", "")}
            </span>
          )}
        </div>
      ) : null}

      {/* Calendar Sync Promo - under next class card */}
      {showCalendarPromo && (
        <Link href="/instructor/profile" className={styles.calendarPromo}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          <span>Put your classes in your calendar</span>
          <svg className={styles.calendarPromoChevron} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 18l6-6-6-6" />
          </svg>
          <button
            type="button"
            className={styles.calendarPromoDismiss}
            onClick={handleDismissPromo}
            aria-label="Dismiss"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </Link>
      )}

      {/* Availability Prompt Card - when no availability set */}
      {!hasAvailability && (
        <Link href="/instructor/availability" className={styles.availabilityPromo}>
          <div className={styles.availabilityPromoIcon}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <div className={styles.availabilityPromoText}>
            <span className={styles.availabilityPromoTitle}>Tell us when you can teach</span>
            <span className={styles.availabilityPromoSub}>Set your weekly availability</span>
          </div>
          <svg className={styles.availabilityPromoChevron} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>
      )}

      {/* Availability Nudge Banner - when availability is older than 90 days */}
      {hasAvailability && availabilityStale && !availabilityNudgeDismissed && (
        <div className={styles.availabilityNudge}>
          <div className={styles.nudgeContent}>
            <span className={styles.nudgeText}>Is your availability still correct?</span>
          </div>
          <div className={styles.nudgeActions}>
            <Link href="/instructor/availability" className={styles.nudgeUpdateBtn}>
              Update
            </Link>
            <button
              type="button"
              className={styles.nudgeConfirmBtn}
              onClick={() => setAvailabilityNudgeDismissed(true)}
            >
              Yes, still right
            </button>
          </div>
        </div>
      )}

      {/* My Classes Section */}
      <div className={styles.classesSection}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionTitle}>My classes</span>
          {hasClasses && (
            <span className={styles.sectionCount}>{classes.length}</span>
          )}
        </div>

        {/* Past Classes Link */}
        <Link href="/instructor/past" className={styles.pastClassesLink}>
          Past classes
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>

        {hasClasses ? (
          <div className={styles.classesList}>
            {classes.map((cls) => {
              // Check if this is the final class day
              const isFinalClassToday = cls.endDate === today;
              // Check if this class has a pending review
              const hasPendingReview = pendingReviewClassIds.has(cls.id);

              return (
                <button
                  key={cls.id}
                  type="button"
                  className={styles.classCard}
                  onClick={() => handleClassClick(cls)}
                  aria-label={`${cls.school.name}, ${programLabel(cls.program)}, details`}
                >
                  {/* Last class of semester badge */}
                  {isFinalClassToday && (
                    <div className={styles.lastClassBadge}>
                      <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                      </svg>
                      Last class of the semester
                    </div>
                  )}

                  <div className={styles.classHeader}>
                    <span
                      className={styles.classProgram}
                      data-program={cls.program}
                    >
                      {programLabel(cls.program)}
                    </span>
                    {cls.school.address && (
                      <a
                        href={getDirectionsUrl(cls.school.address)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.classDirections}
                        aria-label={`Directions to ${cls.school.name}`}
                        onClick={handleDirectionsClick}
                      >
                        Directions
                      </a>
                    )}
                  </div>

                  <div className={styles.classSchool}>{cls.school.name}</div>

                  <div className={styles.classSchedule}>
                    {cls.daysDisplay} · {cls.timesVary ? cls.timeDisplay : formatTime(cls.time)}
                    {cls.timesVary && (
                      <span className={styles.timesVaryNote}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="12" height="12">
                          <circle cx="12" cy="12" r="10" />
                          <polyline points="12 6 12 12 16 14" />
                        </svg>
                      </span>
                    )}
                  </div>

                  <div className={styles.classDates}>
                    {formatDateRange(cls.startDate, cls.endDate)}
                  </div>

                  {cls.coInstructors?.length > 0 && (
                    <div className={styles.classCoTeacher}>
                      With {cls.coInstructors.map((i) => i.name).join(", ")}
                    </div>
                  )}

                  {/* Progress bar for classes with target sessions */}
                  {cls.totalSessions && cls.sessionsDone !== undefined && (
                    <div className={styles.progressSection}>
                      <div className={styles.progressBar}>
                        <div
                          className={styles.progressFill}
                          style={{
                            width: `${Math.min(100, (cls.sessionsDone / cls.totalSessions) * 100)}%`,
                          }}
                        />
                      </div>
                      <div className={styles.progressText}>
                        {cls.sessionsDone} of {cls.totalSessions} sessions done · {cls.totalSessions - cls.sessionsDone} to go
                      </div>
                    </div>
                  )}

                  {/* Next day off note */}
                  {cls.nextDayOff && (
                    <div className={styles.dayOffNote}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="4" width="18" height="18" rx="2" />
                        <path d="M16 2v4M8 2v4M3 10h18" />
                      </svg>
                      {formatDayOffNote(cls.nextDayOff)}
                    </div>
                  )}

                  {/* Semester review note */}
                  {hasPendingReview && !isFinalClassToday && (
                    <div className={styles.reviewNote}>
                      <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                      </svg>
                      Semester review due
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className={styles.emptyClassesCard}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
            <p>No classes yet</p>
            <span>Your classes will show here once you&apos;re assigned.</span>
          </div>
        )}
      </div>

      {/* Class Details Sheet */}
      {selectedClass && (
        <ClassDetailsSheet
          classData={selectedClass}
          onClose={() => setSelectedClass(null)}
        />
      )}
    </div>
  );
}
