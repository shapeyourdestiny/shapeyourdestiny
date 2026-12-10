"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import styles from "./DraftBar.module.css";
import { getDraftStats } from "@/lib/schedule/effective-assignments";

function pluralize(count, singular, plural) {
  return count === 1 ? `${count} ${singular}` : `${count} ${plural || singular + "s"}`;
}

function formatTimeAgo(dateStr) {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "yesterday";
  return `${diffDays}d ago`;
}

// Hook to safely compute time-ago only on client (avoids hydration mismatch)
// Returns null on initial render, computed value after mount
function useTimeAgo(dateStr) {
  const [timeAgo, setTimeAgo] = useState(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;

    // Initial value after mount
    const timeoutId = setTimeout(() => {
      if (mountedRef.current) {
        setTimeAgo(formatTimeAgo(dateStr));
      }
    }, 0);

    // Update every minute
    const interval = setInterval(() => {
      if (mountedRef.current) {
        setTimeAgo(formatTimeAgo(dateStr));
      }
    }, 60000);

    return () => {
      mountedRef.current = false;
      clearTimeout(timeoutId);
      clearInterval(interval);
    };
  }, [dateStr]);

  return timeAgo;
}

export default function DraftBar({
  // Full interface (Programs page)
  drafts = [],
  classMap = {},
  onShowDraftsOnly,
  onDiscardDrafts,
  onReviewAndSend,
  discarding = false,
  // Simple interface (backward compatibility)
  draftCount,
  addedCount = 0,
  removedCount = 0,
  onReview,
  onApply: _onApply,
  applying: _applying = false,
}) {
  // Determine which interface is being used
  const useSimpleInterface = typeof draftCount === "number";
  const effectiveDraftCount = useSimpleInterface ? draftCount : drafts.length;

  // Calculate stats for full interface
  const stats = useMemo(() => {
    if (useSimpleInterface) return { instructors: 0 };
    return getDraftStats(drafts, classMap);
  }, [drafts, classMap, useSimpleInterface]);

  // Find last modifier for full interface
  const lastDraft = useMemo(() => {
    if (useSimpleInterface || drafts.length === 0) return null;
    // Sort by updated_at descending
    const sorted = [...drafts].sort((a, b) => {
      const dateA = new Date(a.updated_at || a.created_at);
      const dateB = new Date(b.updated_at || b.created_at);
      return dateB - dateA;
    });
    return sorted[0];
  }, [drafts, useSimpleInterface]);

  // Must call hooks before any early returns
  const lastModifiedTime = useTimeAgo(lastDraft?.updated_at || lastDraft?.created_at);

  if (effectiveDraftCount === 0) {
    return null;
  }

  // Build change text
  let changeText;
  if (useSimpleInterface) {
    changeText = `${effectiveDraftCount} change${effectiveDraftCount !== 1 ? "s" : ""}`;
    if (addedCount > 0 && removedCount > 0) {
      changeText = `${addedCount} added, ${removedCount} removed`;
    } else if (addedCount > 0) {
      changeText = `${addedCount} assignment${addedCount !== 1 ? "s" : ""}`;
    } else if (removedCount > 0) {
      changeText = `${removedCount} removal${removedCount !== 1 ? "s" : ""}`;
    }
  } else {
    changeText = pluralize(drafts.length, "change");
  }

  const instructorText = !useSimpleInterface ? pluralize(stats.instructors, "instructor") : null;
  const lastModifier = lastDraft?.creator?.full_name || "Unknown";

  // Simple interface - more compact display
  if (useSimpleInterface) {
    return (
      <div className={styles.draftBar}>
        <div className={styles.iconTile}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4 12.5-12.5z" />
          </svg>
        </div>

        <div className={styles.content}>
          <div className={styles.mainText}>
            <strong>Draft:</strong> {changeText} pending. Instructors won&apos;t see changes until you send.
          </div>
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
    );
  }

  // Full interface
  return (
    <div className={styles.draftBar}>
      <div className={styles.iconTile}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4 12.5-12.5z" />
        </svg>
      </div>

      <div className={styles.content}>
        <div className={styles.mainText}>
          Draft schedule: {changeText} for {instructorText}, not sent yet
        </div>
        <div className={styles.subText}>
          Last changed by {lastModifier}{lastModifiedTime ? ` · ${lastModifiedTime}` : ""}
        </div>
      </div>

      <div className={styles.actions}>
        {onShowDraftsOnly && (
          <button
            className={styles.linkBtn}
            onClick={onShowDraftsOnly}
          >
            Show only drafts
          </button>
        )}

        {onDiscardDrafts && (
          <button
            className={styles.discardBtn}
            onClick={onDiscardDrafts}
            disabled={discarding}
          >
            {discarding ? "Discarding..." : "Discard draft"}
          </button>
        )}

        <button
          className={styles.reviewBtn}
          onClick={onReviewAndSend}
        >
          Review and send
        </button>
      </div>
    </div>
  );
}
