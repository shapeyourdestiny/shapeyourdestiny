"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import styles from "./SendAssignmentsModal.module.css";
import { groupDraftsByInstructor, getDraftStats } from "@/lib/schedule/effective-assignments";
import { formatClassTimes, classTimesVary } from "@/lib/schedule/class-times";

const AVATAR_COLORS = [
  "#3E8FA0",
  "#6FCB55",
  "#3FC0E8",
  "#2B4FA3",
  "#2C6E7D",
  "#1F3F91",
];

function getAvatarColor(name) {
  const hash = (name || "").split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function getInitials(name) {
  if (!name) return "?";
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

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

export default function SendAssignmentsModal({
  isOpen,
  onClose,
  drafts = [],
  classMap = {},
  instructorMap = {},
  warnings = [],
  onApply,
  applying = false,
  season = "Spring 2025",
}) {
  const [selectedInstructors, setSelectedInstructors] = useState(() => new Set());
  const [sendEmails, setSendEmails] = useState(true);
  const [initialized, setInitialized] = useState(false);

  // Group drafts by instructor
  const groupedByInstructor = useMemo(() => {
    return groupDraftsByInstructor(drafts, classMap);
  }, [drafts, classMap]);

  // Initialize selected instructors when modal opens
  if (isOpen && !initialized && groupedByInstructor.size > 0) {
    setSelectedInstructors(new Set(groupedByInstructor.keys()));
    setInitialized(true);
  }

  // Reset when modal closes
  if (!isOpen && initialized) {
    setInitialized(false);
  }

  // Calculate stats
  const stats = useMemo(() => {
    return getDraftStats(drafts, classMap);
  }, [drafts, classMap]);

  // Get warnings by instructor
  const warningsByInstructor = useMemo(() => {
    const result = new Map();
    for (const warning of warnings) {
      const draft = drafts.find((d) => d.id === warning.draftId);
      if (!draft?.profile_id) continue;
      if (!result.has(draft.profile_id)) {
        result.set(draft.profile_id, []);
      }
      result.get(draft.profile_id).push(warning);
    }
    return result;
  }, [warnings, drafts]);

  // Get draft IDs for selected instructors
  const selectedDraftIds = useMemo(() => {
    const ids = [];
    for (const [profileId, entry] of groupedByInstructor) {
      if (selectedInstructors.has(profileId)) {
        for (const draft of entry.drafts) {
          ids.push(draft.id);
        }
      }
    }
    return [...new Set(ids)];
  }, [groupedByInstructor, selectedInstructors]);

  const handleToggleInstructor = (profileId) => {
    setSelectedInstructors((prev) => {
      const next = new Set(prev);
      if (next.has(profileId)) {
        next.delete(profileId);
      } else {
        next.add(profileId);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedInstructors(new Set(groupedByInstructor.keys()));
  };

  const handleSelectNone = () => {
    setSelectedInstructors(new Set());
  };

  const handleApply = () => {
    onApply?.(selectedDraftIds, sendEmails);
  };

  if (!isOpen) return null;

  const instructorList = Array.from(groupedByInstructor.entries()).sort((a, b) => {
    const nameA = a[1].profile?.full_name || "";
    const nameB = b[1].profile?.full_name || "";
    return nameA.localeCompare(nameB);
  });

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        {/* Header */}
        <div className={styles.header}>
          <h2 className={styles.title}>Send {season} assignments</h2>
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

        {/* Summary Tiles */}
        <div className={styles.summaryRow}>
          <div className={`${styles.summaryTile} ${styles.tileGreen}`}>
            <span className={styles.tileNumber}>{stats.added}</span>
            <span className={styles.tileLabel}>Added</span>
          </div>
          {stats.removed > 0 && (
            <div className={`${styles.summaryTile} ${styles.tileRed}`}>
              <span className={styles.tileNumber}>{stats.removed}</span>
              <span className={styles.tileLabel}>Removed</span>
            </div>
          )}
          <div className={`${styles.summaryTile} ${styles.tileBlue}`}>
            <span className={styles.tileNumber}>{stats.instructors}</span>
            <span className={styles.tileLabel}>Emails</span>
          </div>
          {stats.stillOpen > 0 && (
            <div className={`${styles.summaryTile} ${styles.tileOrange}`}>
              <span className={styles.tileNumber}>{stats.stillOpen}</span>
              <span className={styles.tileLabel}>Still open</span>
            </div>
          )}
        </div>

        {/* Instructor List */}
        <div className={styles.body}>
          {/* Select all/none */}
          <div className={styles.selectControls}>
            <button type="button" className={styles.selectBtn} onClick={handleSelectAll}>
              Select all
            </button>
            <span className={styles.selectDivider}>|</span>
            <button type="button" className={styles.selectBtn} onClick={handleSelectNone}>
              Select none
            </button>
          </div>

          <div className={styles.instructorList}>
            {instructorList.map(([profileId, entry]) => {
              const isSelected = selectedInstructors.has(profileId);
              const instructor = entry.profile || instructorMap[profileId];
              const instructorWarnings = warningsByInstructor.get(profileId) || [];
              const hasErrors = instructorWarnings.some((w) => w.severity === "error");

              return (
                <div
                  key={profileId}
                  className={`${styles.instructorCard} ${isSelected ? styles.instructorCardSelected : ""} ${hasErrors ? styles.instructorCardError : ""}`}
                >
                  <label className={styles.checkLabel}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleInstructor(profileId)}
                      disabled={hasErrors}
                    />
                  </label>

                  <div className={styles.instructorInfo}>
                    {instructor?.headshotUrl ? (
                      <Image
                        src={instructor.headshotUrl}
                        alt=""
                        width={40}
                        height={40}
                        className={styles.avatarImg}
                      />
                    ) : (
                      <div
                        className={styles.avatar}
                        style={{ background: getAvatarColor(instructor?.full_name) }}
                      >
                        {getInitials(instructor?.full_name)}
                      </div>
                    )}

                    <div className={styles.instructorMeta}>
                      <span className={styles.instructorName}>
                        {instructor?.full_name || "Unknown"}
                      </span>
                      <span className={styles.changeCount}>
                        {entry.addedCount > 0 && (
                          <span className={styles.addedCount}>+{entry.addedCount}</span>
                        )}
                        {entry.removedCount > 0 && (
                          <span className={styles.removedCount}>-{entry.removedCount}</span>
                        )}
                      </span>
                    </div>
                  </div>

                  <div className={styles.changesList}>
                    {entry.drafts.map((draft, i) => {
                      const cls = draft.cls;
                      const isAdded = draft.type === "added";

                      return (
                        <div key={i} className={styles.changeItem}>
                          <span className={`${styles.changePill} ${isAdded ? styles.pillAdded : styles.pillRemoved}`}>
                            {isAdded ? "+ Added" : "− Removed"}
                          </span>
                          <span className={styles.changeDetails}>
                            {cls?.school?.name || "Class"} · {classTimesVary(cls) ? formatClassTimes(cls) : `${formatDaysShort(cls?.days)} ${formatTime(cls?.time)}`}
                          </span>
                          {!isAdded && draft.replacedBy && (
                            <span className={styles.replacedBy}>
                              → {draft.replacedBy.full_name}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Warnings */}
                  {instructorWarnings.length > 0 && (
                    <div className={styles.warnings}>
                      {instructorWarnings.map((w, i) => (
                        <div
                          key={i}
                          className={`${styles.warning} ${w.severity === "error" ? styles.warningError : styles.warningWarn}`}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M12 9v4M12 17h.01" />
                            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                          </svg>
                          <span>{w.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {instructorList.length === 0 && (
              <div className={styles.emptyState}>
                <p>No assignments in draft</p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className={styles.footer}>
          <div className={styles.footerLeft}>
            <p className={styles.footerNote}>
              Instructors will see their new schedule immediately.
              {sendEmails && " They'll also get an email."}
            </p>
            <label className={styles.emailCheckbox}>
              <input
                type="checkbox"
                checked={sendEmails}
                onChange={(e) => setSendEmails(e.target.checked)}
              />
              <span>Send emails</span>
            </label>
          </div>

          <div className={styles.footerActions}>
            <button
              type="button"
              className={styles.backBtn}
              onClick={onClose}
            >
              Back to draft
            </button>
            <button
              type="button"
              className={styles.confirmBtn}
              onClick={handleApply}
              disabled={applying || selectedInstructors.size === 0}
            >
              {applying
                ? "Sending..."
                : `Confirm and send to ${selectedInstructors.size}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
