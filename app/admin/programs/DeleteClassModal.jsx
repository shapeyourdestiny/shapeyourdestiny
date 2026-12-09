"use client";

import { useState, useEffect, useRef } from "react";
import styles from "./DeleteClassModal.module.css";
import { programLabel } from "@/lib/programs";

/**
 * DeleteClassModal - Modal for safely deleting or archiving a class
 *
 * Two modes:
 * - Mode A (canDelete): Class hasn't started - simple delete confirmation
 * - Mode B (hasHistory): Class has started - offer End class or Archive options
 */
export default function DeleteClassModal({
  impact,
  loading,
  onDelete,
  onEndClass,
  onArchive,
  onCancel,
}) {
  const modalRef = useRef(null);
  const [notifyInstructors, setNotifyInstructors] = useState(true);
  const [action, setAction] = useState(null); // 'delete' | 'end' | 'archive'

  // Close on escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onCancel, loading]);

  // Focus cancel button on mount
  useEffect(() => {
    const modal = modalRef.current;
    if (!modal) return;
    const cancelBtn = modal.querySelector("[data-cancel]");
    cancelBtn?.focus();
  }, []);

  if (!impact) return null;

  const {
    schoolName,
    program,
    pastSessions,
    upcomingSessions,
    sessionChanges,
    sessionReviews,
    classNotes,
    assignedInstructors,
    hasHistory,
    inPaidPeriod,
    paidPeriods,
  } = impact;

  const programName = programLabel(program);
  const instructorNames = assignedInstructors?.map((i) => i.name?.split(" ")[0]).join(" and ") || "";

  // Can delete if no history
  const canDelete = !hasHistory;

  // Handle confirm action
  const handleConfirm = async () => {
    if (action === "delete") {
      await onDelete(notifyInstructors);
    } else if (action === "end") {
      await onEndClass(notifyInstructors);
    } else if (action === "archive") {
      await onArchive();
    }
  };

  return (
    <>
      <div className={styles.overlay} onClick={loading ? undefined : onCancel} />
      <div className={styles.modal} ref={modalRef} role="dialog" aria-modal="true">
        {canDelete ? (
          // Mode A: Class hasn't started - simple delete
          <>
            <h3 className={styles.title}>
              Delete {schoolName} · {programName}?
            </h3>
            <p className={styles.message}>
              This removes the class and its {upcomingSessions} upcoming session{upcomingSessions !== 1 ? "s" : ""}.
              {instructorNames && (
                <> {instructorNames} will be unassigned and it comes off their schedules.</>
              )}
              {" "}This cannot be undone.
            </p>

            {assignedInstructors?.length > 0 && (
              <label className={styles.checkbox}>
                <input
                  type="checkbox"
                  checked={notifyInstructors}
                  onChange={(e) => setNotifyInstructors(e.target.checked)}
                />
                <span>Let {instructorNames} know it was canceled</span>
              </label>
            )}

            <div className={styles.actions}>
              <button
                className={styles.cancelBtn}
                onClick={onCancel}
                disabled={loading}
                data-cancel
              >
                Cancel
              </button>
              <button
                className={styles.deleteBtn}
                onClick={() => onDelete(notifyInstructors)}
                disabled={loading}
              >
                {loading ? "Deleting..." : "Delete class"}
              </button>
            </div>
          </>
        ) : (
          // Mode B: Class has history - offer options
          <>
            <h3 className={styles.title}>This class has already started</h3>

            <div className={styles.impactBox}>
              <div className={styles.impactRow}>
                <span className={styles.impactLabel}>Sessions held</span>
                <span className={styles.impactValue}>{pastSessions}</span>
              </div>
              {(sessionReviews > 0 || sessionChanges > 0) && (
                <div className={styles.impactRow}>
                  <span className={styles.impactLabel}>History</span>
                  <span className={styles.impactValue}>
                    {[
                      sessionReviews > 0 && `${sessionReviews} review${sessionReviews !== 1 ? "s" : ""}`,
                      sessionChanges > 0 && `${sessionChanges} sub/absence${sessionChanges !== 1 ? "s" : ""}`,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </div>
              )}
              {classNotes > 0 && (
                <div className={styles.impactRow}>
                  <span className={styles.impactLabel}>Class notes</span>
                  <span className={styles.impactValue}>{classNotes}</span>
                </div>
              )}
              {inPaidPeriod && (
                <div className={styles.impactWarning}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                  <span>
                    Part of paid payroll ({paidPeriods.join(", ")}). Deleting would change past pay.
                  </span>
                </div>
              )}
            </div>

            <p className={styles.optionsIntro}>
              Choose how to handle this class:
            </p>

            <div className={styles.optionsList}>
              <button
                className={`${styles.optionBtn} ${action === "end" ? styles.optionBtnActive : ""}`}
                onClick={() => setAction("end")}
                disabled={loading}
              >
                <div className={styles.optionHeader}>
                  <span className={styles.optionRadio} data-checked={action === "end"} />
                  <span className={styles.optionTitle}>End class</span>
                  <span className={styles.optionTag}>Recommended</span>
                </div>
                <p className={styles.optionDesc}>
                  Set end date to now. Removes future sessions but keeps all history and payroll records.
                </p>
              </button>

              <button
                className={`${styles.optionBtn} ${action === "archive" ? styles.optionBtnActive : ""}`}
                onClick={() => setAction("archive")}
                disabled={loading}
              >
                <div className={styles.optionHeader}>
                  <span className={styles.optionRadio} data-checked={action === "archive"} />
                  <span className={styles.optionTitle}>Archive</span>
                </div>
                <p className={styles.optionDesc}>
                  Hide from Programs but keep everything for payroll and reports. Can be unarchived later.
                </p>
              </button>
            </div>

            {action === "end" && assignedInstructors?.length > 0 && (
              <label className={styles.checkbox}>
                <input
                  type="checkbox"
                  checked={notifyInstructors}
                  onChange={(e) => setNotifyInstructors(e.target.checked)}
                />
                <span>Let {instructorNames} know</span>
              </label>
            )}

            <div className={styles.actions}>
              <button
                className={styles.cancelBtn}
                onClick={onCancel}
                disabled={loading}
                data-cancel
              >
                Cancel
              </button>
              <button
                className={styles.confirmBtn}
                onClick={handleConfirm}
                disabled={loading || !action}
              >
                {loading
                  ? action === "end"
                    ? "Ending..."
                    : "Archiving..."
                  : action === "end"
                  ? "End class"
                  : action === "archive"
                  ? "Archive"
                  : "Select an option"}
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
