"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import styles from "./Modal.module.css";

/**
 * Shared centered modal for all instructor profile popups.
 *
 * Features:
 * - Overlay rgba(20,35,90,.42), white modal, radius 22px, width 640px (max 92vw)
 * - Header with title (Baloo 20px navy) and round close button
 * - Footer with tint background, Cancel and Save on the right
 * - Closes with Escape, overlay click, or Cancel
 * - "Discard changes?" confirmation if hasUnsavedChanges is true
 * - Focus trap and return focus after close
 * - Body scrolls when taller than screen
 * - On mobile, fills width with 12px side margins
 */
export default function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  hasUnsavedChanges = false,
  hideHeader = false,
  hideFooter = false,
  onSave,
  saveLabel = "Save changes",
  cancelLabel = "Cancel",
  saving = false,
  saveDisabled = false,
  width,
}) {
  const [mounted, setMounted] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const modalRef = useRef(null);
  const triggerRef = useRef(null);

  // Track the element that opened the modal
  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement;
    }
  }, [open]);

  // Set mounted state after initial render
  useEffect(() => {
    setMounted(true); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);

  // Lock body scroll when open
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

  // Handle close with optional discard confirmation
  const handleClose = useCallback(() => {
    if (hasUnsavedChanges) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  }, [hasUnsavedChanges, onClose]);

  // Confirm discard
  const handleConfirmDiscard = () => {
    setShowDiscardConfirm(false);
    onClose();
  };

  // Cancel discard
  const handleCancelDiscard = () => {
    setShowDiscardConfirm(false);
  };

  // Handle escape key
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, handleClose]);

  // Focus trap
  useEffect(() => {
    if (!open || !modalRef.current) return;

    const modal = modalRef.current;
    const focusableElements = modal.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    // Focus first element when modal opens
    if (firstElement) {
      setTimeout(() => firstElement.focus(), 50);
    }

    const handleTabKey = (e) => {
      if (e.key !== "Tab") return;

      if (e.shiftKey) {
        if (document.activeElement === firstElement) {
          e.preventDefault();
          lastElement?.focus();
        }
      } else {
        if (document.activeElement === lastElement) {
          e.preventDefault();
          firstElement?.focus();
        }
      }
    };

    modal.addEventListener("keydown", handleTabKey);
    return () => modal.removeEventListener("keydown", handleTabKey);
  }, [open]);

  // Return focus when modal closes
  useEffect(() => {
    if (!open && triggerRef.current) {
      triggerRef.current.focus();
    }
  }, [open]);

  if (!open || !mounted) return null;

  const modalStyle = width ? { maxWidth: width } : {};

  const modalContent = (
    <div className={styles.overlay} onClick={handleClose}>
      <div
        ref={modalRef}
        className={styles.modal}
        style={modalStyle}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? "modal-title" : undefined}
      >
        {/* Header */}
        {!hideHeader && (
          <div className={styles.header}>
            <h2 id="modal-title" className={styles.title}>
              {title}
            </h2>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={handleClose}
              aria-label="Close"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        {/* Body */}
        <div className={styles.body}>{children}</div>

        {/* Footer */}
        {!hideFooter && (
          <div className={styles.footer}>
            {footer || (
              <div className={styles.footerRight}>
                <button
                  type="button"
                  className={styles.cancelBtn}
                  onClick={handleClose}
                  disabled={saving}
                >
                  {cancelLabel}
                </button>
                {onSave && (
                  <button
                    type="button"
                    className={styles.saveBtn}
                    onClick={onSave}
                    disabled={saving || saveDisabled}
                  >
                    {saving ? "Saving..." : saveLabel}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Discard confirmation overlay */}
        {showDiscardConfirm && (
          <div className={styles.discardOverlay}>
            <div className={styles.discardBox}>
              <p>Discard changes?</p>
              <div className={styles.discardActions}>
                <button
                  type="button"
                  className={styles.discardKeep}
                  onClick={handleCancelDiscard}
                >
                  Keep editing
                </button>
                <button
                  type="button"
                  className={styles.discardConfirm}
                  onClick={handleConfirmDiscard}
                >
                  Discard
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
