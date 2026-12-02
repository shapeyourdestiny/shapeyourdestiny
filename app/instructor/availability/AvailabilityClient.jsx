"use client";

import { useState, useCallback } from "react";
import {
  WEEKDAYS,
  QUICK_PICKS,
  DAY_START_TIME,
  DAY_END_TIME,
  DAY_START_DISPLAY,
  DAY_END_DISPLAY,
  timeToMinutes,
  getDayStatus,
  getAvailableBarSegments,
  formatRange,
  getAllDayHours,
  toDayFull,
} from "@/lib/availability/blocks";
import { updateAvailabilityAction } from "@/lib/availability/actions";
import styles from "./page.module.css";

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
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

export default function AvailabilityClient({
  initialAvailability,
  fittingClasses,
}) {
  // Get initial hours from any format
  const getInitialHours = () => {
    if (initialAvailability?.hours && Object.keys(initialAvailability.hours).length > 0) {
      return initialAvailability.hours;
    }
    return {};
  };

  const [hours, setHours] = useState(getInitialHours());
  const [maxClasses, setMaxClasses] = useState(initialAvailability?.max_classes_per_week ?? null);
  const [note, setNote] = useState(initialAvailability?.note || "");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [error, setError] = useState(null);

  // Track which day/range is being edited
  const [editingDay, setEditingDay] = useState(null);
  const [editingIndex, setEditingIndex] = useState(null); // null = adding new, number = editing existing
  const [editStart, setEditStart] = useState(DAY_START_TIME);
  const [editEnd, setEditEnd] = useState(DAY_END_TIME);

  // Copy feature
  const [copySource, setCopySource] = useState(null);
  const [copyTargets, setCopyTargets] = useState([]);

  const hasData = Object.keys(hours).length > 0;
  const updatedAt = initialAvailability?.updated_at;

  const hasChanges = useCallback(() => {
    const original = initialAvailability || {};
    const originalHours = original.hours || {};
    const originalMax = original.max_classes_per_week ?? null;
    const originalNote = original.note || "";

    if (JSON.stringify(hours) !== JSON.stringify(originalHours)) return true;
    if (maxClasses !== originalMax) return true;
    if (note !== originalNote) return true;

    return false;
  }, [hours, maxClasses, note, initialAvailability]);

  // Toggle day on/off
  const toggleDay = (day) => {
    setHours((prev) => {
      if (prev[day]) {
        // Turn off - remove the day
        const { [day]: _, ...rest } = prev;
        return rest;
      } else {
        // Turn on - set to all day by default
        return { ...prev, [day]: getAllDayHours() };
      }
    });
  };

  // Start editing a range
  const startEdit = (day, index = null) => {
    setEditingDay(day);
    setEditingIndex(index);

    if (index !== null && hours[day]?.[index]) {
      setEditStart(hours[day][index].start);
      setEditEnd(hours[day][index].end);
    } else {
      setEditStart(DAY_START_TIME);
      setEditEnd(DAY_END_TIME);
    }
    setError(null);
  };

  // Apply quick pick
  const applyQuickPick = (pickId) => {
    const pick = QUICK_PICKS[pickId];
    setEditStart(pick.start);
    setEditEnd(pick.end);
  };

  // Save the current edit
  const saveEdit = () => {
    const startMins = timeToMinutes(editStart);
    const endMins = timeToMinutes(editEnd);

    if (startMins >= endMins) {
      setError("End time must be after start time");
      return;
    }

    setHours((prev) => {
      const dayRanges = [...(prev[editingDay] || [])];

      if (editingIndex !== null) {
        // Update existing
        dayRanges[editingIndex] = { start: editStart, end: editEnd };
      } else {
        // Add new
        if (dayRanges.length >= 3) {
          setError("Maximum 3 time ranges per day");
          return prev;
        }
        dayRanges.push({ start: editStart, end: editEnd });
      }

      return { ...prev, [editingDay]: dayRanges };
    });

    setEditingDay(null);
    setEditingIndex(null);
    setError(null);
  };

  // Remove a range
  const removeRange = () => {
    if (editingIndex === null) {
      setEditingDay(null);
      return;
    }

    setHours((prev) => {
      const dayRanges = [...(prev[editingDay] || [])];
      dayRanges.splice(editingIndex, 1);

      if (dayRanges.length === 0) {
        // Remove the day entirely
        const { [editingDay]: _, ...rest } = prev;
        return rest;
      }

      return { ...prev, [editingDay]: dayRanges };
    });

    setEditingDay(null);
    setEditingIndex(null);
  };

  // Copy hours from one day to others
  const applyCopy = () => {
    if (!copySource || copyTargets.length === 0) return;

    const sourceHours = hours[copySource];
    if (!sourceHours) return;

    setHours((prev) => {
      const updated = { ...prev };
      for (const target of copyTargets) {
        updated[target] = [...sourceHours];
      }
      return updated;
    });

    setCopySource(null);
    setCopyTargets([]);
  };

  // Clear all
  const clearAll = () => {
    setHours({});
  };

  // Save to server
  const handleSave = async () => {
    setSaving(true);
    setError(null);

    try {
      const result = await updateAvailabilityAction(hours, maxClasses, note);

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

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.header}>
        <h1>When can you teach?</h1>
      </div>

      <p className={styles.subtitle}>
        Turn on the days you can work and set your hours. Classes run as early as {DAY_START_DISPLAY} and as late as {DAY_END_DISPLAY}.
      </p>

      {hasData && updatedAt ? (
        <span className={styles.updatedPill}>
          <CheckIcon />
          Updated {formatDate(updatedAt)}
        </span>
      ) : (
        <span className={styles.notSetPill}>Not set yet</span>
      )}

      {!hasData && (
        <p className={styles.hint}>Turn on each day you can work.</p>
      )}

      {error && <div className={styles.error}>{error}</div>}

      {/* Day Cards */}
      <div className={styles.dayCards}>
        {WEEKDAYS.map((day) => {
          const dayHours = hours[day];
          const isOn = getDayStatus(dayHours) === "on";
          const isEditing = editingDay === day;
          const barSegments = getAvailableBarSegments(dayHours);

          return (
            <div key={day} className={`${styles.dayCard} ${!isOn ? styles.dayCardOff : ""}`}>
              {/* Day Header */}
              <div className={styles.dayHeader}>
                <span className={styles.dayName}>{toDayFull(day)}</span>
                <button
                  type="button"
                  className={`${styles.toggle} ${isOn ? styles.toggleOn : ""}`}
                  onClick={() => toggleDay(day)}
                  aria-label={`Toggle ${day}`}
                />
              </div>

              {isOn ? (
                <>
                  {/* Timeline Bar */}
                  <div className={styles.timeline}>
                    <div className={styles.timelineTrack}>
                      {barSegments.map((seg, i) => (
                        <div
                          key={i}
                          className={styles.timelineAvailable}
                          style={{ left: `${seg.left}%`, width: `${seg.width}%` }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className={styles.timelineTicks}>
                    <span>6:45a</span>
                    <span>10a</span>
                    <span>2p</span>
                    <span>5:30p</span>
                  </div>

                  {/* Time ranges */}
                  {dayHours?.map((range, i) => (
                    <div key={i} className={styles.rangeBlock}>
                      <span>{formatRange(range)}</span>
                      <button
                        type="button"
                        className={styles.editBtn}
                        onClick={() => startEdit(day, i)}
                      >
                        Edit
                      </button>
                    </div>
                  ))}

                  {/* Add another (up to 3) */}
                  {dayHours && dayHours.length < 3 && !isEditing && (
                    <button
                      type="button"
                      className={styles.addBtn}
                      onClick={() => startEdit(day, null)}
                    >
                      <PlusIcon />
                      Add another time
                    </button>
                  )}

                  {/* Inline Editor */}
                  {isEditing && (
                    <div className={styles.editor}>
                      <div className={styles.editorTitle}>I can teach</div>

                      {/* Quick picks */}
                      <div className={styles.presets}>
                        {Object.entries(QUICK_PICKS).map(([id, pick]) => (
                          <button
                            key={id}
                            type="button"
                            className={styles.preset}
                            onClick={() => applyQuickPick(id)}
                          >
                            {pick.label}
                          </button>
                        ))}
                      </div>

                      {/* Time inputs */}
                      <div className={styles.timeInputs}>
                        <div className={styles.timeInput}>
                          <label>From</label>
                          <input
                            type="time"
                            step="900"
                            value={editStart}
                            onChange={(e) => setEditStart(e.target.value)}
                          />
                        </div>
                        <div className={styles.timeInput}>
                          <label>To</label>
                          <input
                            type="time"
                            step="900"
                            value={editEnd}
                            onChange={(e) => setEditEnd(e.target.value)}
                          />
                        </div>
                      </div>

                      {/* Editor buttons */}
                      <div className={styles.editorButtons}>
                        <button
                          type="button"
                          className={styles.editorBtn}
                          onClick={removeRange}
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          className={`${styles.editorBtn} ${styles.editorBtnPrimary}`}
                          onClick={saveEdit}
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className={styles.offText}>Not available</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Copy and Clear */}
      <div className={styles.actionsCard}>
        <div className={styles.copySection}>
          <div className={styles.copyLabel}>Copy to other days</div>
          <div className={styles.copyRow}>
            <select
              className={styles.copySelect}
              value={copySource || ""}
              onChange={(e) => {
                setCopySource(e.target.value || null);
                setCopyTargets([]);
              }}
            >
              <option value="">Select a day</option>
              {WEEKDAYS.filter((d) => hours[d]).map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            {copySource && (
              <div className={styles.copyTargets}>
                {WEEKDAYS.filter((d) => d !== copySource).map((d) => (
                  <label key={d} className={styles.copyTarget}>
                    <input
                      type="checkbox"
                      checked={copyTargets.includes(d)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setCopyTargets([...copyTargets, d]);
                        } else {
                          setCopyTargets(copyTargets.filter((t) => t !== d));
                        }
                      }}
                    />
                    {d}
                  </label>
                ))}
                <button
                  type="button"
                  className={styles.copyBtn}
                  onClick={applyCopy}
                  disabled={copyTargets.length === 0}
                >
                  Copy
                </button>
              </div>
            )}
          </div>
        </div>

        {hasData && (
          <button
            type="button"
            className={styles.clearBtn}
            onClick={clearAll}
          >
            Clear all
          </button>
        )}
      </div>

      {/* Settings Card */}
      <div className={styles.settingsCard}>
        <div className={styles.settingRow}>
          <div>
            <div className={styles.settingLabel}>Most classes I want a week</div>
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
            <div className={styles.settingLabel}>Anything we should know?</div>
            <textarea
              className={styles.noteInput}
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 300))}
              placeholder="e.g., prefer mornings, available for subs..."
              maxLength={300}
            />
            <div className={`${styles.charCount} ${note.length > 250 ? styles.warn : ""}`}>
              {note.length}/300
            </div>
          </div>
        </div>
      </div>

      {/* Classes That Fit */}
      {hasData && (
        <div className={styles.fittingCard}>
          <div className={styles.fittingHeader}>
            <h3>Classes that fit your times</h3>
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
              No current classes match your times yet.
              <br />
              Check back as new classes are added.
            </div>
          )}
        </div>
      )}

      {/* Help line */}
      <p className={styles.helpLine}>
        Need a specific date off? Use Time Off instead.
      </p>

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
