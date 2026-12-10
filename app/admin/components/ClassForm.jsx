"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import styles from "./ClassForm.module.css";
import { createClassWithProgramAction, updateClassAction, addToDraftAction } from "@/lib/schedule/actions";
import { computeClassOccurrences } from "@/lib/schedule/occurrences";
import { PROGRAMS } from "@/lib/programs";
import { slotsForClass, slotLabel } from "@/lib/schedule/slots";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Get initials from a name
function getInitials(name) {
  if (!name) return "?";
  const parts = name.split(" ").filter(Boolean);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

// Avatar colors for instructors
const AVATAR_COLORS = [
  { bg: "#DDF0F3", text: "#1F6F7E" },
  { bg: "#E7EFFC", text: "#1F3168" },
  { bg: "#FDEBD9", text: "#9A5B12" },
  { bg: "#E8F3E8", text: "#2F7A2A" },
  { bg: "#F3E8F3", text: "#7A2A7A" },
];

function getAvatarColor(id) {
  if (!id) return AVATAR_COLORS[0];
  const hash = id.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

// Generate time options from 6:00 AM to 8:00 PM in 15-minute increments
function generateTimeOptions() {
  const options = [];
  for (let hour = 6; hour <= 20; hour++) {
    for (let min = 0; min < 60; min += 15) {
      const h = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
      const period = hour >= 12 ? "PM" : "AM";
      const display = `${h}:${min.toString().padStart(2, "0")} ${period}`;
      const value = `${hour.toString().padStart(2, "0")}:${min.toString().padStart(2, "0")}`;
      options.push({ display, value, minutes: hour * 60 + min });
    }
  }
  return options;
}

const TIME_OPTIONS = generateTimeOptions();

// Convert "7:20 AM" to "07:20"
function to24HourFormat(timeStr) {
  if (!timeStr) return "";
  const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!match) return timeStr;
  let hours = parseInt(match[1], 10);
  const minutes = match[2];
  const period = match[3].toUpperCase();
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return `${hours.toString().padStart(2, "0")}:${minutes}`;
}

// Convert "07:20" to "7:20 AM"
function to12HourFormat(value) {
  if (!value) return "";
  const [hoursStr, minutes] = value.split(":");
  let hours = parseInt(hoursStr, 10);
  const period = hours >= 12 ? "PM" : "AM";
  if (hours > 12) hours -= 12;
  if (hours === 0) hours = 12;
  return `${hours}:${minutes} ${period}`;
}

// Calculate duration in minutes
function calculateDuration(startValue, endValue) {
  if (!startValue || !endValue) return 0;
  const startOpt = TIME_OPTIONS.find(o => o.value === startValue);
  const endOpt = TIME_OPTIONS.find(o => o.value === endValue);
  if (!startOpt || !endOpt) return 0;
  return endOpt.minutes - startOpt.minutes;
}

// Format duration for display
function formatDuration(minutes) {
  if (minutes <= 0) return "";
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return hrs === 1 ? "1 hr" : `${hrs} hrs`;
  return `${hrs} hr ${mins} min`;
}

// Get end time options (only times after start)
function getEndTimeOptions(startValue) {
  if (!startValue) return TIME_OPTIONS;
  const startOpt = TIME_OPTIONS.find(o => o.value === startValue);
  if (!startOpt) return TIME_OPTIONS;
  return TIME_OPTIONS.filter(o => o.minutes > startOpt.minutes);
}

export default function ClassForm({
  mode = "add", // "add" or "edit"
  existingClass = null,
  districts = [],
  holidays = [],
  programOffDays = [],
  instructors: _instructors = [], // Will be used for instructor assignment
  prefilledDistrictId = null,
  prefilledSchoolId = null,
  prefilledDay = null,
  onClose,
  onSave,
}) {
  const panelRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // WHERE
  const [districtId, setDistrictId] = useState(prefilledDistrictId || existingClass?.district_id || "");
  const [schoolId, setSchoolId] = useState(prefilledSchoolId || existingClass?.school_id || "");

  // WHAT
  const [program, setProgram] = useState(existingClass?.program || "wellness");
  const [instructorsNeeded, setInstructorsNeeded] = useState(existingClass?.instructors_needed || 1);

  // WHEN
  const [selectedDays, setSelectedDays] = useState(existingClass?.days || (prefilledDay ? [prefilledDay] : []));
  const [sameTimeEveryDay, setSameTimeEveryDay] = useState(
    !existingClass?.day_times || Object.keys(existingClass?.day_times || {}).length === 0
  );

  // Single time (when sameTimeEveryDay is true)
  const [startTime, setStartTime] = useState(() => {
    if (existingClass?.time) return to24HourFormat(existingClass.time);
    return "14:00"; // Default 2:00 PM
  });
  const [endTime, setEndTime] = useState(() => {
    if (existingClass?.end_time) return to24HourFormat(existingClass.end_time);
    return "15:00"; // Default 3:00 PM
  });

  // Per-day times (when sameTimeEveryDay is false)
  const [perDayTimes, setPerDayTimes] = useState(() => {
    if (existingClass?.day_times) {
      const result = {};
      for (const [day, times] of Object.entries(existingClass.day_times)) {
        result[day] = {
          start: to24HourFormat(times.time || ""),
          end: to24HourFormat(times.end_time || ""),
        };
      }
      return result;
    }
    return {};
  });

  // Dates
  const [startDate, setStartDate] = useState(existingClass?.start_date || "");
  const [endDate, setEndDate] = useState(existingClass?.end_date || "");

  // INSTRUCTORS
  const [sameInstructorsEveryDay, setSameInstructorsEveryDay] = useState(true);
  // Draft assignments: { [slot]: { all: instructorId, Mon: instructorId, Tue: instructorId, ... } }
  const [draftAssignments, setDraftAssignments] = useState(() => {
    // Initialize from existing assignments if editing
    if (existingClass?.assignments) {
      const result = {};
      for (const a of existingClass.assignments) {
        const slot = a.slotType;
        if (!result[slot]) result[slot] = {};
        if (a.weekday) {
          result[slot][a.weekday] = a.profile?.id;
        } else {
          result[slot].all = a.profile?.id;
        }
      }
      // Check if assignments vary by day
      const hasPerDayAssignments = existingClass.assignments.some(a => a.weekday);
      if (hasPerDayAssignments) {
        setSameInstructorsEveryDay(false);
      }
      return result;
    }
    return {};
  });
  const [instructorPickerOpen, setInstructorPickerOpen] = useState(null); // { slot, day } or null

  // Schools for selected district
  const schoolsForDistrict = useMemo(() => {
    if (!districtId) return [];
    const district = districts.find(d => d.id === districtId);
    return (district?.schools || []).sort((a, b) => a.name.localeCompare(b.name));
  }, [districtId, districts]);

  // Selected district
  const selectedDistrict = useMemo(() => {
    return districts.find(d => d.id === districtId);
  }, [districtId, districts]);

  // Filter holidays for selected school
  const applicableHolidays = useMemo(() => {
    return holidays.filter(h => {
      if (h.district_id === null && h.school_id === null) return true;
      if (h.district_id === districtId && h.school_id === null) return true;
      if (h.school_id === schoolId) return true;
      return false;
    });
  }, [holidays, districtId, schoolId]);

  // Filter program off days
  const relevantOffDays = useMemo(() => {
    return programOffDays.filter(od => od.program === program);
  }, [programOffDays, program]);

  // Session preview
  const sessionPreview = useMemo(() => {
    if (!startDate || selectedDays.length === 0 || !endDate) return null;

    const classTime = sameTimeEveryDay ? to12HourFormat(startTime) :
      (perDayTimes[selectedDays[0]]?.start ? to12HourFormat(perDayTimes[selectedDays[0]].start) : "");

    return computeClassOccurrences({
      startDate,
      days: selectedDays,
      targetSessions: null,
      holidays: applicableHolidays,
      programOffDays: relevantOffDays,
      classTime,
      rangeEnd: endDate,
    });
  }, [startDate, endDate, selectedDays, applicableHolidays, relevantOffDays, sameTimeEveryDay, startTime, perDayTimes]);

  // Skipped days summary
  const skippedSummary = useMemo(() => {
    if (!sessionPreview?.skipped?.length) return null;
    const count = sessionPreview.skipped.length;
    const examples = sessionPreview.skipped.slice(0, 2).map(s => {
      const d = new Date(s.date + "T12:00:00");
      return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} (${s.reason})`;
    });
    if (count > 2) examples.push(`+${count - 2} more`);
    return `Skips ${count} program off day${count > 1 ? "s" : ""}: ${examples.join(", ")}`;
  }, [sessionPreview]);

  // Handle district change
  const handleDistrictChange = (newDistrictId) => {
    setDistrictId(newDistrictId);
    setSchoolId("");
  };

  // Toggle day selection
  const toggleDay = (day) => {
    setSelectedDays(prev => {
      const newDays = prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day];
      // Initialize per-day time for new day
      if (!prev.includes(day) && !perDayTimes[day]) {
        setPerDayTimes(p => ({
          ...p,
          [day]: { start: startTime, end: endTime },
        }));
      }
      return newDays;
    });
  };

  // Update per-day time
  const updatePerDayTime = (day, field, value) => {
    setPerDayTimes(prev => ({
      ...prev,
      [day]: {
        ...prev[day],
        [field]: value,
      },
    }));
  };

  // Build day_times payload for submission
  const buildDayTimesPayload = () => {
    if (sameTimeEveryDay || selectedDays.length === 0) return null;

    const result = {};
    for (const day of selectedDays) {
      const dayStart = perDayTimes[day]?.start || startTime;
      const dayEnd = perDayTimes[day]?.end || endTime;
      result[day] = {
        time: to12HourFormat(dayStart),
        end_time: to12HourFormat(dayEnd),
      };
    }
    return result;
  };

  // Calculate hours per day for payroll
  const calculateHoursPerDay = () => {
    if (sameTimeEveryDay) {
      return calculateDuration(startTime, endTime) / 60;
    }
    // Use first day's duration
    const firstDay = selectedDays[0];
    if (firstDay && perDayTimes[firstDay]) {
      return calculateDuration(perDayTimes[firstDay].start, perDayTimes[firstDay].end) / 60;
    }
    return 1;
  };

  // Get instructor slots based on instructorsNeeded
  const slots = useMemo(() => {
    return slotsForClass({ instructors_needed: instructorsNeeded });
  }, [instructorsNeeded]);

  // Get instructor for a slot on a specific day
  const getInstructorForSlot = (slot, day = null) => {
    const slotAssignments = draftAssignments[slot] || {};
    // If same instructors every day, use 'all'
    if (sameInstructorsEveryDay) {
      const instructorId = slotAssignments.all;
      return _instructors.find(i => i.id === instructorId) || null;
    }
    // Otherwise, look for day-specific assignment
    const instructorId = slotAssignments[day] || slotAssignments.all;
    return _instructors.find(i => i.id === instructorId) || null;
  };

  // Set instructor for a slot
  const setInstructorForSlot = (slot, day, instructorId) => {
    setDraftAssignments(prev => {
      const slotAssignments = { ...prev[slot] } || {};
      if (sameInstructorsEveryDay || day === "all") {
        slotAssignments.all = instructorId;
      } else {
        slotAssignments[day] = instructorId;
      }
      return { ...prev, [slot]: slotAssignments };
    });
    setInstructorPickerOpen(null);
  };

  // Clear instructor for a slot
  const clearInstructorForSlot = (slot, day) => {
    setDraftAssignments(prev => {
      const slotAssignments = { ...prev[slot] } || {};
      if (sameInstructorsEveryDay || day === "all") {
        delete slotAssignments.all;
      } else {
        delete slotAssignments[day];
      }
      return { ...prev, [slot]: slotAssignments };
    });
  };

  // Check if assignments differ by day
  const assignmentsDifferByDay = useMemo(() => {
    if (sameInstructorsEveryDay || selectedDays.length <= 1) return false;
    for (const slot of slots) {
      const slotAssignments = draftAssignments[slot] || {};
      const instructorIds = selectedDays.map(day => slotAssignments[day] || slotAssignments.all);
      const uniqueIds = [...new Set(instructorIds.filter(Boolean))];
      if (uniqueIds.length > 1) return true;
    }
    return false;
  }, [sameInstructorsEveryDay, selectedDays, slots, draftAssignments]);

  // Get time display for a day (for grid header)
  const getTimeForDay = (day) => {
    if (sameTimeEveryDay) {
      return to12HourFormat(startTime).replace(":00", "").replace(" ", "");
    }
    const dayTime = perDayTimes[day]?.start || startTime;
    return to12HourFormat(dayTime).replace(":00", "").replace(" ", "");
  };

  // Validation
  const validate = () => {
    if (!districtId) return "Please select a district";
    if (!schoolId) return "Please select a school";
    if (selectedDays.length === 0) return "Please select at least one day";
    if (!startDate) return "Please select a start date";
    if (!endDate) return "Please select an end date";
    if (endDate < startDate) return "End date must be after start date";

    if (sameTimeEveryDay) {
      if (!startTime) return "Please select a start time";
      if (!endTime) return "Please select an end time";
      if (calculateDuration(startTime, endTime) <= 0) return "End time must be after start time";
    } else {
      for (const day of selectedDays) {
        const dayTimes = perDayTimes[day];
        if (!dayTimes?.start) return `Please select a start time for ${day}`;
        if (!dayTimes?.end) return `Please select an end time for ${day}`;
        if (calculateDuration(dayTimes.start, dayTimes.end) <= 0) {
          return `End time must be after start time for ${day}`;
        }
      }
    }

    if (sessionPreview?.occurrences?.length === 0) {
      return "No sessions would be scheduled between these dates";
    }

    return null;
  };

  // Handle submit
  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const primaryTime = sameTimeEveryDay
        ? to12HourFormat(startTime)
        : to12HourFormat(perDayTimes[selectedDays[0]]?.start || startTime);

      const primaryEndTime = sameTimeEveryDay
        ? to12HourFormat(endTime)
        : to12HourFormat(perDayTimes[selectedDays[0]]?.end || endTime);

      const dayTimesPayload = buildDayTimesPayload();
      const hoursPerDay = calculateHoursPerDay();

      // Calculate target sessions from preview
      let targetSessions = null;
      if (sessionPreview?.occurrences?.length > 0) {
        const countsByDay = {};
        sessionPreview.occurrences.forEach(occ => {
          countsByDay[occ.weekday] = (countsByDay[occ.weekday] || 0) + 1;
        });
        targetSessions = Math.max(...Object.values(countsByDay));
      }

      let newClassId = null;

      if (mode === "add") {
        const result = await createClassWithProgramAction({
          schoolId,
          program,
          days: selectedDays,
          time: primaryTime,
          endTime: primaryEndTime,
          dayTimes: dayTimesPayload,
          startDate,
          endDate,
          targetSessions,
          hoursPerDay,
          instructorsNeeded,
          isReviewDay: false,
        });
        newClassId = result?.id;

        // Create draft assignments for any instructors selected during creation
        if (newClassId && Object.keys(draftAssignments).length > 0) {
          for (const [slot, assignments] of Object.entries(draftAssignments)) {
            if (sameInstructorsEveryDay && assignments.all) {
              // Same instructor every day - create one draft without weekday
              await addToDraftAction(newClassId, slot, assignments.all, "assign", null);
            } else {
              // Different instructors per day - create draft for each day
              for (const [day, instructorId] of Object.entries(assignments)) {
                if (day !== "all" && instructorId) {
                  await addToDraftAction(newClassId, slot, instructorId, "assign", day);
                }
              }
              // Also check 'all' as fallback for days without specific assignment
              if (assignments.all) {
                // Only create 'all' draft if there are no per-day assignments
                const hasPerDay = Object.entries(assignments).some(([k, v]) => k !== "all" && v);
                if (!hasPerDay) {
                  await addToDraftAction(newClassId, slot, assignments.all, "assign", null);
                }
              }
            }
          }
        }
      } else {
        await updateClassAction(existingClass.id, {
          program,
          days: selectedDays,
          time: primaryTime,
          endTime: primaryEndTime,
          dayTimes: dayTimesPayload,
          startDate,
          endDate,
          hoursPerDay,
          instructorsNeeded,
        });
      }

      await onSave?.();
      onClose?.();
    } catch (err) {
      setError(err.message || "Failed to save class");
    } finally {
      setLoading(false);
    }
  };

  // Close on escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !loading) onClose?.();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, loading]);

  // Render instructor chip for a slot
  const renderInstructorChip = (slot, day) => {
    const instructor = getInstructorForSlot(slot, day);

    if (!instructor) {
      return (
        <button
          type="button"
          className={styles.chipEmpty}
          onClick={() => setInstructorPickerOpen({ slot, day })}
          disabled={loading}
        >
          + Add
        </button>
      );
    }

    const color = getAvatarColor(instructor.id);
    return (
      <div className={styles.chip}>
        <span className={styles.chipAvatar} style={{ background: color.bg, color: color.text }}>
          {getInitials(instructor.full_name)}
        </span>
        <span className={styles.chipName}>{instructor.full_name?.split(" ")[0]}</span>
        <button
          type="button"
          className={styles.chipRemove}
          onClick={() => clearInstructorForSlot(slot, day)}
          disabled={loading}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M18 6L6 18M6 6l12 12"/>
          </svg>
        </button>
      </div>
    );
  };

  return (
    <div className={styles.panel} ref={panelRef}>
      <div className={styles.header}>
        <h2>{mode === "add" ? "Add class" : "Edit class"}</h2>
        <button className={styles.closeBtn} onClick={onClose} disabled={loading}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M18 6L6 18M6 6l12 12"/>
          </svg>
        </button>
      </div>

      <form className={styles.body} onSubmit={handleSubmit}>
        {error && <div className={styles.error}>{error}</div>}

        {/* WHERE */}
        <div className={styles.section}>
          <div className={styles.sectionLabel}>WHERE</div>
          <div className={styles.row}>
            <div className={styles.field}>
              <label>District</label>
              <select
                className={styles.select}
                value={districtId}
                onChange={(e) => handleDistrictChange(e.target.value)}
                disabled={loading || (mode === "edit" && existingClass)}
              >
                <option value="">Select district...</option>
                {districts.map(d => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label>School</label>
              <select
                className={`${styles.select} ${!districtId ? styles.disabled : ""}`}
                value={schoolId}
                onChange={(e) => setSchoolId(e.target.value)}
                disabled={loading || !districtId || (mode === "edit" && existingClass)}
              >
                <option value="">Select school...</option>
                {schoolsForDistrict.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              {districtId && schoolsForDistrict.length > 0 && (
                <div className={styles.hint}>
                  {schoolsForDistrict.length} school{schoolsForDistrict.length !== 1 ? "s" : ""} in {selectedDistrict?.name}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* WHAT */}
        <div className={styles.section}>
          <div className={styles.sectionLabel}>WHAT</div>
          <div className={styles.row}>
            <div className={styles.field}>
              <label>Program</label>
              <select
                className={styles.select}
                value={program}
                onChange={(e) => setProgram(e.target.value)}
                disabled={loading}
              >
                {PROGRAMS.map(p => (
                  <option key={p.key} value={p.key}>{p.label}</option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label>Instructors needed</label>
              <div className={styles.segmented}>
                {[1, 2, 3, 4].map(n => (
                  <button
                    key={n}
                    type="button"
                    className={`${styles.segmentBtn} ${instructorsNeeded === n ? styles.segmentBtnActive : ""}`}
                    onClick={() => setInstructorsNeeded(n)}
                    disabled={loading}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* WHEN */}
        <div className={styles.section}>
          <div className={styles.sectionLabel}>WHEN</div>

          <label>Days</label>
          <div className={styles.days}>
            {DAYS.map(day => (
              <button
                key={day}
                type="button"
                className={`${styles.dayBtn} ${selectedDays.includes(day) ? styles.dayBtnActive : ""}`}
                onClick={() => toggleDay(day)}
                disabled={loading}
              >
                {day}
              </button>
            ))}
          </div>

          {selectedDays.length > 1 && (
            <div className={styles.toggle}>
              <button
                type="button"
                className={`${styles.switch} ${sameTimeEveryDay ? "" : styles.switchOff}`}
                onClick={() => setSameTimeEveryDay(!sameTimeEveryDay)}
                disabled={loading}
              />
              <span>Same time every day</span>
            </div>
          )}

          {sameTimeEveryDay ? (
            selectedDays.length > 0 && (
              <div className={styles.timeRow}>
                <div className={styles.field} style={{ flex: 1 }}>
                  <select
                    className={styles.select}
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    disabled={loading}
                  >
                    {TIME_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.display}</option>
                    ))}
                  </select>
                </div>
                <div className={styles.field} style={{ flex: 1 }}>
                  <select
                    className={styles.select}
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    disabled={loading}
                  >
                    {getEndTimeOptions(startTime).map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.display}</option>
                    ))}
                  </select>
                </div>
                <span className={styles.duration}>
                  {formatDuration(calculateDuration(startTime, endTime))}
                </span>
              </div>
            )
          ) : selectedDays.length > 0 && (
            <div className={styles.perDayTimes}>
              {selectedDays.map(day => {
                const dayTimes = perDayTimes[day] || { start: startTime, end: endTime };
                return (
                  <div key={day} className={styles.dayTimeRow}>
                    <b>{day}</b>
                    <select
                      className={styles.select}
                      value={dayTimes.start}
                      onChange={(e) => updatePerDayTime(day, "start", e.target.value)}
                      disabled={loading}
                    >
                      {TIME_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.display}</option>
                      ))}
                    </select>
                    <select
                      className={styles.select}
                      value={dayTimes.end}
                      onChange={(e) => updatePerDayTime(day, "end", e.target.value)}
                      disabled={loading}
                    >
                      {getEndTimeOptions(dayTimes.start).map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.display}</option>
                      ))}
                    </select>
                    <span className={styles.duration}>
                      {formatDuration(calculateDuration(dayTimes.start, dayTimes.end))}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className={styles.row} style={{ marginTop: 10 }}>
            <div className={styles.field}>
              <label>Start date</label>
              <input
                type="date"
                className={styles.input}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                disabled={loading}
              />
            </div>
            <div className={styles.field}>
              <label>End date</label>
              <input
                type="date"
                className={styles.input}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                min={startDate}
                disabled={loading}
              />
            </div>
          </div>

          {sessionPreview && sessionPreview.occurrences.length > 0 && (
            <div className={styles.hint}>
              {sessionPreview.occurrences.length} sessions · {Math.ceil(sessionPreview.occurrences.length / selectedDays.length)} weeks
              {skippedSummary && ` · ${skippedSummary}`}
            </div>
          )}
        </div>

        {/* INSTRUCTORS section */}
        <div className={styles.section}>
          <div className={styles.sectionLabelOptional}>
            <span className={styles.sectionLabel}>INSTRUCTORS</span>
            <span className={styles.optional}>optional, saved as a draft</span>
          </div>

          {selectedDays.length > 1 && (
            <div className={styles.toggle} style={{ marginTop: 0 }}>
              <button
                type="button"
                className={`${styles.switch} ${sameInstructorsEveryDay ? "" : styles.switchOff}`}
                onClick={() => setSameInstructorsEveryDay(!sameInstructorsEveryDay)}
                disabled={loading}
              />
              <span>Same instructors every day</span>
            </div>
          )}

          {selectedDays.length > 0 && (
            <div className={styles.instructorGrid}>
              {/* Header row */}
              <div className={styles.gridRow}>
                <div className={styles.gridSlotLabel}></div>
                {sameInstructorsEveryDay ? (
                  <div className={styles.gridCell}>All days</div>
                ) : (
                  selectedDays.map(day => (
                    <div key={day} className={styles.gridCell}>
                      {day.toUpperCase()} {getTimeForDay(day)}
                    </div>
                  ))
                )}
              </div>

              {/* Slot rows */}
              {slots.map(slot => (
                <div key={slot} className={styles.gridRow}>
                  <div className={styles.gridSlotLabel}>{slotLabel(slot)}</div>
                  {sameInstructorsEveryDay ? (
                    <div className={styles.gridCell}>
                      {renderInstructorChip(slot, "all")}
                    </div>
                  ) : (
                    selectedDays.map(day => (
                      <div key={day} className={styles.gridCell}>
                        {renderInstructorChip(slot, day)}
                      </div>
                    ))
                  )}
                </div>
              ))}
            </div>
          )}

          {assignmentsDifferByDay && (
            <div className={styles.hint}>
              Instructors differ by day. Each day will have its assigned instructor.
            </div>
          )}
        </div>

        {/* Instructor Picker */}
        {instructorPickerOpen && (
          <div className={styles.pickerOverlay} onClick={() => setInstructorPickerOpen(null)}>
            <div className={styles.picker} onClick={e => e.stopPropagation()}>
              <div className={styles.pickerHeader}>
                <span>Select instructor for {slotLabel(instructorPickerOpen.slot)}</span>
                <button onClick={() => setInstructorPickerOpen(null)}>Cancel</button>
              </div>
              <div className={styles.pickerList}>
                {_instructors.length === 0 ? (
                  <p className={styles.pickerEmpty}>No instructors available</p>
                ) : (
                  _instructors.map(instructor => {
                    const color = getAvatarColor(instructor.id);
                    return (
                      <button
                        key={instructor.id}
                        className={styles.pickerItem}
                        onClick={() => setInstructorForSlot(instructorPickerOpen.slot, instructorPickerOpen.day, instructor.id)}
                      >
                        <span className={styles.pickerAvatar} style={{ background: color.bg, color: color.text }}>
                          {getInitials(instructor.full_name)}
                        </span>
                        <span>{instructor.full_name}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </form>

      <div className={styles.footer}>
        <span className={styles.footerNote}>
          Instructors are not notified until you send assignments.
        </span>
        <div className={styles.footerActions}>
          <button
            type="button"
            className={styles.cancelBtn}
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="submit"
            className={styles.submitBtn}
            onClick={handleSubmit}
            disabled={loading}
          >
            {loading ? "Saving..." : mode === "add" ? "Add class" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
