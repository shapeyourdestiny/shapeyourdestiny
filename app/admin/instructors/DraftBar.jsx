"use client";

import styles from "./DraftBar.module.css";

export default function DraftBar({
  draftCount = 0,
  onReview,
  onApply,
  applying = false,
}) {
  if (draftCount === 0) return null;

  return (
    <div className={styles.bar}>
      <div className={styles.content}>
        <div className={styles.message}>
          <span className={styles.icon}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </span>
          <span className={styles.text}>
            <strong>Draft plan:</strong> {draftCount} assignment{draftCount !== 1 ? "s" : ""} not applied yet...
          </span>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.reviewBtn}
            onClick={onReview}
          >
            Review
          </button>
          <button
            type="button"
            className={styles.applyBtn}
            onClick={onApply}
            disabled={applying}
          >
            {applying ? "Applying..." : `Apply ${draftCount}`}
          </button>
        </div>
      </div>
    </div>
  );
}
