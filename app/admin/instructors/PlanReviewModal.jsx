"use client";

import { useState, useMemo } from "react";
import styles from "./PlanReviewModal.module.css";

function formatDaysShort(days) {
  if (!days || days.length === 0) return "";
  const abbrev = {
    Mon: "M",
    Tue: "T",
    Wed: "W",
    Thu: "Th",
    Fri: "F",
  };
  return days.map((d) => abbrev[d] || d.charAt(0)).join("/");
}

function formatTime(timeStr) {
  if (!timeStr) return "";
  const match = timeStr.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (!match) return timeStr;
  const hours = parseInt(match[1], 10);
  const mins = match[2];
  const ampm = match[3]?.toLowerCase() || "";
  if (!ampm) {
    const h = hours;
    if (h >= 12) return `${h === 12 ? 12 : h - 12}:${mins}pm`;
    return `${h === 0 ? 12 : h}:${mins}am`;
  }
  return `${hours}:${mins}${ampm}`;
}

export default function PlanReviewModal({
  isOpen,
  onClose,
  drafts = [],
  classMap = {},
  instructors = [],
  availabilityMap = {},
  assignmentCounts = {},
  unassignable = [],
  onRemoveDraft,
  onChangeDraftPerson,
  onApply,
  onClearAll: _onClearAll,
  applying = false,
}) {
  const [selectedIds, setSelectedIds] = useState(() => new Set(drafts.map((d) => d.id)));
  const [sendEmails, setSendEmails] = useState(true);

  // Build instructor lookup (used by person dropdown)
  const _instructorMap = useMemo(() => {
    const map = {};
    for (const inst of instructors) {
      map[inst.id] = inst;
    }
    return map;
  }, [instructors]);

  // Calculate load changes
  const loadChanges = useMemo(() => {
    const changes = {};

    for (const draft of drafts) {
      if (!selectedIds.has(draft.id)) continue;

      const cls = classMap[draft.class_id];
      const days = cls?.days?.length || 1;

      if (!changes[draft.profile_id]) {
        const before = assignmentCounts[draft.profile_id] || 0;
        const avail = availabilityMap[draft.profile_id];
        changes[draft.profile_id] = {
          before,
          after: before,
          max: avail?.max_classes_per_week || 15,
          name: draft.profile?.full_name || "Unknown",
        };
      }

      changes[draft.profile_id].after += days;
    }

    return changes;
  }, [drafts, selectedIds, classMap, assignmentCounts, availabilityMap]);

  // Summary stats
  const stats = useMemo(() => {
    let placed = 0;
    let check = 0;
    let needYou = unassignable.length;

    for (const draft of drafts) {
      if (selectedIds.has(draft.id)) {
        placed++;
      }
    }

    // Check if any person will be over max
    for (const [, change] of Object.entries(loadChanges)) {
      if (change.after > change.max) {
        check++;
      }
    }

    return { placed, check, needYou };
  }, [drafts, selectedIds, unassignable, loadChanges]);

  const handleToggle = (draftId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(draftId)) {
        next.delete(draftId);
      } else {
        next.add(draftId);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedIds(new Set(drafts.map((d) => d.id)));
  };

  const handleSelectNone = () => {
    setSelectedIds(new Set());
  };

  const handleApply = () => {
    const ids = Array.from(selectedIds);
    onApply?.(ids, sendEmails);
  };

  const handleKeepAsDraft = () => {
    onClose?.();
  };

  if (!isOpen) return null;

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        {/* Header */}
        <div className={styles.header}>
          <h2 className={styles.title}>Review Plan</h2>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className={styles.body}>
          {/* Main content */}
          <div className={styles.mainContent}>
            {/* Summary tiles */}
            <div className={styles.summaryTiles}>
              <div className={`${styles.tile} ${styles.tileGreen}`}>
                <span className={styles.tileNumber}>{stats.placed}</span>
                <span className={styles.tileLabel}>Placed</span>
              </div>
              {stats.check > 0 && (
                <div className={`${styles.tile} ${styles.tileAmber}`}>
                  <span className={styles.tileNumber}>{stats.check}</span>
                  <span className={styles.tileLabel}>Check</span>
                </div>
              )}
              {stats.needYou > 0 && (
                <div className={`${styles.tile} ${styles.tileRed}`}>
                  <span className={styles.tileNumber}>{stats.needYou}</span>
                  <span className={styles.tileLabel}>Need you</span>
                </div>
              )}
            </div>

            {/* Draft list */}
            <div className={styles.draftList}>
              <div className={styles.listHeader}>
                <label className={styles.checkAllLabel}>
                  <input
                    type="checkbox"
                    checked={selectedIds.size === drafts.length}
                    onChange={(e) => (e.target.checked ? handleSelectAll() : handleSelectNone())}
                  />
                  <span>All</span>
                </label>
              </div>

              {drafts.map((draft) => {
                const cls = classMap[draft.class_id];
                const isSelected = selectedIds.has(draft.id);

                return (
                  <div
                    key={draft.id}
                    className={`${styles.draftRow} ${isSelected ? styles.draftRowSelected : ""}`}
                  >
                    <label className={styles.checkLabel}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggle(draft.id)}
                      />
                    </label>

                    <div className={styles.classInfo}>
                      <span className={styles.schoolName}>{cls?.schoolName || "Class"}</span>
                      <span className={styles.classDetails}>
                        {cls?.program || "Wellness"} · {formatDaysShort(cls?.days)} {formatTime(cls?.time)}
                      </span>
                    </div>

                    <div className={styles.personDropdown}>
                      <select
                        value={draft.profile_id}
                        onChange={(e) => onChangeDraftPerson?.(draft.id, e.target.value)}
                        className={styles.personSelect}
                      >
                        <option value={draft.profile_id}>
                          {draft.profile?.full_name || "Select..."}
                        </option>
                        {instructors
                          .filter((i) => i.id !== draft.profile_id)
                          .map((inst) => (
                            <option key={inst.id} value={inst.id}>
                              {inst.full_name}
                            </option>
                          ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      className={styles.removeBtn}
                      onClick={() => onRemoveDraft?.(draft.id)}
                      aria-label="Remove"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M18 6L6 18M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                );
              })}

              {/* Unassignable */}
              {unassignable.length > 0 && (
                <>
                  <div className={styles.unassignableHeader}>
                    <span>Could not place ({unassignable.length})</span>
                  </div>
                  {unassignable.map((item, i) => (
                    <div key={i} className={styles.unassignableRow}>
                      <div className={styles.classInfo}>
                        <span className={styles.schoolName}>{item.schoolName || "Class"}</span>
                        <span className={styles.classDetails}>
                          {item.program || "Wellness"} · {formatDaysShort(item.days)} {formatTime(item.time)}
                        </span>
                      </div>
                      <span className={styles.unassignableReason}>{item.reason}</span>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className={styles.sidebar}>
            <h3 className={styles.sidebarTitle}>Classes per week</h3>
            <p className={styles.sidebarSubtitle}>Before → After</p>

            <div className={styles.loadBars}>
              {Object.entries(loadChanges).map(([profileId, change]) => {
                const isOver = change.after > change.max;
                const beforePercent = Math.min(100, (change.before / change.max) * 100);
                const afterPercent = Math.min(100, (change.after / change.max) * 100);

                return (
                  <div key={profileId} className={styles.loadItem}>
                    <div className={styles.loadName}>{change.name}</div>
                    <div className={styles.loadBarContainer}>
                      <div
                        className={styles.loadBarBefore}
                        style={{ width: `${beforePercent}%` }}
                      />
                      <div
                        className={`${styles.loadBarAfter} ${isOver ? styles.loadBarOver : ""}`}
                        style={{ width: `${afterPercent}%` }}
                      />
                    </div>
                    <div className={styles.loadNumbers}>
                      <span className={styles.loadBefore}>{change.before}</span>
                      <span className={styles.loadArrow}>→</span>
                      <span className={`${styles.loadAfter} ${isOver ? styles.loadOver : ""}`}>
                        {change.after}
                      </span>
                      <span className={styles.loadMax}>/ {change.max}</span>
                    </div>
                  </div>
                );
              })}

              {Object.keys(loadChanges).length === 0 && (
                <p className={styles.noChanges}>No assignments selected</p>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className={styles.footer}>
          <label className={styles.emailCheckbox}>
            <input
              type="checkbox"
              checked={sendEmails}
              onChange={(e) => setSendEmails(e.target.checked)}
            />
            <span>Email instructors about their new classes</span>
          </label>

          <div className={styles.footerActions}>
            <button
              type="button"
              className={styles.keepBtn}
              onClick={handleKeepAsDraft}
            >
              Keep as draft
            </button>
            <button
              type="button"
              className={styles.applyBtn}
              onClick={handleApply}
              disabled={applying || selectedIds.size === 0}
            >
              {applying ? "Applying..." : `Apply ${selectedIds.size}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
