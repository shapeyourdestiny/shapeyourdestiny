"use client";

import { useState, useCallback } from "react";
import {
  WEEKDAYS,
  QUICK_PICKS,
  DAY_START,
  DAY_END,
  timeToMinutes,
  minutesToTime,
  minutesToTime24,
  getDayStatus,
  getUnavailableBarSegments,
  toDayFull,
} from "@/lib/availability/blocks";
import { updateAvailabilityAction } from "@/lib/availability/actions";
import styles from "./page.module.css";

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const XIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const PlusIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const MinusIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

function formatClassDays(days) {
  if (!days || days.length === 0) return "";
  if (days.length === 1) return days[0];
  return days.join("/");
}

// Time picker options (every 30 min from 7am to 7pm)
function generateTimeOptions() {
  const options = [];
  for (let mins = DAY_START; mins <= DAY_END; mins += 30) {
    options.push({
      value: minutesToTime24(mins),
      label: minutesToTime(mins),
    });
  }
  return options;
}

const TIME_OPTIONS = generateTimeOptions();

export default function AvailabilityClient({
  initialAvailability,
  fittingClasses,
}) {
  // Convert legacy blocks to unavailable format if needed
  const getInitialUnavailable = () => {
    if (initialAvailability?.unavailable && Object.keys(initialAvailability.unavailable).length > 0) {
      return initialAvailability.unavailable;
    }
    // If we have blocks but no unavailable, treat as no data yet
    return {};
  };

  const [unavailable, setUnavailable] = useState(getInitialUnavailable());
  const [maxClasses, setMaxClasses] = useState(initialAvailability?.max_classes_per_week ?? null);
  const [note, setNote] = useState(initialAvailability?.note || "");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [error, setError] = useState(null);

  // Track which day has the editor open
  const [editingDay, setEditingDay] = useState(null);
  const [editStart, setEditStart] = useState("09:00");
  const [editEnd, setEditEnd] = useState("13:00");

  const hasChanges = useCallback(() => {
    const original = initialAvailability || {};
    const originalUnavailable = original.unavailable || {};
    const originalMax = original.max_classes_per_week ?? null;
    const originalNote = original.note || "";

    if (JSON.stringify(unavailable) !== JSON.stringify(originalUnavailable)) return true;
    if (maxClasses !== originalMax) return true;
    if (note !== originalNote) return true;

    return false;
  }, [unavailable, maxClasses, note, initialAvailability]);

  // Add an unavailable range to a day
  const addUnavailableRange = (day, range) => {
    setUnavailable((prev) => {
      const existing = prev[day];

      // If adding all_day, replace everything
      if (range === "all_day") {
        return { ...prev, [day]: "all_day" };
      }

      // If currently all_day, can't add more ranges
      if (existing === "all_day") {
        return prev;
      }

      // Add to existing array or create new
      const existingRanges = Array.isArray(existing) ? existing : [];
      return { ...prev, [day]: [...existingRanges, range] };
    });
  };

  // Remove an unavailable range from a day
  const removeUnavailableRange = (day, index) => {
    setUnavailable((prev) => {
      const existing = prev[day];

      // If all_day, remove it entirely
      if (existing === "all_day") {
        const { [day]: _, ...rest } = prev;
        return rest;
      }

      // Remove from array
      if (Array.isArray(existing)) {
        const newRanges = existing.filter((_, i) => i !== index);
        if (newRanges.length === 0) {
          const { [day]: _, ...rest } = prev;
          return rest;
        }
        return { ...prev, [day]: newRanges };
      }

      return prev;
    });
  };

  // Handle quick pick selection
  const handleQuickPick = (day, pickId) => {
    const pick = QUICK_PICKS[pickId];
    if (pick.isAllDay) {
      addUnavailableRange(day, "all_day");
    } else {
      addUnavailableRange(day, { start: pick.start, end: pick.end });
    }
    setEditingDay(null);
  };

  // Handle custom time range submission
  const handleAddCustomRange = (day) => {
    const startMins = timeToMinutes(editStart);
    const endMins = timeToMinutes(editEnd);

    if (startMins >= endMins) {
      setError("End time must be after start time");
      return;
    }

    addUnavailableRange(day, { start: editStart, end: editEnd });
    setEditingDay(null);
    setEditStart("09:00");
    setEditEnd("13:00");
    setError(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);

    try {
      const result = await updateAvailabilityAction(unavailable, maxClasses, note);

      if (result.success) {
        setToast("Availability saved");
        setTimeout(() => setToast(null), 3000);
      } else {
        setError(result.error || "Failed to save");
      }
    } catch (err) {
      console.error("Save error:", err);
      setError("An error occurred while saving");
    } finally {
      setSaving(false);
    }
  };

  const getStatusLabel = (day) => {
    const status = getDayStatus(unavailable[day]);
    switch (status) {
      case "available":
        return "Available all day";
      case "partial":
        return "Partly available";
      case "unavailable":
        return "Can&apos;t work";
      default:
        return "";
    }
  };

  const getStatusClass = (day) => {
    const status = getDayStatus(unavailable[day]);
    switch (status) {
      case "available":
        return styles.statusOk;
      case "partial":
        return styles.statusPart;
      case "unavailable":
        return styles.statusNo;
      default:
        return "";
    }
  };

  const hasData = Object.keys(unavailable).length > 0 ||
    (initialAvailability?.blocks && Object.keys(initialAvailability.blocks).length > 0);
  const updatedAt = initialAvailability?.updated_at;

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.header}>
        <h1>When can&apos;t you teach?</h1>
        {hasData && updatedAt && (
          <span className={styles.updatedPill}>
            <CheckIcon />
            Updated {formatDate(updatedAt)}
          </span>
        )}
      </div>

      <p className={styles.subtitle}>
        You&apos;re available any time you don&apos;t list here. Add the times you can&apos;t work each week.
      </p>

      {error && <div className={styles.error}>{error}</div>}

      {/* Day Cards */}
      <div className={styles.dayCards}>
        {WEEKDAYS.map((day) => {
          const dayUnavailable = unavailable[day];
          const status = getDayStatus(dayUnavailable);
          const isEditing = editingDay === day;
          const barSegments = getUnavailableBarSegments(dayUnavailable);

          return (
            <div key={day} className={styles.dayCard}>
              {/* Day Header */}
              <div className={styles.dayHeader}>
                <span className={styles.dayName}>{toDayFull(day)}</span>
                <span className={`${styles.statusPill} ${getStatusClass(day)}`}>
                  {getStatusLabel(day)}
                </span>
              </div>

              {/* Timeline Bar */}
              <div className={styles.timeline}>
                <div className={styles.timelineTrack}>
                  {barSegments.map((seg, i) => (
                    <div
                      key={i}
                      className={styles.timelineUnavailable}
                      style={{ left: `${seg.left}%`, width: `${seg.width}%` }}
                    />
                  ))}
                </div>
              </div>
              <div className={styles.timelineTicks}>
                <span>8am</span>
                <span>12pm</span>
                <span>3pm</span>
                <span>6pm</span>
              </div>

              {/* Existing unavailable ranges */}
              {dayUnavailable === "all_day" && (
                <div className={styles.unavailableBlock}>
                  <span>Can&apos;t work all day</span>
                  <button
                    type="button"
                    className={styles.removeBtn}
                    onClick={() => removeUnavailableRange(day, 0)}
                  >
                    <XIcon />
                  </button>
                </div>
              )}

              {Array.isArray(dayUnavailable) &&
                dayUnavailable.map((range, i) => (
                  <div key={i} className={styles.unavailableBlock}>
                    <span>
                      Can&apos;t work {minutesToTime(timeToMinutes(range.start))} to{" "}
                      {minutesToTime(timeToMinutes(range.end))}
                    </span>
                    <button
                      type="button"
                      className={styles.removeBtn}
                      onClick={() => removeUnavailableRange(day, i)}
                    >
                      <XIcon />
                    </button>
                  </div>
                ))}

              {/* Editor */}
              {isEditing ? (
                <div className={styles.editor}>
                  <div className={styles.editorTitle}>Add a time you can&apos;t work</div>

                  {/* Quick picks */}
                  <div className={styles.presets}>
                    {Object.entries(QUICK_PICKS).map(([id, pick]) => (
                      <button
                        key={id}
                        type="button"
                        className={styles.preset}
                        onClick={() => handleQuickPick(day, id)}
                      >
                        {pick.label}
                      </button>
                    ))}
                  </div>

                  {/* Custom time inputs */}
                  <div className={styles.timeInputs}>
                    <div className={styles.timeInput}>
                      <label>From</label>
                      <select
                        value={editStart}
                        onChange={(e) => setEditStart(e.target.value)}
                      >
                        {TIME_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className={styles.timeInput}>
                      <label>To</label>
                      <select
                        value={editEnd}
                        onChange={(e) => setEditEnd(e.target.value)}
                      >
                        {TIME_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Editor buttons */}
                  <div className={styles.editorButtons}>
                    <button
                      type="button"
                      className={styles.editorBtn}
                      onClick={() => {
                        setEditingDay(null);
                        setError(null);
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className={`${styles.editorBtn} ${styles.editorBtnPrimary}`}
                      onClick={() => handleAddCustomRange(day)}
                    >
                      Add
                    </button>
                  </div>
                </div>
              ) : (
                // Add button
                status !== "unavailable" && (
                  <button
                    type="button"
                    className={styles.addBtn}
                    onClick={() => setEditingDay(day)}
                  >
                    <PlusIcon />
                    {dayUnavailable && Array.isArray(dayUnavailable) && dayUnavailable.length > 0
                      ? "Add another"
                      : "Add a time I can&apos;t work"}
                  </button>
                )
              )}
            </div>
          );
        })}
      </div>

      {/* Settings Card */}
      <div className={styles.settingsCard}>
        <div className={styles.settingRow}>
          <div>
            <div className={styles.settingLabel}>Max classes per week</div>
            <div className={styles.settingHint}>Leave blank for no limit</div>
          </div>
          <div className={styles.stepper}>
            <button
              type="button"
              className={styles.stepperBtn}
              onClick={() => setMaxClasses((v) => Math.max(0, (v ?? 1) - 1))}
              disabled={maxClasses === 0}
            >
              <MinusIcon />
            </button>
            <span className={`${styles.stepperValue} ${maxClasses == null ? styles.notSet : ""}`}>
              {maxClasses ?? "No limit"}
            </span>
            <button
              type="button"
              className={styles.stepperBtn}
              onClick={() => setMaxClasses((v) => Math.min(20, (v ?? 0) + 1))}
              disabled={maxClasses === 20}
            >
              <PlusIcon />
            </button>
          </div>
        </div>

        <div className={styles.settingRow}>
          <div style={{ width: "100%" }}>
            <div className={styles.settingLabel}>Note for admin</div>
            <div className={styles.settingHint}>
              Any constraints, preferences, or other info
            </div>
            <textarea
              className={styles.noteInput}
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 300))}
              placeholder="e.g., Can't teach after 4pm on Thursdays..."
              maxLength={300}
            />
            <div className={`${styles.charCount} ${note.length > 250 ? styles.warn : ""}`}>
              {note.length}/300
            </div>
          </div>
        </div>
      </div>

      {/* Classes That Fit */}
      {Object.keys(unavailable).length > 0 && (
        <div className={styles.fittingCard}>
          <div className={styles.fittingHeader}>
            <h3>Classes that fit your schedule</h3>
            {fittingClasses.length > 0 && (
              <span className={styles.fittingCount}>{fittingClasses.length}</span>
            )}
          </div>

          {fittingClasses.length > 0 ? (
            <div className={styles.fittingList}>
              {fittingClasses.slice(0, 5).map((cls) => (
                <div key={cls.id} className={styles.fittingItem}>
                  <div>
                    <div className={styles.fittingSchool}>{cls.schoolName}</div>
                    <div className={styles.fittingTime}>
                      {formatClassDays(cls.days)} {cls.time}
                    </div>
                  </div>
                  <span
                    className={`${styles.fitPill} ${
                      cls.fitStatus === "fits" ? styles.fits : styles.partial
                    }`}
                  >
                    {cls.fitStatus === "fits" ? "Fits" : cls.fitDays.join(", ")}
                  </span>
                </div>
              ))}
              {fittingClasses.length > 5 && (
                <div className={styles.emptyFitting}>
                  +{fittingClasses.length - 5} more classes
                </div>
              )}
            </div>
          ) : (
            <div className={styles.emptyFitting}>
              No current classes match your availability yet.
              <br />
              Check back as new classes are added.
            </div>
          )}
        </div>
      )}

      {/* Save Bar */}
      {hasChanges() && (
        <div className={styles.saveBar}>
          <button
            type="button"
            className={styles.saveBtn}
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      )}

      {/* Toast */}
      {toast && <div className={styles.toast}>{toast}</div>}
    </div>
  );
}
