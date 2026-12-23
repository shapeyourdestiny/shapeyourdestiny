"use client";

import { useState, useEffect } from "react";
import Modal from "../../components/Modal";
import { WEEKDAYS, toDayFull } from "@/lib/availability/blocks";
import { adminUpdateAvailabilityAction } from "@/lib/availability/actions";
import styles from "./EditAvailabilityPopup.module.css";

/**
 * Edit availability popup for Phase 4b.
 * Day rows with time range inputs, max classes per week, note.
 */
export default function EditAvailabilityPopup({
  open,
  onClose,
  profileId,
  availability,
  onSaved,
}) {
  // Hours format: { Mon: [{ start: "9:00 AM", end: "12:00 PM" }], ... }
  const [hours, setHours] = useState({});
  const [maxClasses, setMaxClasses] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // Reset form when popup opens
  useEffect(() => {
    if (open) {
      /* eslint-disable react-hooks/set-state-in-effect */
      setHours(availability?.hours || {});
      setMaxClasses(availability?.max_classes_per_week ?? "");
      setNote(availability?.note || "");
      setError(null);
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [open, availability]);

  // Check if form has changes
  const hasChanges = () => {
    if (JSON.stringify(hours) !== JSON.stringify(availability?.hours || {})) return true;
    if (String(maxClasses) !== String(availability?.max_classes_per_week ?? "")) return true;
    if (note !== (availability?.note || "")) return true;
    return false;
  };

  const handleSave = async () => {
    setError(null);
    setSaving(true);

    const result = await adminUpdateAvailabilityAction(
      profileId,
      hours,
      maxClasses === "" ? null : Number(maxClasses),
      note || null
    );

    setSaving(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    onSaved?.();
    onClose();
  };

  // Toggle a day on/off
  const toggleDay = (day) => {
    setHours((prev) => {
      if (prev[day] && prev[day].length > 0) {
        // Remove day
        const { [day]: _, ...rest } = prev;
        return rest;
      } else {
        // Add day with default all-day range
        return { ...prev, [day]: [{ start: "8:00 AM", end: "6:00 PM" }] };
      }
    });
  };

  // Update a time range for a day
  const updateRange = (day, rangeIdx, field, value) => {
    setHours((prev) => {
      const ranges = [...(prev[day] || [])];
      ranges[rangeIdx] = { ...ranges[rangeIdx], [field]: value };
      return { ...prev, [day]: ranges };
    });
  };

  // Add a new time range to a day
  const addRange = (day) => {
    setHours((prev) => {
      const ranges = [...(prev[day] || [])];
      ranges.push({ start: "12:00 PM", end: "3:00 PM" });
      return { ...prev, [day]: ranges };
    });
  };

  // Remove a time range from a day
  const removeRange = (day, rangeIdx) => {
    setHours((prev) => {
      const ranges = (prev[day] || []).filter((_, i) => i !== rangeIdx);
      if (ranges.length === 0) {
        const { [day]: _, ...rest } = prev;
        return rest;
      }
      return { ...prev, [day]: ranges };
    });
  };

  // Quick picks for time ranges
  const quickPicks = [
    { label: "Morning", start: "8:00 AM", end: "12:00 PM" },
    { label: "Afternoon", start: "12:00 PM", end: "5:00 PM" },
    { label: "After school", start: "2:00 PM", end: "6:00 PM" },
    { label: "All day", start: "8:00 AM", end: "6:00 PM" },
  ];

  const applyQuickPick = (day, pick) => {
    setHours((prev) => ({
      ...prev,
      [day]: [{ start: pick.start, end: pick.end }],
    }));
  };

  // Time options for dropdowns
  const timeOptions = [];
  for (let h = 6; h <= 21; h++) {
    for (let m = 0; m < 60; m += 30) {
      const hour12 = h > 12 ? h - 12 : h === 0 ? 12 : h;
      const meridiem = h >= 12 ? "PM" : "AM";
      const minStr = m === 0 ? "00" : "30";
      timeOptions.push(`${hour12}:${minStr} ${meridiem}`);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit availability"
      hasUnsavedChanges={hasChanges()}
      onSave={handleSave}
      saving={saving}
      width="620px"
    >
      <div className={styles.sections}>
        {error && <div className={styles.error}>{error}</div>}

        {/* Instructions */}
        <p className={styles.hint}>
          Set the hours when this instructor can teach. Leave a day empty if they are not available.
        </p>

        {/* Day rows */}
        <div className={styles.dayRows}>
          {WEEKDAYS.map((day) => {
            const dayRanges = hours[day] || [];
            const isOn = dayRanges.length > 0;

            return (
              <div key={day} className={`${styles.dayRow} ${isOn ? styles.on : styles.off}`}>
                <div className={styles.dayHeader}>
                  <button
                    type="button"
                    className={styles.dayToggle}
                    onClick={() => toggleDay(day)}
                  >
                    <span className={`${styles.toggle} ${isOn ? styles.toggleOn : ""}`}>
                      <span className={styles.toggleKnob} />
                    </span>
                    <span className={styles.dayName}>{toDayFull(day)}</span>
                  </button>
                  {isOn && (
                    <span className={styles.dayStatus}>On</span>
                  )}
                </div>

                {isOn && (
                  <div className={styles.dayContent}>
                    {/* Time ranges */}
                    {dayRanges.map((range, idx) => (
                      <div key={idx} className={styles.rangeRow}>
                        <select
                          value={range.start || ""}
                          onChange={(e) => updateRange(day, idx, "start", e.target.value)}
                          className={styles.timeSelect}
                        >
                          <option value="">Start</option>
                          {timeOptions.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        <span className={styles.rangeTo}>to</span>
                        <select
                          value={range.end || ""}
                          onChange={(e) => updateRange(day, idx, "end", e.target.value)}
                          className={styles.timeSelect}
                        >
                          <option value="">End</option>
                          {timeOptions.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        {dayRanges.length > 1 && (
                          <button
                            type="button"
                            className={styles.removeBtn}
                            onClick={() => removeRange(day, idx)}
                          >
                            &times;
                          </button>
                        )}
                      </div>
                    ))}

                    {/* Quick picks */}
                    <div className={styles.quickPicks}>
                      {quickPicks.map((pick) => (
                        <button
                          key={pick.label}
                          type="button"
                          className={styles.quickBtn}
                          onClick={() => applyQuickPick(day, pick)}
                        >
                          {pick.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        className={styles.addRangeBtn}
                        onClick={() => addRange(day)}
                      >
                        + Add range
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Max classes and note */}
        <div className={styles.extraFields}>
          <div className={styles.field}>
            <label htmlFor="edit-max-classes">Max classes per week</label>
            <input
              id="edit-max-classes"
              type="number"
              min="0"
              max="30"
              value={maxClasses}
              onChange={(e) => setMaxClasses(e.target.value)}
              placeholder="No limit"
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="edit-note">Note</label>
            <textarea
              id="edit-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Any scheduling constraints or preferences..."
              rows={2}
              maxLength={300}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
