"use client";

import { useState, useMemo } from "react";
import styles from "./MarkOutModal.module.css";
import { computeClassOccurrences } from "@/lib/schedule/occurrences";
import { createSessionChangesBulkAction } from "@/lib/schedule/actions";
import { getClassBlocks, getBlockForClass, getBlockWindow, formatBlockTimeRange } from "@/lib/schedule/class-blocks";

const REASONS = [
  { value: "vacation", label: "Vacation" },
  { value: "sick", label: "Sick" },
  { value: "appointment", label: "Appointment" },
  { value: "personal", label: "Personal" },
  { value: "emergency", label: "Emergency" },
  { value: "other", label: "Other" },
];

// Get today's date as YYYY-MM-DD
function getTodayString() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

/**
 * Modal for marking an instructor out and optionally assigning subs.
 * Supports one-day and several-days modes.
 */
export default function MarkOutModal({
  open,
  mode = "one_day", // "one_day" or "several_days"
  instructor: initialInstructor,
  cls: _initialClass,
  date: initialDate,
  slotType: _initialSlotType,
  data,
  onClose,
  onSave,
}) {
  // Track previous open state for reset
  const [lastOpen, setLastOpen] = useState(open);

  // Form state - use initializer functions
  const getInitialDate = () => initialDate || getTodayString();
  const [selectedInstructor, setSelectedInstructor] = useState(initialInstructor?.id || "");
  const [reason, setReason] = useState("vacation");
  const [note, setNote] = useState("");
  const [notifiedOn, setNotifiedOn] = useState(getTodayString);
  const [startDate, setStartDate] = useState(getInitialDate);
  const [endDate, setEndDate] = useState(getInitialDate);

  // Sub assignments per session
  const [subAssignments, setSubAssignments] = useState({});
  const [useSameSub, setUseSameSub] = useState(false);
  const [sameSub, setSameSub] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sendEmail, setSendEmail] = useState(true);

  // Reset form when modal opens (only when transitioning from closed to open)
  if (open && !lastOpen) {
    setLastOpen(true);
    setSelectedInstructor(initialInstructor?.id || "");
    setReason("vacation");
    setNote("");
    setNotifiedOn(getTodayString());
    setStartDate(initialDate || getTodayString());
    setEndDate(initialDate || getTodayString());
    setSubAssignments({});
    setUseSameSub(false);
    setSameSub("");
    setError("");
    setSendEmail(true);
  } else if (!open && lastOpen) {
    setLastOpen(false);
  }

  // Get all instructors who teach classes
  const instructorOptions = useMemo(() => {
    return data.instructors.filter(i => i.role === "instructor" || i.role === "admin");
  }, [data.instructors]);

  // Get the selected instructor object
  const instructorObj = useMemo(() => {
    return data.instructors.find(i => i.id === selectedInstructor);
  }, [data.instructors, selectedInstructor]);

  // Get classes taught by the selected instructor
  const instructorClasses = useMemo(() => {
    if (!selectedInstructor) return [];

    const classes = [];
    (data.districts || []).forEach(district => {
      district.schools?.forEach(school => {
        school.classes?.forEach(cls => {
          const assignment = cls.assignments?.find(
            a => a.profile?.id === selectedInstructor &&
            (a.slotType === "instructor_1" || a.slotType === "instructor_2")
          );
          if (assignment) {
            classes.push({
              ...cls,
              school,
              district,
              slotType: assignment.slotType,
              coInstructor: cls.assignments?.find(
                a => a.profile?.id !== selectedInstructor &&
                (a.slotType === "instructor_1" || a.slotType === "instructor_2")
              )?.profile || null,
            });
          }
        });
      });
    });
    return classes;
  }, [selectedInstructor, data]);

  // Get sessions affected by the absence
  const affectedSessions = useMemo(() => {
    if (!selectedInstructor || !startDate) return [];

    const sessions = [];
    const end = mode === "one_day" ? startDate : endDate;

    for (const cls of instructorClasses) {
      // Get occurrences for this class in the date range
      const result = computeClassOccurrences({
        startDate: cls.start_date || startDate,
        days: cls.days,
        targetSessions: cls.target_sessions,
        holidays: getApplicableHolidays(cls.district?.id, cls.school?.id),
        programOffDays: getProgramOffDays(cls.program || "wellness"),
        classTime: cls.time,
      });

      // Filter to sessions within the absence range
      for (const occ of result.occurrences) {
        if (occ.date >= startDate && occ.date <= end) {
          sessions.push({
            id: `${cls.id}-${occ.date}`,
            classId: cls.id,
            date: occ.date,
            cls,
            coInstructor: cls.coInstructor,
            slotType: cls.slotType,
          });
        }
      }
    }

    // Sort by date
    sessions.sort((a, b) => a.date.localeCompare(b.date));
    return sessions;
  }, [selectedInstructor, startDate, endDate, mode, instructorClasses]);

  // Detect back-to-back blocks in the affected sessions
  // Groups sessions that are part of the same block on the same date
  const { groupedSessions, blockGroups } = useMemo(() => {
    if (affectedSessions.length === 0) {
      return { groupedSessions: [], blockGroups: {} };
    }

    // Get all unique schools from affected sessions
    const sessionsBySchool = {};
    for (const session of affectedSessions) {
      const schoolId = session.cls.school?.id;
      if (!schoolId) continue;
      if (!sessionsBySchool[schoolId]) {
        sessionsBySchool[schoolId] = {
          school: session.cls.school,
          classes: new Map(), // classId -> class
          sessions: [],
        };
      }
      sessionsBySchool[schoolId].classes.set(session.cls.id, session.cls);
      sessionsBySchool[schoolId].sessions.push(session);
    }

    // Build blocks for each school
    const groups = {}; // blockKey -> { block, sessions }
    const sessionToBlockKey = {}; // sessionId -> blockKey

    for (const [_schoolId, schoolData] of Object.entries(sessionsBySchool)) {
      const classes = Array.from(schoolData.classes.values());
      if (classes.length < 2) continue;

      // Compute blocks for this school's classes
      const blocks = getClassBlocks(classes);

      // For each session at this school, check if its class is in a multi-class block
      for (const session of schoolData.sessions) {
        const block = getBlockForClass(session.cls.id, blocks);
        if (block?.isBlock) {
          // Find other sessions on the same date that are in this block
          const blockKey = `${session.date}-${block.id}`;
          if (!groups[blockKey]) {
            groups[blockKey] = {
              block,
              date: session.date,
              schoolName: schoolData.school?.name || "School",
              sessions: [],
            };
          }
          groups[blockKey].sessions.push(session);
          sessionToBlockKey[session.id] = blockKey;
        }
      }
    }

    // Build the grouped sessions list
    // - Standalone sessions appear as-is
    // - Block sessions are replaced with a group entry (first occurrence)
    const result = [];
    const addedBlockKeys = new Set();

    for (const session of affectedSessions) {
      const blockKey = sessionToBlockKey[session.id];
      if (blockKey) {
        // This session is part of a block
        if (!addedBlockKeys.has(blockKey)) {
          addedBlockKeys.add(blockKey);
          result.push({
            type: "block",
            blockKey,
            date: session.date,
            group: groups[blockKey],
          });
        }
      } else {
        // Standalone session
        result.push({
          type: "session",
          session,
        });
      }
    }

    return { groupedSessions: result, blockGroups: groups };
  }, [affectedSessions]);

  // Track which block sessions are checked (default: all checked)
  const [blockCheckState, setBlockCheckState] = useState({});

  // Helper to check if a session in a block is checked
  function isBlockSessionChecked(blockKey, sessionId) {
    if (blockCheckState[blockKey] === undefined) return true; // Default all checked
    return blockCheckState[blockKey]?.[sessionId] !== false;
  }

  // Helper to toggle a session in a block
  function toggleBlockSession(blockKey, sessionId) {
    setBlockCheckState(prev => {
      const current = prev[blockKey] || {};
      return {
        ...prev,
        [blockKey]: {
          ...current,
          [sessionId]: current[sessionId] === false ? true : false,
        },
      };
    });
  }

  // Helper to toggle all sessions in a block
  function toggleAllBlockSessions(blockKey, checked) {
    const group = blockGroups[blockKey];
    if (!group) return;

    setBlockCheckState(prev => {
      const newState = {};
      for (const session of group.sessions) {
        newState[session.id] = checked;
      }
      return {
        ...prev,
        [blockKey]: newState,
      };
    });
  }

  // Get all checked sessions (accounting for block checkboxes)
  const _checkedSessions = useMemo(() => {
    const result = [];
    for (const session of affectedSessions) {
      // Find if this session is in a block
      let blockKey = null;
      for (const [key, group] of Object.entries(blockGroups)) {
        if (group.sessions.some(s => s.id === session.id)) {
          blockKey = key;
          break;
        }
      }

      if (blockKey) {
        // Block session - check if it's checked
        if (isBlockSessionChecked(blockKey, session.id)) {
          result.push(session);
        }
      } else {
        // Standalone session - always included
        result.push(session);
      }
    }
    return result;
  }, [affectedSessions, blockGroups, blockCheckState]);

  // Get holidays for a school
  function getApplicableHolidays(districtId, schoolId) {
    return (data.holidays || []).filter(h => {
      if (h.district_id === null && h.school_id === null) return true;
      if (h.district_id === districtId && h.school_id === null) return true;
      if (h.school_id === schoolId) return true;
      return false;
    });
  }

  // Get program off days
  function getProgramOffDays(program) {
    return (data.programOffDays || []).filter(od => od.program === program);
  }

  // Check if a session date is an off day (holiday or program off day)
  function isOffDay(session) {
    const holidays = getApplicableHolidays(session.cls.district?.id, session.cls.school?.id);
    const offDays = getProgramOffDays(session.cls.program || "wellness");

    const isHoliday = holidays.some(h => h.date === session.date);
    const isOff = offDays.some(od => od.date === session.date);

    return isHoliday || isOff;
  }

  // Get available subs for a session
  function getAvailableSubs(session) {
    const free = [];
    const unavailable = [];

    for (const instructor of instructorOptions) {
      // Skip the absent instructor
      if (instructor.id === selectedInstructor) continue;

      // Check if already teaching this class
      const isOnThisClass = session.cls.assignments?.some(
        a => a.profile?.id === instructor.id
      );
      if (isOnThisClass) {
        unavailable.push({
          instructor,
          reason: "Already teaching this class",
        });
        continue;
      }

      // Check if they're out that day (has a session_change where they're absent)
      const isOut = (data.sessionChanges || []).some(
        sc => sc.absent_profile_id === instructor.id && sc.session_date === session.date
      );
      if (isOut) {
        const sc = (data.sessionChanges || []).find(
          sc => sc.absent_profile_id === instructor.id && sc.session_date === session.date
        );
        unavailable.push({
          instructor,
          reason: `Out that day${sc?.reason ? ` (${sc.reason})` : ""}`,
        });
        continue;
      }

      // Check if they have an overlapping class
      const hasOverlap = checkTimeOverlap(instructor.id, session);
      if (hasOverlap) {
        unavailable.push({
          instructor,
          reason: hasOverlap,
        });
        continue;
      }

      // Get instructor's districts
      const instructorDistricts = instructor.district_ids || [];
      const sessionDistrictId = session.cls.district?.id;
      const sameDistrict = instructorDistricts.includes(sessionDistrictId);

      free.push({
        instructor,
        sameDistrict,
      });
    }

    // Sort free subs: same district first
    free.sort((a, b) => (b.sameDistrict ? 1 : 0) - (a.sameDistrict ? 1 : 0));

    return { free, unavailable };
  }

  // Get available subs for an entire block (checking full block time window)
  function getAvailableSubsForBlock(blockGroup) {
    const free = [];
    const unavailable = [];
    const partiallyAvailable = [];

    // Get the first session's date for day calculation
    const session = blockGroup.sessions[0];
    if (!session) return { free, unavailable, partiallyAvailable };

    const dayOfSession = new Date(session.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short" });
    const blockWindow = getBlockWindow(blockGroup.block, dayOfSession);

    for (const instructor of instructorOptions) {
      // Skip the absent instructor
      if (instructor.id === selectedInstructor) continue;

      // Check if already teaching any class in the block
      const teachesInBlock = blockGroup.sessions.some(s =>
        s.cls.assignments?.some(a => a.profile?.id === instructor.id)
      );
      if (teachesInBlock) {
        unavailable.push({
          instructor,
          reason: "Already teaching in this block",
        });
        continue;
      }

      // Check if they're out that day
      const isOut = (data.sessionChanges || []).some(
        sc => sc.absent_profile_id === instructor.id && sc.session_date === session.date
      );
      if (isOut) {
        unavailable.push({
          instructor,
          reason: "Out that day",
        });
        continue;
      }

      // Check time overlap against full block window
      const hasOverlap = checkTimeOverlapWithWindow(instructor.id, session.date, blockWindow);
      if (hasOverlap) {
        // Check if they're free for part of the block
        const partialFree = checkPartialAvailability(instructor.id, session.date, blockGroup);
        if (partialFree) {
          partiallyAvailable.push({
            instructor,
            reason: `Free only ${partialFree}`,
          });
        } else {
          unavailable.push({
            instructor,
            reason: hasOverlap,
          });
        }
        continue;
      }

      // Get instructor's districts
      const instructorDistricts = instructor.district_ids || [];
      const sessionDistrictId = session.cls.district?.id;
      const sameDistrict = instructorDistricts.includes(sessionDistrictId);

      free.push({
        instructor,
        sameDistrict,
      });
    }

    // Sort free subs: same district first
    free.sort((a, b) => (b.sameDistrict ? 1 : 0) - (a.sameDistrict ? 1 : 0));

    return { free, unavailable, partiallyAvailable };
  }

  // Check time overlap against a specific window
  function checkTimeOverlapWithWindow(instructorId, date, targetWindow) {
    if (!targetWindow) return null;
    let conflictAt = null;

    const dayOfSession = new Date(date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short" });

    (data.districts || []).forEach(district => {
      district.schools?.forEach(school => {
        school.classes?.forEach(cls => {
          if (conflictAt) return;
          const isAssigned = cls.assignments?.some(
            a => a.profile?.id === instructorId &&
            (a.slotType === "instructor_1" || a.slotType === "instructor_2")
          );
          if (!isAssigned) return;

          if (!cls.days?.includes(dayOfSession)) return;

          // Simple time comparison using start time
          const clsTime = cls.time || "";
          const match = clsTime.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
          if (match) {
            let hours = parseInt(match[1], 10);
            const mins = parseInt(match[2], 10);
            const ampm = (match[3] || "").toLowerCase();
            if (ampm === "pm" && hours !== 12) hours += 12;
            if (ampm === "am" && hours === 12) hours = 0;
            const clsStart = hours * 60 + mins;
            const clsEnd = clsStart + ((cls.hours_per_day || 1) * 60);

            // Check if this class overlaps with the target window
            if (clsStart < targetWindow.end && clsEnd > targetWindow.start) {
              conflictAt = `Teaching at ${school.name} at ${clsTime}`;
            }
          }
        });
      });
    });

    return conflictAt;
  }

  // Check if instructor is partially available for a block
  function checkPartialAvailability(instructorId, date, blockGroup) {
    // Simple implementation: check if free for any individual class in the block
    for (const session of blockGroup.sessions) {
      const overlap = checkTimeOverlap(instructorId, session);
      if (!overlap) {
        return session.cls.time;
      }
    }
    return null;
  }

  // Check if instructor has overlapping session
  function checkTimeOverlap(instructorId, session) {
    // Get all classes this instructor teaches
    let teachesAt = null;

    (data.districts || []).forEach(district => {
      district.schools?.forEach(school => {
        school.classes?.forEach(cls => {
          const isAssigned = cls.assignments?.some(
            a => a.profile?.id === instructorId &&
            (a.slotType === "instructor_1" || a.slotType === "instructor_2")
          );
          if (!isAssigned) return;

          // Check if this class is on the same day
          const dayOfSession = new Date(session.date + "T00:00:00").toLocaleDateString("en-US", { weekday: "short" });
          if (!cls.days?.includes(dayOfSession)) return;

          // Check time overlap
          // Note: hours_per_day available but not yet used for sophisticated overlap detection
          // Simple check: if same time, it's an overlap
          if (cls.time === session.cls.time) {
            teachesAt = `Teaching at ${school.name} at ${cls.time}`;
            return;
          }

          // TODO: More sophisticated time overlap check
        });
      });
    });

    return teachesAt;
  }

  // Format date for display
  function formatDate(dateStr) {
    if (!dateStr) return "";
    const d = new Date(dateStr + "T00:00:00");
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }

  // Handle sub assignment change
  function handleSubChange(sessionId, subId) {
    setSubAssignments(prev => ({
      ...prev,
      [sessionId]: subId,
    }));
  }

  // Handle save
  async function handleSave() {
    if (!selectedInstructor) {
      setError("Please select who is out");
      return;
    }

    if (affectedSessions.length === 0) {
      setError("No classes found in this date range");
      return;
    }

    setLoading(true);
    setError("");

    try {
      // Generate absence group ID for multi-day absences
      const absenceGroupId = crypto.randomUUID();

      // Build session changes
      const changes = affectedSessions
        .filter(session => !isOffDay(session))
        .map(session => {
          const subId = useSameSub ? sameSub : subAssignments[session.id];
          return {
            classId: session.classId,
            sessionDate: session.date,
            slotType: session.slotType,
            absentProfileId: selectedInstructor,
            subProfileId: subId || null,
            reason,
            note: note.trim() || null,
            absenceGroupId: mode === "several_days" ? absenceGroupId : null,
            notifiedOn: notifiedOn || null,
          };
        });

      if (changes.length > 0) {
        await createSessionChangesBulkAction(changes);
      }

      // Send notification emails to subs if enabled
      if (sendEmail) {
        // Group sessions by sub
        const sessionsBySub = {};
        for (const session of affectedSessions) {
          if (isOffDay(session)) continue;
          const subId = useSameSub ? sameSub : subAssignments[session.id];
          if (!subId) continue;

          if (!sessionsBySub[subId]) {
            sessionsBySub[subId] = [];
          }
          sessionsBySub[subId].push({
            date: session.date,
            time: session.cls.time,
            schoolName: session.cls.school?.name || "Unknown School",
            schoolAddress: session.cls.school?.address || null,
            program: session.cls.program || "Wellness",
          });
        }

        // Send emails to each sub via API
        const emailPromises = Object.entries(sessionsBySub).map(([subId, sessions]) => {
          const subInstructor = data.instructors.find(i => i.id === subId);
          if (!subInstructor?.email) return Promise.resolve();

          return fetch("/api/admin/schedule/send-sub-email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sub: subInstructor,
              absentInstructor: instructorObj,
              sessions,
            }),
          }).catch(err => {
            console.error(`Failed to send email to ${subInstructor.email}:`, err);
          });
        });

        await Promise.all(emailPromises);
      }

      await onSave();
    } catch (err) {
      console.error("Failed to save:", err);
      setError(err.message || "Failed to save");
    } finally {
      setLoading(false);
    }
  }

  // Count sessions still needing a sub
  const needsSubCount = affectedSessions.filter(s => {
    if (isOffDay(s)) return false;
    const subId = useSameSub ? sameSub : subAssignments[s.id];
    return !subId;
  }).length;

  if (!open) return null;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={e => e.stopPropagation()}>
        <div className={styles.header}>
          <h2>
            {instructorObj
              ? `Mark ${instructorObj.full_name.split(" ")[0]} out`
              : "Mark someone out"}
          </h2>
          <button className={styles.closeBtn} onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className={styles.content}>
          {error && <div className={styles.error}>{error}</div>}

          {/* Who's out + Duration */}
          <div className={styles.topRow}>
            <div className={styles.field}>
              <label>Who&apos;s out?</label>
              <select
                value={selectedInstructor}
                onChange={e => setSelectedInstructor(e.target.value)}
              >
                <option value="">Select instructor...</option>
                {instructorOptions.map(i => (
                  <option key={i.id} value={i.id}>{i.full_name}</option>
                ))}
              </select>
            </div>

          </div>

          {/* Reason */}
          <div className={styles.section}>
            <label>Reason (only admins see this)</label>
            <div className={styles.reasonChips}>
              {REASONS.map(r => (
                <button
                  key={r.value}
                  type="button"
                  className={`${styles.reasonChip} ${reason === r.value ? styles.active : ""}`}
                  onClick={() => setReason(r.value)}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <div className={styles.noteRow}>
              <input
                type="text"
                placeholder="Note (optional)"
                value={note}
                onChange={e => setNote(e.target.value)}
                className={styles.noteInput}
              />
              <div className={styles.notifiedField}>
                <label>They told us on</label>
                <input
                  type="date"
                  value={notifiedOn}
                  onChange={e => setNotifiedOn(e.target.value)}
                  max={getTodayString()}
                />
              </div>
            </div>
          </div>

          {/* Date range (several days mode) */}
          {mode === "several_days" && (
            <div className={styles.dateRow}>
              <div className={styles.field}>
                <label>First day out</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                />
              </div>
              <div className={styles.field}>
                <label>Last day out</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  min={startDate}
                />
              </div>
            </div>
          )}

          {/* Affected sessions */}
          {selectedInstructor && affectedSessions.length > 0 && (
            <div className={styles.sessionsSection}>
              <div className={styles.sessionsHeader}>
                <span>
                  {instructorObj?.full_name?.split(" ")[0] || "They"} {mode === "one_day" ? "has" : "have"}{" "}
                  {affectedSessions.filter(s => !isOffDay(s)).length} class
                  {affectedSessions.filter(s => !isOffDay(s)).length !== 1 ? "es" : ""} in these dates
                </span>
                {mode === "several_days" && affectedSessions.length > 1 && (
                  <div className={styles.sameSubToggle}>
                    <label>
                      <input
                        type="checkbox"
                        checked={useSameSub}
                        onChange={e => setUseSameSub(e.target.checked)}
                      />
                      Same sub for all
                    </label>
                    {useSameSub && (
                      <select
                        value={sameSub}
                        onChange={e => setSameSub(e.target.value)}
                        className={styles.sameSubSelect}
                      >
                        <option value="">Pick sub...</option>
                        {instructorOptions
                          .filter(i => i.id !== selectedInstructor)
                          .map(i => (
                            <option key={i.id} value={i.id}>{i.full_name}</option>
                          ))}
                      </select>
                    )}
                  </div>
                )}
              </div>

              <div className={styles.sessionsList}>
                {groupedSessions.map((item) => {
                  if (item.type === "block") {
                    // Render block group
                    const { blockKey, group } = item;
                    const checkedCount = group.sessions.filter(s => isBlockSessionChecked(blockKey, s.id)).length;
                    const allChecked = checkedCount === group.sessions.length;
                    const timeRange = formatBlockTimeRange(group.block);
                    const { free, unavailable, partiallyAvailable } = getAvailableSubsForBlock(group);

                    // Get a shared sub for the whole block (if one is set for any session)
                    const blockSubKey = `block-${blockKey}`;
                    const blockSub = useSameSub ? sameSub : subAssignments[blockSubKey];

                    return (
                      <div key={blockKey} className={styles.blockGroup}>
                        {/* Block header */}
                        <div className={styles.blockGroupHeader}>
                          <input
                            type="checkbox"
                            checked={allChecked}
                            onChange={e => toggleAllBlockSessions(blockKey, e.target.checked)}
                            className={styles.blockCheckbox}
                          />
                          <div className={styles.blockGroupInfo}>
                            <span className={styles.sessionDate}>{formatDate(group.date)}</span>
                            <span className={styles.blockGroupLabel}>
                              Back to back · {group.sessions.length} classes · {timeRange}
                            </span>
                            <span className={styles.blockGroupNote}>
                              {instructorObj?.full_name?.split(" ")[0]} teaches both classes. One sub covers both.
                            </span>
                          </div>
                          {!useSameSub && (
                            <select
                              value={blockSub || ""}
                              onChange={e => {
                                // Set the same sub for all sessions in the block
                                const subId = e.target.value;
                                handleSubChange(blockSubKey, subId);
                                for (const session of group.sessions) {
                                  handleSubChange(session.id, subId);
                                }
                              }}
                              className={`${styles.subSelect} ${!blockSub ? styles.needsSub : ""}`}
                            >
                              <option value="">
                                {blockSub ? "No sub" : "Pick sub for both"}
                              </option>
                              {free.length > 0 && (
                                <optgroup label="Free for entire block">
                                  {free.map(({ instructor, sameDistrict }) => (
                                    <option key={instructor.id} value={instructor.id}>
                                      {instructor.full_name}
                                      {sameDistrict ? "" : " (different district)"}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              {partiallyAvailable && partiallyAvailable.length > 0 && (
                                <optgroup label="Partly / Not free">
                                  {partiallyAvailable.map(({ instructor, reason }) => (
                                    <option key={instructor.id} value={instructor.id} disabled>
                                      {instructor.full_name} - {reason}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              {unavailable.length > 0 && (
                                <optgroup label="Can't sub">
                                  {unavailable.map(({ instructor, reason }) => (
                                    <option key={instructor.id} value={instructor.id} disabled>
                                      {instructor.full_name} - {reason}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                            </select>
                          )}
                        </div>

                        {/* Individual sessions in block (expandable) */}
                        <div className={styles.blockGroupSessions}>
                          {group.sessions.map(session => (
                            <div
                              key={session.id}
                              className={`${styles.blockSessionRow} ${!isBlockSessionChecked(blockKey, session.id) ? styles.unchecked : ""}`}
                            >
                              <input
                                type="checkbox"
                                checked={isBlockSessionChecked(blockKey, session.id)}
                                onChange={() => toggleBlockSession(blockKey, session.id)}
                                className={styles.sessionCheckbox}
                              />
                              <span className={styles.blockSessionTime}>{session.cls.time}</span>
                              <span className={styles.blockSessionInfo}>
                                {session.cls.school?.name} · {session.cls.program || "Wellness"}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  } else {
                    // Render standalone session
                    const session = item.session;
                    const isOff = isOffDay(session);
                    const { free, unavailable } = getAvailableSubs(session);
                    const currentSub = useSameSub ? sameSub : subAssignments[session.id];

                    return (
                      <div
                        key={session.id}
                        className={`${styles.sessionCard} ${isOff ? styles.offDay : ""}`}
                      >
                        <div className={styles.sessionInfo}>
                          <span className={styles.sessionDate}>{formatDate(session.date)}</span>
                          <span className={styles.sessionClass}>
                            {session.cls.school?.name} · {session.cls.program || "Wellness"} {session.cls.time}
                          </span>
                          {session.coInstructor && (
                            <span className={styles.coTeacher}>
                              with {session.coInstructor.full_name?.split(" ")[0]}
                            </span>
                          )}
                        </div>

                        {isOff ? (
                          <span className={styles.noClassLabel}>No class</span>
                        ) : !useSameSub ? (
                          <select
                            value={currentSub || ""}
                            onChange={e => handleSubChange(session.id, e.target.value)}
                            className={`${styles.subSelect} ${!currentSub ? styles.needsSub : ""}`}
                          >
                            <option value="">
                              {currentSub ? "No sub" : "Needs a sub"}
                            </option>
                            {free.length > 0 && (
                              <optgroup label="Free then">
                                {free.map(({ instructor, sameDistrict }) => (
                                  <option key={instructor.id} value={instructor.id}>
                                    {instructor.full_name}
                                    {sameDistrict ? "" : " (different district)"}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {unavailable.length > 0 && (
                              <optgroup label="Can't sub">
                                {unavailable.map(({ instructor, reason }) => (
                                  <option key={instructor.id} value={instructor.id} disabled>
                                    {instructor.full_name} - {reason}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        ) : (
                          <span className={styles.sameSubNote}>
                            {sameSub
                              ? instructorOptions.find(i => i.id === sameSub)?.full_name
                              : "Using same sub"}
                          </span>
                        )}
                      </div>
                    );
                  }
                })}
              </div>

              <p className={styles.saveNote}>
                You can save now and pick the rest later.
              </p>
            </div>
          )}

          {/* Email notification checkbox */}
          {selectedInstructor && affectedSessions.some(s => {
            if (isOffDay(s)) return false;
            const subId = useSameSub ? sameSub : subAssignments[s.id];
            return !!subId;
          }) && (
            <label className={styles.emailCheckbox}>
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={e => setSendEmail(e.target.checked)}
              />
              Email subs about their assignments
            </label>
          )}
        </div>

        <div className={styles.footer}>
          {needsSubCount > 0 && (
            <span className={styles.needsSubWarning}>
              {needsSubCount} class{needsSubCount !== 1 ? "es" : ""} still need{needsSubCount === 1 ? "s" : ""} a sub
            </span>
          )}
          <div className={styles.footerButtons}>
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="button"
              className={styles.saveBtn}
              onClick={handleSave}
              disabled={loading || !selectedInstructor}
            >
              {loading ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
