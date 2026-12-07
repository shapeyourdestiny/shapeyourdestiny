"use client";

import { useState, useMemo } from "react";
import styles from "./InstructorPicker.module.css";
import { slotLabel } from "@/lib/schedule/slots";

/**
 * Smart instructor picker component for assigning coaches to classes.
 * Shows fit status, workload, conflicts, and allows assignment with confirm dialogs.
 *
 * @param {Object} props
 * @param {Array} props.instructors - Instructors with fit info from getInstructorsWithFitForClass
 * @param {Object} props.classRow - The class being assigned to
 * @param {function} props.onAssign - Callback when instructor is assigned (profileId, slotType)
 * @param {function} props.onRemind - Callback to send availability reminder (profileId)
 * @param {function} props.onClose - Callback to close the picker
 * @param {string} props.slotType - Slot type being assigned ('instructor_1' or 'instructor_2')
 * @param {boolean} props.loading - Whether an action is in progress
 */
export default function InstructorPicker({
  instructors = [],
  classRow,
  onAssign,
  onRemind,
  onClose,
  slotType = "instructor_1",
  loading = false,
}) {
  const [confirmInstructor, setConfirmInstructor] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Filter instructors by search query
  const filteredInstructors = useMemo(() => {
    if (!searchQuery.trim()) return instructors;
    const query = searchQuery.toLowerCase();
    return instructors.filter((i) =>
      i.full_name?.toLowerCase().includes(query)
    );
  }, [instructors, searchQuery]);

  // Group instructors by fit status
  const groups = useMemo(() => {
    const fits = [];
    const partial = [];
    const conflicts = [];
    const unavailable = [];
    const unknown = [];

    for (const instructor of filteredInstructors) {
      if (instructor.isAssigned) {
        fits.unshift(instructor); // Current assignment at top
      } else if (instructor.hasConflict) {
        conflicts.push(instructor);
      } else if (instructor.fitStatus === "fits") {
        fits.push(instructor);
      } else if (instructor.fitStatus === "partial") {
        partial.push(instructor);
      } else if (instructor.fitStatus === "none") {
        unavailable.push(instructor);
      } else {
        unknown.push(instructor);
      }
    }

    return { fits, partial, conflicts, unavailable, unknown };
  }, [filteredInstructors]);

  const handleAssignClick = (instructor) => {
    // If fits and no conflicts, assign directly
    if (instructor.fitStatus === "fits" && !instructor.hasConflict) {
      onAssign?.(instructor.id, slotType);
    } else {
      // Show confirmation
      setConfirmInstructor(instructor);
    }
  };

  const handleConfirmAssign = () => {
    if (confirmInstructor) {
      onAssign?.(confirmInstructor.id, slotType);
      setConfirmInstructor(null);
    }
  };

  const getFitPillClass = (instructor) => {
    if (instructor.isAssigned) return styles.fitAssigned;
    if (instructor.hasConflict) return styles.fitConflict;
    if (instructor.fitStatus === "fits") return styles.fitGreen;
    if (instructor.fitStatus === "partial") return styles.fitAmber;
    if (instructor.fitStatus === "none") return styles.fitRed;
    return styles.fitGray;
  };

  const getFitLabel = (instructor) => {
    if (instructor.isAssigned) return "Assigned";
    if (instructor.hasConflict) {
      const c = instructor.conflicts[0];
      return `Busy: ${c?.schoolName} ${c?.conflictDays?.join(", ")}`;
    }
    if (instructor.fitStatus === "fits") {
      return instructor.fitDays?.length === 1
        ? `Fits ${instructor.fitDays[0]}`
        : "Fits all days";
    }
    if (instructor.fitStatus === "partial") {
      return `${instructor.fitDays?.join(", ")} only`;
    }
    if (instructor.fitStatus === "none") {
      return `Not free ${instructor.missDays?.join("/")}`;
    }
    return "No availability yet";
  };

  const renderInstructorRow = (instructor) => {
    const isDisabled = instructor.isAssigned || loading;

    return (
      <div
        key={instructor.id}
        className={`${styles.row} ${instructor.isAssigned ? styles.rowAssigned : ""}`}
      >
        <div className={styles.rowMain}>
          <div className={styles.nameWrap}>
            <span
              className={styles.colorDot}
              style={{ background: instructor.color || "#1F3F91" }}
            />
            <span className={styles.name}>{instructor.full_name}</span>
          </div>

          <span className={`${styles.fitPill} ${getFitPillClass(instructor)}`}>
            {getFitLabel(instructor)}
          </span>
        </div>

        <div className={styles.rowMeta}>
          <div className={styles.loadBar}>
            <div
              className={styles.loadFill}
              style={{
                width: `${Math.min(100, ((instructor.currentLoad || 0) / (instructor.maxClassesPerWeek || 10)) * 100)}%`,
              }}
            />
          </div>
          <span className={styles.loadText}>
            {instructor.maxClassesPerWeek
              ? `${instructor.currentLoad || 0} of ${instructor.maxClassesPerWeek}`
              : `${instructor.currentLoad || 0} classes`}
          </span>
        </div>

        <div className={styles.rowActions}>
          {instructor.fitStatus === "unknown" ? (
            <button
              type="button"
              className={styles.remindBtn}
              onClick={() => onRemind?.(instructor.id)}
              disabled={loading}
            >
              Remind
            </button>
          ) : instructor.isAssigned ? (
            <span className={styles.assignedLabel}>Current</span>
          ) : (
            <button
              type="button"
              className={styles.assignBtn}
              onClick={() => handleAssignClick(instructor)}
              disabled={isDisabled}
            >
              {instructor.fitStatus === "fits" && !instructor.hasConflict
                ? "Assign"
                : "Assign anyway"}
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderSection = (title, items, faded = false) => {
    if (items.length === 0) return null;

    return (
      <div className={`${styles.section} ${faded ? styles.sectionFaded : ""}`}>
        <div className={styles.sectionHeader}>{title}</div>
        {items.map(renderInstructorRow)}
      </div>
    );
  };

  return (
    <div className={styles.picker}>
      <div className={styles.header}>
        <h3 className={styles.title}>
          Assign {slotLabel(slotType)}
        </h3>
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onClose}
          aria-label="Close"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className={styles.classInfo}>
        <span className={styles.schoolName}>{classRow?.schools?.name}</span>
        <span className={styles.classTime}>
          {classRow?.days?.join("/")} {classRow?.time}
        </span>
      </div>

      <div className={styles.search}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="11" cy="11" r="8" />
          <path d="M21 21l-4.35-4.35" />
        </svg>
        <input
          type="text"
          placeholder="Search instructors..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className={styles.searchInput}
        />
      </div>

      <div className={styles.list}>
        {renderSection("Available", groups.fits)}
        {renderSection("Partial fit", groups.partial)}
        {renderSection("Has conflict", groups.conflicts, true)}
        {renderSection("Not available", groups.unavailable, true)}
        {renderSection("No availability set", groups.unknown, true)}

        {filteredInstructors.length === 0 && (
          <div className={styles.emptyState}>
            {searchQuery ? "No instructors match your search" : "No instructors found"}
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {confirmInstructor && (
        <div className={styles.modalOverlay} onClick={() => setConfirmInstructor(null)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h4 className={styles.modalTitle}>Assign anyway?</h4>
            <p className={styles.modalText}>
              <strong>{confirmInstructor.full_name}</strong>
              {confirmInstructor.hasConflict
                ? ` has a scheduling conflict: ${confirmInstructor.conflicts[0]?.schoolName} on ${confirmInstructor.conflicts[0]?.conflictDays?.join(", ")}.`
                : confirmInstructor.fitStatus === "partial"
                  ? ` is only available on ${confirmInstructor.fitDays?.join(", ")}.`
                  : confirmInstructor.fitStatus === "none"
                    ? ` is not available on ${confirmInstructor.missDays?.join(" or ")}.`
                    : " hasn't set their availability yet."}
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalCancel}
                onClick={() => setConfirmInstructor(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.modalConfirm}
                onClick={handleConfirmAssign}
                disabled={loading}
              >
                Assign anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
