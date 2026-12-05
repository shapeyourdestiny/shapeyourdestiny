"use client";

import { useMemo } from "react";
import Image from "next/image";
import styles from "./SchedulingBoard.module.css";
import { DAY_START, DAY_END, timeToMinutes } from "@/lib/availability/blocks";
import { fitsClass } from "@/lib/availability/match";
import { checkConflicts } from "@/lib/availability/conflicts";
import { buildExistingAssignments, calculateWeeklyLoad } from "@/lib/availability/plan";
import { parseTimeToMinutes, getTimeForDay, getEndTimeForDay } from "@/lib/schedule/class-times";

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

// Tick marks at 8, 10, 12, 2, 4
const TICK_MARKS = [
  { minutes: 480, label: "8" },
  { minutes: 600, label: "10" },
  { minutes: 720, label: "12" },
  { minutes: 840, label: "2" },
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

  // Clamp to timeline bounds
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
 * Get teaching segments for the timeline (existing assignments)
 */
function getTeachingSegments(instructorId, allClasses, day) {
  const segments = [];

  for (const cls of allClasses) {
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

export default function SchedulingBoard({
  instructors = [],
  availabilityMap = {},
  assignmentCounts = {},
  allClasses = [],
  selectedClass = null,
  selectedDay = "Mon",
  drafts = [],
  onAddToDraft,
}) {
  // Build class map for quick lookup
  const classMap = useMemo(() => {
    const map = {};
    for (const cls of allClasses) {
      map[cls.id] = cls;
    }
    return map;
  }, [allClasses]);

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
        notSet.push({ instructor, reason: "Hours not set" });
        continue;
      }

      if (!selectedClass) {
        // No class selected - just show everyone with availability
        fits.push({ instructor, reason: null });
        continue;
      }

      // Check fit status
      const fitResult = fitsClass(availability, selectedClass);

      if (fitResult.status === "unknown") {
        notSet.push({ instructor, reason: "Hours not set" });
        continue;
      }

      if (fitResult.status === "none") {
        notFree.push({ instructor, reason: fitResult.message });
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
          reason: `Teaching ${conflictInfo.schoolName} ${conflictInfo.conflictDays.join(", ")}`,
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
        notFree.push({ instructor, reason: `At max (${maxClasses})` });
        continue;
      }

      if (fitResult.status === "partial") {
        partlyFits.push({ instructor, fitDays: fitResult.fitDays, reason: fitResult.message });
      } else {
        fits.push({ instructor, reason: null });
      }
    }

    return { fits, partlyFits, hasConflict, notFree, notSet };
  }, [instructors, availabilityMap, selectedClass, allClasses, drafts, classMap, assignmentCounts]);

  // Get selected class segment for timeline
  const selectedClassSegment = useMemo(() => {
    if (!selectedClass) return null;
    return getClassSegment(selectedClass, selectedDay);
  }, [selectedClass, selectedDay]);

  const renderInstructorRow = ({ instructor, reason, fitDays }, groupType) => {
    const availability = availabilityMap[instructor.id];
    const hours = availability?.hours || {};

    // Get segments for this day
    const availSegments = getAvailabilitySegments(hours, selectedDay);
    const teachingSegments = getTeachingSegments(instructor.id, allClasses, selectedDay);
    const draftSegments = getDraftSegments(instructor.id, drafts, classMap, selectedDay);

    const weeklyLoad = calculateWeeklyLoad(
      instructor.id,
      assignmentCounts,
      drafts.map((d) => ({
        profileId: d.profile_id,
        classDays: classMap[d.class_id]?.days,
      }))
    );
    const maxClasses = availability?.max_classes_per_week;

    const canAdd = groupType === "fits" || groupType === "partlyFits";
    const isAlreadyDrafted = selectedClass && drafts.some(
      (d) => d.class_id === selectedClass.id && d.profile_id === instructor.id
    );

    const handleAddClick = () => {
      if (!selectedClass || !canAdd || isAlreadyDrafted) return;

      if (groupType === "partlyFits" && fitDays) {
        // Add for specific days only
        onAddToDraft?.(selectedClass.id, "instructor_1", instructor.id, fitDays);
      } else {
        onAddToDraft?.(selectedClass.id, "instructor_1", instructor.id);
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
              width={32}
              height={32}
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
            <span className={styles.load}>
              {maxClasses != null
                ? `${weeklyLoad}/${maxClasses} classes`
                : `${weeklyLoad} classes`}
            </span>
          </div>
        </div>

        {/* Timeline */}
        <div className={styles.timelineCol}>
          <div className={styles.timeline}>
            {/* Tick marks */}
            {TICK_MARKS.map((tick) => (
              <div
                key={tick.minutes}
                className={styles.tick}
                style={{ left: `${getLeftPercent(tick.minutes)}%` }}
              >
                <span className={styles.tickLabel}>{tick.label}</span>
              </div>
            ))}

            {/* Available hours (teal) */}
            {availSegments.map((seg, i) => (
              <div
                key={`avail-${i}`}
                className={styles.availableBar}
                style={{ left: `${seg.left}%`, width: `${seg.width}%` }}
              />
            ))}

            {/* Teaching segments (navy) */}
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
            {selectedClassSegment && canAdd && (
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

        {/* Action column */}
        <div className={styles.actionCol}>
          {reason && <span className={styles.reason}>{reason}</span>}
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

  return (
    <div className={styles.board}>
      {/* Timeline header */}
      <div className={styles.timelineHeader}>
        <div className={styles.nameColHeader}>Instructor</div>
        <div className={styles.timelineColHeader}>
          <div className={styles.timelineScale}>
            {TICK_MARKS.map((tick) => (
              <span
                key={tick.minutes}
                className={styles.scaleLabel}
                style={{ left: `${getLeftPercent(tick.minutes)}%` }}
              >
                {tick.label}
              </span>
            ))}
          </div>
        </div>
        <div className={styles.actionColHeader}>Action</div>
      </div>

      {/* Groups */}
      <div className={styles.groups}>
        {renderGroup("Fits this class", groups.fits, "fits")}
        {renderGroup("Partly fits", groups.partlyFits, "partlyFits")}
        {renderGroup("Has a conflict", groups.hasConflict, "hasConflict")}
        {renderGroup("Not free", groups.notFree, "notFree")}
        {renderGroup("Hours not set", groups.notSet, "notSet", true)}
      </div>

      {/* Legend */}
      <div className={styles.legend}>
        <div className={styles.legendItem}>
          <div className={`${styles.legendSwatch} ${styles.swatchAvailable}`} />
          <span>Available</span>
        </div>
        <div className={styles.legendItem}>
          <div className={`${styles.legendSwatch} ${styles.swatchTeaching}`} />
          <span>Teaching</span>
        </div>
        <div className={styles.legendItem}>
          <div className={`${styles.legendSwatch} ${styles.swatchDraft}`} />
          <span>Draft</span>
        </div>
      </div>
    </div>
  );
}
