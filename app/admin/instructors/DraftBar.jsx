"use client";

import styles from "./DraftBar.module.css";

export default function DraftBar({
  draftCount = 0,
  addedCount = 0,
  removedCount = 0,
  onReview,
  onApply: _onApply,
  applying: _applying = false,
}) {
  if (draftCount === 0) return null;

  // Build a descriptive message
  let changeText = `${draftCount} change${draftCount !== 1 ? "s" : ""}`;
  if (addedCount > 0 && removedCount > 0) {
    changeText = `${addedCount} added, ${removedCount} removed`;
  } else if (addedCount > 0) {
    changeText = `${addedCount} assignment${addedCount !== 1 ? "s" : ""}`;
  } else if (removedCount > 0) {
    changeText = `${removedCount} removal${removedCount !== 1 ? "s" : ""}`;
  }

  return (
    <div className={styles.bar}>
      <div className={styles.content}>
        <div className={styles.message}>
          <span className={styles.dot} />
          <span className={styles.text}>
            <strong>Draft:</strong> {changeText} pending. Instructors won&apos;t see changes until you send.
          </span>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.reviewBtn}
            onClick={onReview}
          >
            Review & Send
          </button>
        </div>
      </div>
    </div>
  );
}
