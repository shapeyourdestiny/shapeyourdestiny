"use client";

import { useState, useEffect, useMemo } from "react";
import styles from "./AddClassModal.module.css";
import { createClassWithProgramAction } from "@/lib/schedule/actions";
import { computeClassOccurrences, formatDateDisplay, formatDateFull } from "@/lib/schedule/occurrences";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PROGRAMS = [
  { value: "wellness", label: "Youth Wellness Program" },
  { value: "soccer", label: "Intramural Soccer" },
];

// Get the next occurrence of a specific weekday from today
function getNextWeekday(weekdays) {
  if (!weekdays || weekdays.length === 0) return "";

  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const today = new Date();
  const todayDay = today.getDay();

  // Find the nearest upcoming selected weekday
  let minDays = 7;
  weekdays.forEach((day) => {
    const targetDay = dayMap[day];
    let daysUntil = (targetDay - todayDay + 7) % 7;
    if (daysUntil === 0) daysUntil = 7; // Skip today, go to next week
    if (daysUntil < minDays) minDays = daysUntil;
  });

  const nextDate = new Date(today);
  nextDate.setDate(nextDate.getDate() + minDays);

  const y = nextDate.getFullYear();
  const m = String(nextDate.getMonth() + 1).padStart(2, "0");
  const d = String(nextDate.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function AddClassModal({ open, onClose, data, onDataChange }) {
  // Form state
  const [program, setProgram] = useState("wellness");
  const [districtId, setDistrictId] = useState("");
  const [schoolId, setSchoolId] = useState("");
  const [selectedDays, setSelectedDays] = useState([]);
  const [time, setTime] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isOngoing, setIsOngoing] = useState(false);

  // Per-day times state
  const [sameTimeEveryDay, setSameTimeEveryDay] = useState(true);
  const [perDayTimes, setPerDayTimes] = useState({}); // { "Tue": { time: "12:00pm", endTime: "2:00pm" }, ... }

  // Off days state
  const [offDays, setOffDays] = useState([]);
  const [newOffDayDate, setNewOffDayDate] = useState("");
  const [newOffDayReason, setNewOffDayReason] = useState("");
  const [offDaysLoading, setOffDaysLoading] = useState(false);

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Get schools for selected district
  const schoolsForDistrict = useMemo(() => {
    if (!districtId) return [];
    const district = (data.districts || []).find((d) => d.id === districtId);
    return district?.schools || [];
  }, [districtId, data.districts]);

  // Fetch off days when program changes
  useEffect(() => {
    if (!open || !program) return;

    const fetchOffDays = async () => {
      setOffDaysLoading(true);
      try {
        const res = await fetch(`/api/admin/program-off-days?program=${program}`);
        if (res.ok) {
          const data = await res.json();
          setOffDays(data);
        }
      } catch (err) {
        console.error("Failed to fetch off days:", err);
      } finally {
        setOffDaysLoading(false);
      }
    };

    fetchOffDays();
  }, [open, program]);

  // Filter holidays to those applicable to the selected school
  // Includes: global holidays, district holidays, and school-specific holidays
  const applicableHolidays = useMemo(() => {
    return (data.holidays || []).filter(h => {
      // Global holiday (applies to all)
      if (h.district_id === null && h.school_id === null) return true;
      // District-specific holiday (applies to all schools in district)
      if (h.district_id === districtId && h.school_id === null) return true;
      // School-specific holiday
      if (h.school_id === schoolId) return true;
      return false;
    });
  }, [data.holidays, districtId, schoolId]);

  // Get the class time for preview (use first day's time for AM/PM checking if per-day times)
  const classTimeForPreview = useMemo(() => {
    if (sameTimeEveryDay) return time;
    const firstDay = selectedDays[0];
    if (firstDay && perDayTimes[firstDay]) {
      return perDayTimes[firstDay].time;
    }
    return time;
  }, [sameTimeEveryDay, time, selectedDays, perDayTimes]);

  // Compute preview - calculate sessions between start and end date
  const preview = useMemo(() => {
    if (!startDate || selectedDays.length === 0) {
      return null;
    }

    if (isOngoing) {
      // For ongoing, show next 3 months preview
      const threeMonthsOut = new Date();
      threeMonthsOut.setMonth(threeMonthsOut.getMonth() + 3);
      const rangeEnd = `${threeMonthsOut.getFullYear()}-${String(threeMonthsOut.getMonth() + 1).padStart(2, "0")}-${String(threeMonthsOut.getDate()).padStart(2, "0")}`;

      return computeClassOccurrences({
        startDate,
        days: selectedDays,
        targetSessions: null,
        holidays: applicableHolidays,
        programOffDays: offDays,
        classTime: classTimeForPreview,
        rangeEnd,
      });
    }

    if (!endDate) {
      return null;
    }

    // Calculate occurrences between start and end date
    return computeClassOccurrences({
      startDate,
      days: selectedDays,
      targetSessions: null,
      holidays: applicableHolidays,
      programOffDays: offDays,
      classTime: classTimeForPreview,
      rangeEnd: endDate,
    });
  }, [startDate, endDate, selectedDays, isOngoing, applicableHolidays, offDays, classTimeForPreview]);

  // Track previous open state for reset logic
  const [lastOpen, setLastOpen] = useState(open);

  // Reset form when modal opens (only when transitioning from closed to open)
  if (open && !lastOpen) {
    setLastOpen(true);
    setProgram("wellness");
    setDistrictId("");
    setSchoolId("");
    setSelectedDays([]);
    setTime("");
    setStartDate("");
    setEndDate("");
    setIsOngoing(false);
    setSameTimeEveryDay(true);
    setPerDayTimes({});
    setNewOffDayDate("");
    setNewOffDayReason("");
    setError("");
  } else if (!open && lastOpen) {
    setLastOpen(false);
  }

  // Handler for district change that also resets school
  const handleDistrictChange = (newDistrictId) => {
    setDistrictId(newDistrictId);
    setSchoolId("");
  };

  const toggleDay = (day) => {
    setSelectedDays((prev) => {
      const newDays = prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day];
      // Auto-set start date when first day is selected
      if (newDays.length > 0 && !startDate) {
        setStartDate(getNextWeekday(newDays));
      }
      return newDays;
    });
  };

  const handleAddOffDay = async (e) => {
    e.preventDefault();
    if (!newOffDayDate || !newOffDayReason.trim()) return;

    setOffDaysLoading(true);
    try {
      const res = await fetch("/api/admin/program-off-days", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program,
          date: newOffDayDate,
          reason: newOffDayReason.trim(),
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Failed to add off day");
        return;
      }

      const newOffDay = await res.json();
      setOffDays((prev) => [...prev, newOffDay].sort((a, b) => a.date.localeCompare(b.date)));
      setNewOffDayDate("");
      setNewOffDayReason("");
    } catch (err) {
      console.error("Failed to add off day:", err);
      setError("Failed to add off day");
    } finally {
      setOffDaysLoading(false);
    }
  };

  const handleDeleteOffDay = async (id) => {
    setOffDaysLoading(true);
    try {
      const res = await fetch(`/api/admin/program-off-days?id=${id}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setOffDays((prev) => prev.filter((od) => od.id !== id));
      }
    } catch (err) {
      console.error("Failed to delete off day:", err);
    } finally {
      setOffDaysLoading(false);
    }
  };

  // Helper to update per-day time
  const updatePerDayTime = (day, field, value) => {
    setPerDayTimes(prev => ({
      ...prev,
      [day]: {
        ...prev[day],
        [field]: value,
      },
    }));
  };

  // Build day_times JSONB for submission
  const buildDayTimesPayload = () => {
    if (sameTimeEveryDay || selectedDays.length === 0) return null;

    // Check if all days have the same times
    const times = selectedDays.map(day => perDayTimes[day]?.time || time);
    const endTimes = selectedDays.map(day => perDayTimes[day]?.endTime || "");
    const allSameTime = times.every(t => t === times[0]);
    const allSameEndTime = endTimes.every(t => t === endTimes[0]);

    if (allSameTime && allSameEndTime) return null;

    // Build the JSONB object
    const result = {};
    for (const day of selectedDays) {
      const dayTime = perDayTimes[day]?.time || time;
      const dayEndTime = perDayTimes[day]?.endTime || "";
      if (dayTime) {
        result[day] = {
          time: dayTime,
          end_time: dayEndTime || null,
        };
      }
    }
    return Object.keys(result).length > 0 ? result : null;
  };

  // Check if times vary for display
  const timesVary = useMemo(() => {
    if (sameTimeEveryDay || selectedDays.length <= 1) return false;
    const times = selectedDays.map(day => perDayTimes[day]?.time || time);
    return !times.every(t => t === times[0]);
  }, [sameTimeEveryDay, selectedDays, perDayTimes, time]);

  // Filter off days to only show future dates (past ones still affect historical sessions)
  const futureOffDays = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return offDays.filter(od => od.date >= today);
  }, [offDays]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate based on mode
    if (sameTimeEveryDay) {
      if (!schoolId || selectedDays.length === 0 || !time.trim() || !startDate) {
        setError("Please fill in all required fields");
        return;
      }
    } else {
      // Per-day times mode - validate each day has a time
      if (!schoolId || selectedDays.length === 0 || !startDate) {
        setError("Please fill in all required fields");
        return;
      }
      for (const day of selectedDays) {
        if (!perDayTimes[day]?.time?.trim()) {
          setError(`Please enter a time for ${day}`);
          return;
        }
      }
    }

    if (!isOngoing && !endDate) {
      setError("Please select an end date or mark as ongoing");
      return;
    }

    // Calculate target sessions from the preview (sessions per day)
    // For fixed-duration classes, we pass the total session count divided by days
    let targetSessions = null;
    if (!isOngoing && preview && preview.occurrences.length > 0) {
      // Group sessions by weekday and find the max count per day
      const countsByDay = {};
      preview.occurrences.forEach(occ => {
        countsByDay[occ.weekday] = (countsByDay[occ.weekday] || 0) + 1;
      });
      // Use the max count across days as target (they should be equal or close)
      targetSessions = Math.max(...Object.values(countsByDay));
    }

    setLoading(true);
    setError("");

    try {
      // Get the primary time (first day's time if per-day, otherwise the common time)
      const primaryTime = sameTimeEveryDay
        ? time.trim()
        : (perDayTimes[selectedDays[0]]?.time || time).trim();

      const dayTimesPayload = buildDayTimesPayload();

      await createClassWithProgramAction({
        schoolId,
        program,
        days: selectedDays,
        time: primaryTime,
        dayTimes: dayTimesPayload,
        startDate,
        targetSessions,
        isReviewDay: false,
      });

      await onDataChange();
      onClose();
    } catch (err) {
      setError(err.message || "Failed to create class");
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h2>Add Class</h2>
          <button className={styles.closeBtn} onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <form className={styles.content} onSubmit={handleSubmit}>
          {error && <p className={styles.error}>{error}</p>}

          {/* Program Selection */}
          <div className={styles.section}>
            <div className={styles.field}>
              <label>Program</label>
              <select value={program} onChange={(e) => setProgram(e.target.value)}>
                {PROGRAMS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* District & School */}
          <div className={styles.section}>
            <div className={styles.row}>
              <div className={styles.field}>
                <label>District</label>
                <select
                  value={districtId}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  required
                >
                  <option value="">Select district...</option>
                  {(data.districts || []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.field}>
                <label>School</label>
                <select
                  value={schoolId}
                  onChange={(e) => setSchoolId(e.target.value)}
                  required
                  disabled={!districtId}
                >
                  <option value="">Select school...</option>
                  {schoolsForDistrict.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Days & Time */}
          <div className={styles.section}>
            <div className={styles.field}>
              <label>Days</label>
              <div className={styles.dayCheckboxes}>
                {DAYS.map((day) => (
                  <label key={day} className={`${styles.dayCheckbox} ${selectedDays.includes(day) ? styles.selected : ""}`}>
                    <input
                      type="checkbox"
                      checked={selectedDays.includes(day)}
                      onChange={() => toggleDay(day)}
                    />
                    <span>{day}</span>
                  </label>
                ))}
              </div>
            </div>

            {selectedDays.length > 1 && (
              <div className={styles.sameTimeToggle}>
                <button
                  type="button"
                  className={`${styles.toggleSwitch} ${sameTimeEveryDay ? styles.active : ""}`}
                  onClick={() => setSameTimeEveryDay(!sameTimeEveryDay)}
                  aria-pressed={sameTimeEveryDay}
                />
                <span>Same time every day</span>
              </div>
            )}

            {sameTimeEveryDay ? (
              <div className={styles.field}>
                <label>Time</label>
                <input
                  type="text"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  placeholder="e.g., 2:30pm"
                  required
                />
              </div>
            ) : selectedDays.length > 0 && (
              <div className={styles.perDayTimes}>
                {selectedDays.map((day) => (
                  <div key={day} className={styles.perDayRow}>
                    <span className={styles.perDayLabel}>{day}</span>
                    <input
                      type="text"
                      className={styles.perDayInput}
                      value={perDayTimes[day]?.time || ""}
                      onChange={(e) => updatePerDayTime(day, "time", e.target.value)}
                      placeholder="Start time"
                    />
                    <span className={styles.perDaySeparator}>to</span>
                    <input
                      type="text"
                      className={styles.perDayInput}
                      value={perDayTimes[day]?.endTime || ""}
                      onChange={(e) => updatePerDayTime(day, "endTime", e.target.value)}
                      placeholder="End time (optional)"
                    />
                  </div>
                ))}
                {timesVary && (
                  <div className={styles.timesSummary}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                    <span>
                      <span className={styles.timesVaryNote}>Times vary by day.</span> Instructors will see the correct time for each session.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Start Date & End Date */}
          <div className={styles.section}>
            <div className={styles.row}>
              <div className={styles.field}>
                <label>Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>

              <div className={styles.field}>
                <label>End Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  disabled={isOngoing}
                  min={startDate}
                />
              </div>
            </div>

            <label className={styles.ongoingCheckbox}>
              <input
                type="checkbox"
                checked={isOngoing}
                onChange={(e) => {
                  setIsOngoing(e.target.checked);
                  if (e.target.checked) setEndDate("");
                }}
              />
              <span>Ongoing class (no end date)</span>
            </label>

            {/* Auto-calculated session count */}
            {preview && preview.occurrences.length > 0 && !isOngoing && (
              <div className={styles.sessionCount}>
                <span className={styles.sessionCountNumber}>{preview.occurrences.length}</span>
                <span className={styles.sessionCountLabel}>sessions</span>
              </div>
            )}
          </div>

          {/* Off Days Section */}
          <div className={styles.section}>
            <div className={styles.sectionHeader}>
              <h3>Program Off Days</h3>
              <span className={styles.programBadge}>
                {PROGRAMS.find((p) => p.value === program)?.label}
              </span>
            </div>
            <p className={styles.sectionDesc}>
              These dates are skipped for all {PROGRAMS.find((p) => p.value === program)?.label} classes.
            </p>

            {/* Existing off days - only show future dates */}
            {futureOffDays.length > 0 && (
              <div className={styles.offDaysList}>
                {futureOffDays.map((od) => (
                  <div key={od.id} className={styles.offDayItem}>
                    <span className={styles.offDayDate}>{formatDateDisplay(od.date)}</span>
                    <span className={styles.offDayReason}>{od.reason}</span>
                    <button
                      type="button"
                      className={styles.offDayDelete}
                      onClick={() => handleDeleteOffDay(od.id)}
                      disabled={offDaysLoading}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add off day form */}
            <div className={styles.addOffDayForm}>
              <input
                type="date"
                value={newOffDayDate}
                onChange={(e) => setNewOffDayDate(e.target.value)}
                placeholder="Date"
              />
              <input
                type="text"
                value={newOffDayReason}
                onChange={(e) => setNewOffDayReason(e.target.value)}
                placeholder="Reason (e.g., Field Trip)"
              />
              <button
                type="button"
                onClick={handleAddOffDay}
                disabled={offDaysLoading || !newOffDayDate || !newOffDayReason.trim()}
                className={styles.addOffDayBtn}
              >
                + Add
              </button>
            </div>
          </div>

          {/* Live Preview */}
          {preview && preview.occurrences.length > 0 && (
            <div className={styles.preview}>
              <h3>Preview</h3>
              {isOngoing ? (
                <p className={styles.previewMain}>
                  Creates an ongoing class starting <strong>{formatDateFull(startDate)}</strong>.
                  Holidays and off days will be skipped automatically.
                </p>
              ) : (
                <>
                  <p className={styles.previewMain}>
                    <strong>{preview.occurrences.length} sessions</strong> from{" "}
                    <strong>{formatDateFull(startDate)}</strong> to{" "}
                    <strong>{formatDateFull(endDate)}</strong>
                  </p>
                  {preview.skipped.length > 0 && (
                    <p className={styles.previewSkipped}>
                      Skipping {preview.skipped.length} date{preview.skipped.length > 1 ? "s" : ""}:{" "}
                      {preview.skipped.map((s, i) => (
                        <span key={s.date}>
                          {i > 0 && ", "}
                          {formatDateDisplay(s.date)} ({s.reason})
                        </span>
                      ))}
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {/* Submit */}
          <div className={styles.footer}>
            <button type="button" className={styles.cancelBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.submitBtn} disabled={loading}>
              {loading ? "Creating..." : "Create Class"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
