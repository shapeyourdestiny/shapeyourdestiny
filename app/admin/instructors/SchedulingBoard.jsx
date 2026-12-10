"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import styles from "./SchedulingBoard.module.css";
import { DAY_START, DAY_END, timeToMinutes } from "@/lib/availability/blocks";
import { fitsClass } from "@/lib/availability/match";
import { checkConflicts } from "@/lib/availability/conflicts";
import { buildExistingAssignments, calculateWeeklyLoad } from "@/lib/availability/plan";
import { getClassWindow } from "@/lib/schedule/class-times";
import { getClassDateRange, formatDateRange, getWeekWindow, classOverlapsWindow } from "@/lib/schedule/date-range";
import { openSlots } from "@/lib/schedule/slots";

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
 * Calculate class time segment for the timeline.
 * Uses getClassWindow to properly handle missing end times.
 */
function getClassSegment(classRow, day) {
  const window = getClassWindow(classRow, day);
  if (!window) return null;

  const clampedStart = Math.max(window.start, TIMELINE_START);
  const clampedEnd = Math.min(window.end, TIMELINE_END);

  if (clampedEnd <= clampedStart) return null;

  return {
    left: getLeftPercent(clampedStart),
    width: getWidthPercent(clampedStart, clampedEnd),
    startMin: clampedStart,
    endMin: clampedEnd,
    startTime: window.startTime,
    endTime: window.endTime,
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
 * Get teaching segments for the timeline (existing assignments).
 * Filters to only show classes that overlap with the given date window.
 *
 * @param {string} instructorId
 * @param {Array} allClasses
 * @param {string} day
 * @param {{ start: string, end: string }} dateWindow - Date window to filter by
 */
function getTeachingSegments(instructorId, allClasses, day, dateWindow) {
  const segments = [];

  for (const cls of allClasses) {
    // Skip classes that don't overlap the date window
    if (dateWindow && !classOverlapsWindow(cls, dateWindow)) continue;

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
 * Get draft segments for the timeline.
 * Filters to only show drafts for classes that overlap with the given date window.
 * Returns segments with draft status (new, replace, remove).
 *
 * @param {string} instructorId
 * @param {Array} drafts
 * @param {Object} classMap
 * @param {string} day
 * @param {{ start: string, end: string }} dateWindow - Date window to filter by
 */
function getDraftSegments(instructorId, drafts, classMap, day, dateWindow) {
  const segments = [];

  for (const draft of drafts) {
    const action = draft.action || "assign";

    // For assign actions, show segment for the person being assigned
    if (action === "assign" && draft.profile_id === instructorId) {
      const cls = classMap[draft.class_id];
      if (!cls || !cls.days?.includes(day)) continue;
      if (dateWindow && !classOverlapsWindow(cls, dateWindow)) continue;

      // Check if this is replacing someone
      const existingAssignment = cls.assignments?.find(
        (a) => (a.slotType === draft.slot_type || a.slot_type === draft.slot_type) &&
               a.profile?.id !== instructorId
      );

      const segment = getClassSegment(cls, day);
      if (segment) {
        segments.push({
          ...segment,
          classId: cls.id,
          schoolName: cls.schoolName || "Class",
          isDraft: true,
          draftStatus: existingAssignment ? "replace" : "new",
          replacingName: existingAssignment?.profile?.full_name,
        });
      }
    }

    // For remove actions, show segment for the person being removed
    if (action === "remove") {
      const cls = classMap[draft.class_id];
      if (!cls || !cls.days?.includes(day)) continue;
      if (dateWindow && !classOverlapsWindow(cls, dateWindow)) continue;

      // Check if this instructor is the one being removed
      const existingAssignment = cls.assignments?.find(
        (a) => (a.slotType === draft.slot_type || a.slot_type === draft.slot_type) &&
               a.profile?.id === instructorId
      );

      if (existingAssignment) {
        const segment = getClassSegment(cls, day);
        if (segment) {
          segments.push({
            ...segment,
            classId: cls.id,
            schoolName: cls.schoolName || "Class",
            isDraft: true,
            draftStatus: "remove",
          });
        }
      }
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
  selectedBlock = null,
  drafts = [],
  onAddToDraft,
  onClearSelection,
}) {
  // Week picker state (used when no class is selected)
  const [weekDate, setWeekDate] = useState(() => new Date().toISOString().split("T")[0]);

  // Get today's date for filtering ended classes
  const today = useMemo(() => new Date().toISOString().split("T")[0], []);

  // Filter out classes that have definitely ended (end date before today)
  // This prevents old semester classes from showing as conflicts
  const activeClasses = useMemo(() => {
    return allClasses.filter((cls) => {
      // If class has an explicit end_date, check if it's passed
      if (cls.end_date) {
        return cls.end_date >= today;
      }

      // If no end_date, compute it and check
      const range = getClassDateRange(cls);
      if (range && range.end < today) {
        return false; // Computed end date is in the past
      }

      // Extra safety: if started more than 4 months ago with no end info, filter out
      if (cls.start_date) {
        const startDate = new Date(cls.start_date + "T00:00:00");
        const todayDate = new Date(today + "T00:00:00");
        const monthsAgo = (todayDate - startDate) / (1000 * 60 * 60 * 24 * 30);
        if (monthsAgo > 4) {
          return false;
        }
      }
      return true;
    });
  }, [allClasses, today]);

  // Build class map for quick lookup (from active classes only)
  const classMap = useMemo(() => {
    const map = {};
    for (const cls of activeClasses) {
      map[cls.id] = cls;
    }
    return map;
  }, [activeClasses]);

  // Get selected class days (which columns to highlight)
  const selectedDays = selectedClass?.days || [];

  // Calculate the date window for filtering
  const dateWindow = useMemo(() => {
    if (selectedClass) {
      // Use the selected class's date range
      return getClassDateRange(selectedClass);
    } else {
      // Use the week containing weekDate
      return getWeekWindow(weekDate);
    }
  }, [selectedClass, weekDate]);

  // Format date window for display
  const dateWindowDisplay = dateWindow ? formatDateRange(dateWindow) : "";

  // Filter classes by date window (from already-filtered active classes)
  // Exclude classes that ended before the window or started way before it
  const filteredClasses = useMemo(() => {
    if (!dateWindow) return activeClasses;

    const windowStart = dateWindow.start;

    return activeClasses.filter((cls) => {
      // If class has an end_date that's before the window starts, exclude it
      // (it already ended before this class begins)
      if (cls.end_date && cls.end_date < windowStart) {
        return false;
      }

      // For classes without end_date, use the date range computation
      const classRange = getClassDateRange(cls);
      if (classRange && classRange.end < windowStart) {
        return false;
      }

      return true;
    });
  }, [activeClasses, dateWindow]);

  // Filter assignment counts to only count classes in the date window
  const filteredAssignmentCounts = useMemo(() => {
    if (!dateWindow) return assignmentCounts;

    const counts = {};
    for (const cls of filteredClasses) {
      for (const assignment of cls.assignments || []) {
        const profileId = assignment.profile?.id;
        if (profileId) {
          const days = cls.days?.length || 1;
          counts[profileId] = (counts[profileId] || 0) + days;
        }
      }
    }
    return counts;
  }, [filteredClasses, dateWindow, assignmentCounts]);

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

      // Check for conflicts - only against classes in the same date window
      const existingAssignments = buildExistingAssignments(
        instructor.id,
        filteredClasses,
        drafts.map((d) => {
          const cls = classMap[d.class_id];
          // Only include drafts for classes that overlap the window
          if (dateWindow && cls && !classOverlapsWindow(cls, dateWindow)) return null;
          return {
            classId: d.class_id,
            profileId: d.profile_id,
            classDays: cls?.days,
            classTime: cls?.time,
            classEndTime: cls?.end_time,
            classDayTimes: cls?.day_times,
          };
        }).filter(Boolean)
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

      // Check max classes - only count classes in the date window
      const weeklyLoad = calculateWeeklyLoad(
        instructor.id,
        filteredAssignmentCounts,
        drafts.map((d) => {
          const cls = classMap[d.class_id];
          if (dateWindow && cls && !classOverlapsWindow(cls, dateWindow)) return null;
          return {
            profileId: d.profile_id,
            classDays: cls?.days,
          };
        }).filter(Boolean)
      );
      const maxClasses = availability.max_classes_per_week;
      const effectiveMax = maxClasses || 15; // Internal max for checking, but don't display

      if (weeklyLoad >= effectiveMax) {
        notFree.push({ instructor, reason: `At max (${effectiveMax})`, badge: "notFree" });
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
  }, [instructors, availabilityMap, selectedClass, filteredClasses, drafts, classMap, filteredAssignmentCounts, dateWindow]);

  const renderDayTimeline = (instructor, day) => {
    const availability = availabilityMap[instructor.id];
    const hours = availability?.hours || {};
    const hasHoursForDay = hours[day] && hours[day].length > 0;

    // Get segments for this day - filtered by date window
    const availSegments = getAvailabilitySegments(hours, day);
    const teachingSegments = getTeachingSegments(instructor.id, filteredClasses, day, dateWindow);
    const draftSegments = getDraftSegments(instructor.id, drafts, classMap, day, dateWindow);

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

          {/* Draft segments with status-based styling */}
          {draftSegments.map((seg, i) => {
            let barClass = styles.draftBar;
            let title = `Draft: ${seg.schoolName}`;

            if (seg.draftStatus === "new") {
              barClass = styles.draftBarNew;
              title = `Adding: ${seg.schoolName}`;
            } else if (seg.draftStatus === "replace") {
              barClass = styles.draftBarReplace;
              title = `Replacing ${seg.replacingName || "someone"}: ${seg.schoolName}`;
            } else if (seg.draftStatus === "remove") {
              barClass = styles.draftBarRemove;
              title = `Removing: ${seg.schoolName}`;
            }

            return (
              <div
                key={`draft-${i}`}
                className={barClass}
                style={{ left: `${seg.left}%`, width: `${seg.width}%` }}
                title={title}
              />
            );
          })}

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
      filteredAssignmentCounts,
      drafts.map((d) => {
        const cls = classMap[d.class_id];
        if (dateWindow && cls && !classOverlapsWindow(cls, dateWindow)) return null;
        return {
          profileId: d.profile_id,
          classDays: cls?.days,
        };
      }).filter(Boolean)
    );
    const maxClasses = availability?.max_classes_per_week;
    // Don't show bar or "of X" if no max is set or if it's 0
    const hasMax = maxClasses && maxClasses > 0;
    const loadPercent = hasMax ? Math.min((weeklyLoad / maxClasses) * 100, 100) : 0;
    const isOverloaded = hasMax && weeklyLoad >= maxClasses;

    const canAdd = groupType === "fits" || groupType === "partlyFits";
    const isAlreadyDrafted = selectedClass && drafts.some(
      (d) => d.class_id === selectedClass.id && d.profile_id === instructor.id
    );

    const handleAddClick = () => {
      if (!selectedClass || !canAdd || isAlreadyDrafted) return;
      // Use the first open slot for the class
      const firstOpenSlot = openSlots(selectedClass)[0] || "instructor_1";
      // Pass selectedBlock so all classes in a back-to-back block get assigned together
      // Pass fitDays for partial fits so we can create per-day assignments
      onAddToDraft?.(selectedClass.id, firstOpenSlot, instructor.id, selectedBlock, fitDays);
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
            {weeklyLoad}{hasMax ? ` of ${maxClasses}` : " · no max"}
          </span>
          {hasMax && (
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

  // Format selected class display with computed end time
  const selectedClassDisplay = useMemo(() => {
    if (!selectedClass) return null;

    // Get computed end time if not explicitly set
    let endTimeDisplay = "";
    if (selectedClass.end_time) {
      endTimeDisplay = ` to ${formatTime(selectedClass.end_time)}`;
    } else if (selectedClass.days?.length > 0) {
      // Try to compute from first day
      const window = getClassWindow(selectedClass, selectedClass.days[0]);
      if (window?.endTime) {
        endTimeDisplay = ` to ${formatTime(window.endTime)}`;
      }
    }

    const daysStr = selectedClass.days?.join(", ") || "";
    const timeStr = `${formatTime(selectedClass.time)}${endTimeDisplay}`;
    const dateRangeStr = dateWindowDisplay ? ` · ${dateWindowDisplay}` : "";

    return `${selectedClass.schoolName} · ${selectedClass.program || "Wellness"} · ${daysStr} ${timeStr}${dateRangeStr}`;
  }, [selectedClass, dateWindowDisplay]);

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
            <>
              <span className={styles.contextLabel}>Select a class above to check fit, or</span>
              <label className={styles.weekPicker}>
                <span>Week of</span>
                <input
                  type="date"
                  value={weekDate}
                  onChange={(e) => setWeekDate(e.target.value)}
                  className={styles.weekInput}
                />
              </label>
            </>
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
