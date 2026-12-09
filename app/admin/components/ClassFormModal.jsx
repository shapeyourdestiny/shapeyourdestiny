"use client";

import { useEffect, useRef } from "react";
import ClassForm from "./ClassForm";
import styles from "./ClassFormModal.module.css";

/**
 * ClassFormModal - Modal wrapper for ClassForm
 *
 * Usage:
 *   <ClassFormModal
 *     open={showModal}
 *     onClose={() => setShowModal(false)}
 *     mode="add"
 *     districts={data.districts}
 *     holidays={data.holidays}
 *     programOffDays={data.programOffDays}
 *     instructors={data.instructors}
 *     onSave={handleDataChange}
 *     prefilledDistrictId={selectedDistrictId}
 *     prefilledSchoolId={selectedSchoolId}
 *     prefilledDay={selectedDay}
 *   />
 */
export default function ClassFormModal({
  open,
  onClose,
  ...formProps
}) {
  const overlayRef = useRef(null);

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // Handle overlay click
  const handleOverlayClick = (e) => {
    if (e.target === overlayRef.current) {
      onClose?.();
    }
  };

  if (!open) return null;

  return (
    <div
      ref={overlayRef}
      className={styles.overlay}
      onClick={handleOverlayClick}
    >
      <ClassForm
        {...formProps}
        onClose={onClose}
      />
    </div>
  );
}
