"use client";

import { useMemo } from "react";
import Image from "next/image";
import styles from "./SchedulingBoard.module.css";
import { DAY_START, DAY_END, timeToMinutes } from "@/lib/availability/blocks";
import { fitsClass } from "@/lib/availability/match";
import { checkConflicts } from "@/lib/availability/conflicts";
import { buildExistingAssignments, calculateWeeklyLoad } from "@/lib/availability/plan";
import { parseTimeToMinutes, getTimeForDay, getEndTimeForDay } from "@/lib/schedule/class-times";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

const AVATAR_COLORS = [
  "#3E8FA0",
  "#6FCB55",
  "#3FC0E8",
  "#2B4FA3",
  "#2C6E7D",
  "#1F3F91",
];

function getAvatarColor(name) {
  const hash = name.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function getInitials(name) {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

// Timeline scale constants
const TIMELINE_START = DAY_START; // 6:45 AM = 405 minutes
const TIMELINE_END = DAY_END; // 5:30 PM = 1050 minutes
const TIMELINE_WIDTH = TIMELINE_END - TIMELINE_START; // 645 minutes

// Tick marks at 8, 12, 4
const TICK_MARKS = [
  { minutes: 480, label: "8" },
  { minutes: 720, label: "12" },
  { minutes: 960, label: "4" },
];

function getLeftPercent(minutes) {
  return ((minutes - TIMELINE_START) / TIMELINE_WIDTH) * 100;
}

function getWidthPercent(startMin, endMin) {
  return ((endMin - startMin) / TIMELINE_WIDTH) * 100;
}

/**
 * Calculate class time segment for the timeline
 */
function getClassSegment(classRow, day) {
  const startTime = getTimeForDay(classRow, day) || classRow.time;
  const endTime = getEndTimeForDay(classRow, day) || classRow.end_time;

  if (!startTime) return null;

  const startMin = parseTimeToMinutes(startTime);
  const endMin = endTime ? parseTimeToMinutes(endTime) : startMin + 60;

  if (startMin == null) return null;

  const clampedStart = Math.max(startMin, TIMELINE_START);
  const clampedEnd = Math.min(endMin, TIMELINE_END);

  if (clampedEnd <= clampedStart) return null;

  return {
    left: getLeftPercent(clampedStart),
    width: getWidthPercent(clampedStart, clampedEnd),
    startMin: clampedStart,
    endMin: clampedEnd,
  };
}

/**
 * Get availability segments for the timeline
 */
function getAvailabilitySegments(hours, day) {
  if (!hours || !hours[day]) return [];

  return hours[day]
    .map((range) => {
      const start = timeToMinutes(range.start);
      const end = timeToMinutes(range.end);
      if (start == null || end == null) return null;

      const clampedStart = Math.max(start, TIMELINE_START);
      const clampedEnd = Math.min(end, TIMELINE_END);

      if (clampedEnd <= clampedStart) return null;

      return {
        left: getLeftPercent(clampedStart),
        width: getWidthPercent(clampedStart, clampedEnd),
      };
    })
    .filter(Boolean);
}

/**
 * Check if a class is currently active (not ended)
 */
function isClassActive(cls) {
  if (!cls.end_date) return true; // No end date = ongoing
  const today = new Date().toISOString().split('T')[0];
  return cls.end_date >= today;
}

/**
 * Get teaching segments for the timeline (existing assignments)
 */
function getTeachingSegments(instructorId, allClasses, day) {
  const segments = [];

  for (const cls of allClasses) {
    // Skip classes that have ended
    if (!isClassActive(cls)) continue;

    const isAssigned = cls.assignments?.some(
      (a) => a.profile?.id === instructorId
    );

    if (!isAssigned || !cls.days?.includes(day)) continue;

    const segment = getClassSegment(cls, day);
    if (segment) {
      segments.push({
        ...segment,
        classId: cls.id,
        schoolName: cls.schoolName || "Class",
      });
    }
  }

  return segments;
}

/**
 * Get draft segments for the timeline
 */
function getDraftSegments(instructorId, drafts, classMap, day) {
  const segments = [];

  for (const draft of drafts) {
    if (draft.profile_id !== instructorId) continue;

    const cls = classMap[draft.class_id];
    if (!cls || !cls.days?.includes(day)) continue;

    const segment = getClassSegment(cls, day);
    if (segment) {
      segments.push({
        ...segment,
        classId: cls.id,
        schoolName: cls.schoolName || "Class",
        isDraft: true,
      });
    }
  }

  return segments;
}

function formatTime(timeStr) {
  if (!timeStr) return "";
  const match = timeStr.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (!match) return timeStr;

  let hours = parseInt(match[1], 10);
  const mins = match[2];
  const ampm = match[3]?.toLowerCase() || "";

  if (!ampm) {
    if (hours >= 12) {
      return `${hours === 12 ? 12 : hours - 12}:${mins} PM`;
    }
    return `${hours === 0 ? 12 : hours}:${mins} AM`;
  }

  return `${hours}:${mins} ${ampm.toUpperCase()}`;
}

export default function SchedulingBoard({
  instructors = [],
  availabilityMap = {},
  assignmentCounts = {},
  allClasses = [],
  selectedClass = null,
  drafts = [],
  onAddToDraft,
  onClearSelection,
}) {
  // Build class map for quick lookup
  const classMap = useMemo(() => {
    const map = {};
    for (const cls of allClasses) {
      map[cls.id] = cls;
    }
    return map;
  }, [allClasses]);

  // Get selected class days (which columns to highlight)
  const selectedDays = selectedClass?.days || [];

  // Group instructors by fit status
  const groups = useMemo(() => {
    const fits = [];
    const partlyFits = [];
    const hasConflict = [];
    const notFree = [];
    const notSet = [];

    for (const instructor of instructors) {
      const availability = availabilityMap[instructor.id];
      const hasHours = availability?.hours && Object.keys(availability.hours).length > 0;

      if (!hasHours) {
        notSet.push({ instructor, reason: "Hours not set", badge: "notSet" });
        continue;
      }

      if (!selectedClass) {
        // No class selected - just show everyone with availability
        fits.push({ instructor, reason: null, badge: null });
        continue;
      }

      // Check fit status
      const fitResult = fitsClass(availability, selectedClass);

      if (fitResult.status === "unknown") {
        notSet.push({ instructor, reason: "Hours not set", badge: "notSet" });
        continue;
      }

      if (fitResult.status === "none") {
        notFree.push({ instructor, reason: fitResult.message, badge: "notFree" });
        continue;
      }

      // Check for conflicts
      const existingAssignments = buildExistingAssignments(
        instructor.id,
        allClasses,
        drafts.map((d) => ({
          classId: d.class_id,
          profileId: d.profile_id,
          classDays: classMap[d.class_id]?.days,
          classTime: classMap[d.class_id]?.time,
          classEndTime: classMap[d.class_id]?.end_time,
          classDayTimes: classMap[d.class_id]?.day_times,
        }))
      );

      const conflictResult = checkConflicts(instructor.id, selectedClass, existingAssignments);

      if (conflictResult.hasConflict) {
        const conflictInfo = conflictResult.conflicts[0];
        hasConflict.push({
          instructor,
          reason: `Teaching ${conflictInfo.schoolName} ${conflictInfo.time || ""}`,
          badge: "conflict",
        });
        continue;
      }

      // Check max classes
      const weeklyLoad = calculateWeeklyLoad(
        instructor.id,
        assignmentCounts,
        drafts.map((d) => ({
          profileId: d.profile_id,
          classDays: classMap[d.class_id]?.days,
        }))
      );
      const maxClasses = availability.max_classes_per_week || 15;

      if (weeklyLoad >= maxClasses) {
        notFree.push({ instructor, reason: `At max (${maxClasses})`, badge: "notFree" });
        continue;
      }

      if (fitResult.status === "partial") {
        const fitDaysStr = fitResult.fitDays?.join(" and ") || "";
        partlyFits.push({
          instructor,
          fitDays: fitResult.fitDays,
          reason: `Fits ${fitDaysStr} only`,
          badge: "partly",
        });
      } else {
        const daysStr = selectedClass.days?.join(" and ") || "";
        fits.push({
          instructor,
          reason: `Fits ${daysStr}`,
          badge: "fits",
        });
      }
    }

    return { fits, partlyFits, hasConflict, notFree, notSet };
  }, [instructors, availabilityMap, selectedClass, allClasses, drafts, classMap, assignmentCounts]);

  const renderDayTimeline = (instructor, day) => {
    const availability = availabilityMap[instructor.id];
    const hours = availability?.hours || {};
    const hasHoursForDay = hours[day] && hours[day].length > 0;

    // Get segments for this day
    const availSegments = getAvailabilitySegments(hours, day);
    const teachingSegments = getTeachingSegments(instructor.id, allClasses, day);
    const draftSegments = getDraftSegments(instructor.id, drafts, classMap, day);

    // Check if this is a selected class day
    const isSelectedDay = selectedDays.includes(day);
    const selectedClassSegment = selectedClass && isSelectedDay
      ? getClassSegment(selectedClass, day)
      : null;

    return (
      <div
        key={day}
        className={`${styles.dayCell} ${isSelectedDay ? styles.dayCellHighlight : ""}`}
      >
        <div className={styles.miniTimeline}>
          {/* Not available background if no hours */}
          {!hasHoursForDay && <div className={styles.notAvailableBar} />}

          {/* Available hours (teal) */}
          {availSegments.map((seg, i) => (
            <div
              key={`avail-${i}`}
              className={styles.availableBar}
              style={{ left: `${seg.left}%`, width: `${seg.width}%` }}
            />
          ))}

          {/* Teaching segments (navy pill) */}
          {teachingSegments.map((seg, i) => (
            <div
              key={`teach-${i}`}
              className={styles.teachingBar}
              style={{ left: `${seg.left}%`, width: `${seg.width}%` }}
              title={seg.schoolName}
            />
          ))}

          {/* Draft segments (dashed navy) */}
          {draftSegments.map((seg, i) => (
            <div
              key={`draft-${i}`}
              className={styles.draftBar}
              style={{ left: `${seg.left}%`, width: `${seg.width}%` }}
              title={`Draft: ${seg.schoolName}`}
            />
          ))}

          {/* Selected class indicator */}
          {selectedClassSegment && (
            <div
              className={styles.selectedClassIndicator}
              style={{
                left: `${selectedClassSegment.left}%`,
                width: `${selectedClassSegment.width}%`,
              }}
            />
          )}
        </div>
      </div>
    );
  };

  const renderInstructorRow = ({ instructor, reason, fitDays, badge }, groupType) => {
    const availability = availabilityMap[instructor.id];

    const weeklyLoad = calculateWeeklyLoad(
      instructor.id,
      assignmentCounts,
      drafts.map((d) => ({
        profileId: d.profile_id,
        classDays: classMap[d.class_id]?.days,
      }))
    );
    const maxClasses = availability?.max_classes_per_week;
    const loadPercent = maxClasses ? Math.min((weeklyLoad / maxClasses) * 100, 100) : 0;
    const isOverloaded = maxClasses && weeklyLoad >= maxClasses;

    const canAdd = groupType === "fits" || groupType === "partlyFits";
    const isAlreadyDrafted = selectedClass && drafts.some(
      (d) => d.class_id === selectedClass.id && d.profile_id === instructor.id
    );

    const handleAddClick = () => {
      if (!selectedClass || !canAdd || isAlreadyDrafted) return;

      if (groupType === "partlyFits" && fitDays) {
        onAddToDraft?.(selectedClass.id, "instructor_1", instructor.id, fitDays);
      } else {
        onAddToDraft?.(selectedClass.id, "instructor_1", instructor.id);
      }
    };

    // Badge classes
    const getBadgeClass = () => {
      switch (badge) {
        case "fits": return styles.badgeFits;
        case "partly": return styles.badgePartly;
        case "conflict": return styles.badgeConflict;
        case "notFree": return styles.badgeNotFree;
        default: return "";
      }
    };

    const getBadgeLabel = () => {
      switch (badge) {
        case "fits": return "Fits";
        case "partly": return "Partly";
        case "conflict": return "Conflict";
        case "notFree": return "Not free";
        default: return "";
      }
    };

    return (
      <div key={instructor.id} className={styles.row}>
        {/* Instructor info */}
        <div className={styles.nameCol}>
          {instructor.headshotUrl ? (
            <Image
              src={instructor.headshotUrl}
              alt=""
              width={36}
              height={36}
              className={styles.avatarImg}
            />
          ) : (
            <div
              className={styles.avatar}
              style={{ background: getAvatarColor(instructor.full_name) }}
            >
              {getInitials(instructor.full_name)}
            </div>
          )}
          <div className={styles.nameInfo}>
            <span className={styles.name}>{instructor.full_name}</span>
            {badge && selectedClass && (
              <div className={styles.badgeRow}>
                <span className={`${styles.badge} ${getBadgeClass()}`}>
                  {getBadgeLabel()}
                </span>
                <span className={styles.reason}>{reason}</span>
              </div>
            )}
          </div>
        </div>

        {/* Day timelines */}
        {DAYS.map((day) => renderDayTimeline(instructor, day))}

        {/* This Week column */}
        <div className={styles.weekCol}>
          <span className={styles.loadText}>
            {weeklyLoad} of {maxClasses || "∞"}
          </span>
          {maxClasses && (
            <div className={styles.loadBar}>
              <div
                className={`${styles.loadFill} ${isOverloaded ? styles.loadOverloaded : ""}`}
                style={{ width: `${loadPercent}%` }}
              />
            </div>
          )}
        </div>

        {/* Action column */}
        <div className={styles.actionCol}>
          {canAdd && selectedClass && !isAlreadyDrafted && (
            <button
              type="button"
              className={styles.addBtn}
              onClick={handleAddClick}
            >
              {groupType === "partlyFits" && fitDays
                ? `Add ${fitDays.join(", ")}`
                : "Add to plan"}
            </button>
          )}
          {isAlreadyDrafted && (
            <span className={styles.draftedLabel}>In draft</span>
          )}
        </div>
      </div>
    );
  };

  const renderGroup = (title, items, groupType, collapsed = false) => {
    if (items.length === 0) return null;

    return (
      <div className={styles.group}>
        <div className={styles.groupHeader}>
          <span className={styles.groupTitle}>{title}</span>
          <span className={styles.groupCount}>{items.length}</span>
        </div>
        {!collapsed && (
          <div className={styles.groupRows}>
            {items.map((item) => renderInstructorRow(item, groupType))}
          </div>
        )}
      </div>
    );
  };

  // Format selected class display
  const selectedClassDisplay = selectedClass
    ? `${selectedClass.schoolName} · ${selectedClass.program || "Wellness"} · ${selectedClass.days?.join(", ")} ${formatTime(selectedClass.time)}${selectedClass.end_time ? ` to ${formatTime(selectedClass.end_time)}` : ""}`
    : null;

  return (
    <div className={styles.board}>
      {/* Header bar showing selected class */}
      <div className={styles.contextBar}>
        <div className={styles.contextLeft}>
          {selectedClass ? (
            <>
              <span className={styles.contextLabel}>Showing fit for</span>
              <span className={styles.contextClass}>{selectedClassDisplay}</span>
            </>
          ) : (
            <span className={styles.contextLabel}>Select a class above to check instructor fit</span>
          )}
        </div>
        <div className={styles.contextRight}>
          <div className={styles.legendInline}>
            <span className={styles.legendItem}>
              <span className={`${styles.legendDot} ${styles.dotFits}`} />
              fits
            </span>
            <span className={styles.legendItem}>
              <span className={`${styles.legendDot} ${styles.dotConflict}`} />
              conflict
            </span>
          </div>
          {selectedClass && (
            <button type="button" className={styles.clearBtn} onClick={onClearSelection}>
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Column headers */}
      <div className={styles.columnHeader}>
        <div className={styles.nameColHeader}>INSTRUCTOR</div>
        {DAYS.map((day) => (
          <div
            key={day}
            className={`${styles.dayColHeader} ${selectedDays.includes(day) ? styles.dayColHighlight : ""}`}
          >
            <span className={styles.dayLabel}>{day.toUpperCase()}</span>
            <div className={styles.tickLabels}>
              {TICK_MARKS.map((tick) => (
                <span
                  key={tick.minutes}
                  className={styles.tickLabel}
                  style={{ left: `${getLeftPercent(tick.minutes)}%` }}
                >
                  {tick.label}
                </span>
              ))}
            </div>
          </div>
        ))}
        <div className={styles.weekColHeader}>THIS WEEK</div>
        <div className={styles.actionColHeader}></div>
      </div>

      {/* Groups */}
      <div className={styles.groups}>
        {renderGroup("Fits this class", groups.fits, "fits")}
        {renderGroup("Partly fits", groups.partlyFits, "partlyFits")}
        {renderGroup("Has a conflict", groups.hasConflict, "hasConflict")}
        {renderGroup("Not free", groups.notFree, "notFree")}
        {renderGroup("Hours not set", groups.notSet, "notSet", true)}
      </div>
    </div>
  );
}
