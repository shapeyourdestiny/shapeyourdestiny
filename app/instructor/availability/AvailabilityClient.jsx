"use client";

import { useState, useCallback } from "react";
import { TIME_BLOCKS, TIME_BLOCK_IDS, WEEKDAYS } from "@/lib/availability/blocks";
import { updateAvailabilityAction } from "@/lib/availability/actions";
import styles from "./page.module.css";

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const MinusIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const PlusIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <line x1="12" y1="5" x2="12" y2="19" />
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
  const [blocks, setBlocks] = useState(initialAvailability?.blocks || {});
  const [maxClasses, setMaxClasses] = useState(initialAvailability?.max_classes_per_week ?? null);
  const [note, setNote] = useState(initialAvailability?.note || "");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [error, setError] = useState(null);

  const hasChanges = useCallback(() => {
    const original = initialAvailability || {};
    const originalBlocks = original.blocks || {};
    const originalMax = original.max_classes_per_week ?? null;
    const originalNote = original.note || "";

    if (JSON.stringify(blocks) !== JSON.stringify(originalBlocks)) return true;
    if (maxClasses !== originalMax) return true;
    if (note !== originalNote) return true;

    return false;
  }, [blocks, maxClasses, note, initialAvailability]);

  const toggleBlock = (day, blockId) => {
    setBlocks((prev) => {
      const dayBlocks = prev[day] || [];
      const newDayBlocks = dayBlocks.includes(blockId)
        ? dayBlocks.filter((b) => b !== blockId)
        : [...dayBlocks, blockId];

      if (newDayBlocks.length === 0) {
        const { [day]: _, ...rest } = prev;
        return rest;
      }

      return { ...prev, [day]: newDayBlocks };
    });
  };

  const copyMondayToAll = () => {
    const mondayBlocks = blocks["Mon"] || [];
    if (mondayBlocks.length === 0) return;

    setBlocks((prev) => {
      const newBlocks = { ...prev };
      WEEKDAYS.forEach((day) => {
        if (mondayBlocks.length > 0) {
          newBlocks[day] = [...mondayBlocks];
        }
      });
      return newBlocks;
    });
  };

  const selectAllWeekdays = () => {
    setBlocks((prev) => {
      const newBlocks = { ...prev };
      WEEKDAYS.forEach((day) => {
        newBlocks[day] = [...TIME_BLOCK_IDS];
      });
      return newBlocks;
    });
  };

  const clearAll = () => {
    setBlocks({});
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);

    try {
      const result = await updateAvailabilityAction(blocks, maxClasses, note);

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

  const getDayStatus = (day) => {
    const dayBlocks = blocks[day] || [];
    if (dayBlocks.length === 0) return "Not available";
    if (dayBlocks.length === TIME_BLOCK_IDS.length) return "All day";
    return dayBlocks.map((b) => TIME_BLOCKS[b]?.label || b).join(", ");
  };

  const isSet = initialAvailability && Object.keys(initialAvailability.blocks || {}).length > 0;
  const updatedAt = initialAvailability?.updated_at;

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.header}>
        <h1>Your Availability</h1>
        <span className={`${styles.statusPill} ${isSet ? styles.set : styles.notSet}`}>
          {isSet ? (
            <>
              <CheckIcon />
              Updated {formatDate(updatedAt)}
            </>
          ) : (
            "Not set yet"
          )}
        </span>
      </div>

      {/* Legend */}
      <div className={styles.legend}>
        <div className={styles.legendTitle}>Time Blocks</div>
        <div className={styles.legendItems}>
          {TIME_BLOCK_IDS.map((blockId) => (
            <div key={blockId} className={styles.legendItem}>
              <div className={styles.legendDot} />
              <span>
                {TIME_BLOCKS[blockId].label} ({TIME_BLOCKS[blockId].hint})
              </span>
            </div>
          ))}
        </div>
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {/* Day Cards */}
      <div className={styles.dayCards}>
        {WEEKDAYS.map((day) => {
          const dayBlocks = blocks[day] || [];
          const statusText = getDayStatus(day);
          const isAvailable = dayBlocks.length > 0;

          return (
            <div key={day} className={styles.dayCard}>
              <div className={styles.dayHeader}>
                <span className={styles.dayName}>{day}</span>
                <span className={`${styles.dayStatus} ${isAvailable ? styles.available : ""}`}>
                  {statusText}
                </span>
              </div>
              <div className={styles.blockButtons}>
                {TIME_BLOCK_IDS.map((blockId) => {
                  const block = TIME_BLOCKS[blockId];
                  const isSelected = dayBlocks.includes(blockId);

                  return (
                    <button
                      key={blockId}
                      type="button"
                      className={`${styles.blockBtn} ${isSelected ? styles.selected : ""}`}
                      onClick={() => toggleBlock(day, blockId)}
                    >
                      <span className={styles.blockLabel}>{block.label}</span>
                      <span className={styles.blockHint}>{block.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Actions */}
      <div className={styles.quickActions}>
        <button
          type="button"
          className={styles.quickBtn}
          onClick={copyMondayToAll}
          disabled={!blocks["Mon"] || blocks["Mon"].length === 0}
        >
          Copy Monday to all
        </button>
        <button type="button" className={styles.quickBtn} onClick={selectAllWeekdays}>
          All weekdays
        </button>
        <button
          type="button"
          className={styles.quickBtn}
          onClick={clearAll}
          disabled={Object.keys(blocks).length === 0}
        >
          Clear all
        </button>
      </div>

      {/* Settings */}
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
      {Object.keys(blocks).length > 0 && (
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
            {saving ? "Saving..." : "Save Availability"}
          </button>
        </div>
      )}

      {/* Toast */}
      {toast && <div className={styles.toast}>{toast}</div>}
    </div>
  );
}
