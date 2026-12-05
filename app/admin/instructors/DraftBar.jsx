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
          <span className={styles.dot} />
          <span className={styles.text}>
            <strong>Draft plan:</strong> {draftCount} assignment{draftCount !== 1 ? "s" : ""} not applied yet. Nobody is notified until you apply.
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
