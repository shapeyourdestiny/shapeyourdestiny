"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import styles from "./SlotMenu.module.css";
import BottomSheet from "../components/BottomSheet";
import { SlotStatus } from "@/lib/schedule/session-staff";
import { deleteSessionChangeAction, updateSessionChangeAction } from "@/lib/schedule/actions";

/**
 * Slot menu popover for instructor slot actions.
 * Shows different options based on slot state.
 */
export default function SlotMenu({
  open,
  anchorRect,
  cls,
  slotType,
  slotState,
  date,
  isMobile,
  instructors = [],
  onClose,
  onMarkOut,
  onRefresh,
}) {
  const popoverRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [showSubPicker, setShowSubPicker] = useState(false);
  const [subSearch, setSubSearch] = useState("");

  // Close on escape or click outside
  useEffect(() => {
    if (!open || isMobile) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };

    const handleClickOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open, isMobile, onClose]);

  // Reset state when menu closes - use cleanup function
  useEffect(() => {
    if (!open) return;
    // Menu just opened - nothing to do
    return () => {
      // Menu closing - reset state
      setShowSubPicker(false);
      setSubSearch("");
    };
  }, [open]);

  // Filter instructors for sub picker
  const availableSubs = useMemo(() => {
    // Show subs when picker is open or when status is NEEDS_SUB (picker always visible)
    const isNeedsSub = slotState?.status === SlotStatus.NEEDS_SUB;
    if ((!showSubPicker && !isNeedsSub) || !instructors.length) return [];
    const search = subSearch.toLowerCase().trim();
    return instructors.filter(i => {
      // Exclude the absent instructor
      if (i.id === slotState?.absentInstructor?.id) return false;
      // Exclude the current sub (they're already the sub)
      if (i.id === slotState?.actualInstructor?.id) return false;
      // Search filter
      if (search && !i.full_name?.toLowerCase().includes(search)) return false;
      return true;
    });
  }, [instructors, subSearch, showSubPicker, slotState]);

  // Handle changing the sub on an existing session change
  const handleChangeSub = async (newSubId) => {
    if (!slotState?.sessionChangeId || loading) return;
    setLoading(true);
    try {
      await updateSessionChangeAction(slotState.sessionChangeId, { subProfileId: newSubId });
      await onRefresh();
      onClose();
    } catch (err) {
      console.error("Failed to change sub:", err);
    } finally {
      setLoading(false);
    }
  };

  if (!open || !slotState) return null;

  const { status, actualInstructor, absentInstructor, sessionChangeId } = slotState;

  // Format date for display
  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr + "T00:00:00");
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  };

  // Handle "is back" action (delete session change)
  const handleIsBack = async () => {
    if (!sessionChangeId || loading) return;
    setLoading(true);
    try {
      await deleteSessionChangeAction(sessionChangeId);
      await onRefresh();
      onClose();
    } catch (err) {
      console.error("Failed to mark instructor as back:", err);
    } finally {
      setLoading(false);
    }
  };

  // Build menu options based on slot state
  const renderMenuOptions = () => {
    const dateDisplay = formatDate(date);

    // Normal slot - regular instructor teaching
    if (status === SlotStatus.NORMAL && actualInstructor) {
      return (
        <>
          <button
            className={styles.menuOption}
            onClick={() => onMarkOut(cls, slotType, date, actualInstructor)}
          >
            <span className={styles.optionText}>Mark out for {dateDisplay}</span>
          </button>
          <button
            className={styles.menuOption}
            onClick={() => onMarkOut(cls, slotType, date, actualInstructor)}
          >
            <span className={styles.optionText}>Swap for {dateDisplay} only</span>
          </button>
          <div className={styles.menuDivider} />
          <a
            href={`/admin/programs?class=${cls.id}`}
            className={`${styles.menuOption} ${styles.dangerOption}`}
          >
            <span className={styles.optionText}>Remove from this class</span>
          </a>
        </>
      );
    }

    // Sub slot - substitute teaching
    if (status === SlotStatus.SUB && actualInstructor) {
      const firstName = absentInstructor?.full_name?.split(" ")[0] || "them";

      // Show sub picker if changing sub
      if (showSubPicker) {
        return (
          <div className={styles.subPickerContainer}>
            <div className={styles.subPickerHeader}>
              <button
                className={styles.backBtn}
                onClick={() => setShowSubPicker(false)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>
              <span>Change sub</span>
            </div>
            <div className={styles.subPickerSearch}>
              <input
                type="text"
                placeholder="Search instructors..."
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
                autoFocus
              />
            </div>
            <div className={styles.subPickerList}>
              {availableSubs.length === 0 ? (
                <div className={styles.subPickerEmpty}>No instructors available</div>
              ) : (
                availableSubs.map((instructor) => (
                  <button
                    key={instructor.id}
                    className={styles.subPickerRow}
                    onClick={() => handleChangeSub(instructor.id)}
                    disabled={loading}
                  >
                    <span className={styles.subPickerName}>{instructor.full_name}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        );
      }

      return (
        <>
          <button
            className={styles.menuOption}
            onClick={() => setShowSubPicker(true)}
          >
            <span className={styles.optionText}>Change the sub</span>
          </button>
          <button
            className={styles.menuOption}
            onClick={handleIsBack}
            disabled={loading}
          >
            <span className={styles.optionText}>
              {loading ? "Updating..." : `${firstName} is back`}
            </span>
          </button>
        </>
      );
    }

    // Needs sub slot - someone is out, no sub assigned yet
    if (status === SlotStatus.NEEDS_SUB) {
      const firstName = absentInstructor?.full_name?.split(" ")[0] || "them";

      // Always show sub picker directly for needs sub
      return (
        <div className={styles.subPickerContainer}>
            <div className={styles.subPickerHeader}>
              <span>Find a sub for {firstName}</span>
            </div>
            <div className={styles.subPickerSearch}>
              <input
                type="text"
                placeholder="Search instructors..."
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
                autoFocus
              />
            </div>
            <div className={styles.subPickerList}>
              {availableSubs.length === 0 ? (
                <div className={styles.subPickerEmpty}>No instructors available</div>
              ) : (
                availableSubs.map((instructor) => (
                  <button
                    key={instructor.id}
                    className={styles.subPickerRow}
                    onClick={() => handleChangeSub(instructor.id)}
                    disabled={loading}
                  >
                    <span className={styles.subPickerName}>{instructor.full_name}</span>
                  </button>
                ))
              )}
            </div>
            <div className={styles.subPickerFooter}>
              <button
                className={styles.menuOption}
                onClick={handleIsBack}
                disabled={loading}
              >
                <span className={styles.optionText}>
                  {loading ? "Updating..." : `${firstName} is back`}
                </span>
              </button>
            </div>
          </div>
        );
    }

    // One-time slot - temp assignment
    if (status === SlotStatus.ONE_TIME && actualInstructor) {
      return (
        <>
          <button
            className={styles.menuOption}
            onClick={handleIsBack}
            disabled={loading}
          >
            <span className={styles.optionText}>
              {loading ? "Removing..." : "Remove one-time assignment"}
            </span>
          </button>
        </>
      );
    }

    // Empty slot - no one assigned
    if (status === SlotStatus.EMPTY) {
      return (
        <>
          <a
            href={`/admin/programs?class=${cls.id}`}
            className={styles.menuOption}
          >
            <span className={styles.optionText}>Assign every week</span>
          </a>
          <button
            className={styles.menuOption}
            onClick={() => onMarkOut(cls, slotType, date, null)}
          >
            <span className={styles.optionText}>Just {dateDisplay}</span>
          </button>
        </>
      );
    }

    return null;
  };

  // Mobile: use bottom sheet
  if (isMobile) {
    return (
      <BottomSheet
        open={open}
        onClose={onClose}
        title={actualInstructor?.full_name || "Slot options"}
      >
        <div className={styles.mobileMenu}>
          {renderMenuOptions()}
        </div>
      </BottomSheet>
    );
  }

  // Desktop: popover
  const popoverStyle = {
    position: "fixed",
    top: anchorRect?.bottom + 8 || 0,
    left: anchorRect?.left || 0,
    minWidth: 270,
  };

  // Adjust if popover would go off-screen
  if (anchorRect) {
    if (anchorRect.left + 270 > window.innerWidth) {
      popoverStyle.left = window.innerWidth - 280;
    }
    if (anchorRect.bottom + 200 > window.innerHeight) {
      popoverStyle.top = anchorRect.top - 180;
    }
  }

  return (
    <div
      className={styles.popover}
      style={popoverStyle}
      ref={popoverRef}
      role="menu"
    >
      <div className={styles.popoverHeader}>
        {actualInstructor ? (
          <span className={styles.instructorName}>{actualInstructor.full_name}</span>
        ) : absentInstructor ? (
          <span className={styles.instructorName}>{absentInstructor.full_name} (out)</span>
        ) : (
          <span className={styles.emptyTitle}>Empty slot</span>
        )}
      </div>
      <div className={styles.popoverContent}>
        {renderMenuOptions()}
      </div>
    </div>
  );
}
