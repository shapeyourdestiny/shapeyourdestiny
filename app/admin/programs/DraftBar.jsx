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
// Uses requestAnimationFrame to defer setState (satisfies react-hooks/set-state-in-effect)
function useTimeAgo(dateStr) {
  const [timeAgo, setTimeAgo] = useState("");
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;

    // Defer initial setState to avoid sync setState in effect warning
    const rafId = requestAnimationFrame(() => {
      if (mountedRef.current) {
        setTimeAgo(formatTimeAgo(dateStr));
      }
    });

    // Update every minute
    const interval = setInterval(() => {
      if (mountedRef.current) {
        setTimeAgo(formatTimeAgo(dateStr));
      }
    }, 60000);

    return () => {
      mountedRef.current = false;
      cancelAnimationFrame(rafId);
      clearInterval(interval);
    };
  }, [dateStr]);

  return timeAgo;
}

export default function DraftBar({
  drafts = [],
  classMap = {},
  onShowDraftsOnly,
  onDiscardDrafts,
  onReviewAndSend,
  discarding = false,
}) {
  // Calculate stats
  const stats = useMemo(() => {
    return getDraftStats(drafts, classMap);
  }, [drafts, classMap]);

  // Find last modifier
  const lastDraft = useMemo(() => {
    if (drafts.length === 0) return null;
    // Sort by updated_at descending
    const sorted = [...drafts].sort((a, b) => {
      const dateA = new Date(a.updated_at || a.created_at);
      const dateB = new Date(b.updated_at || b.created_at);
      return dateB - dateA;
    });
    return sorted[0];
  }, [drafts]);

  // Must call hooks before any early returns
  const lastModifiedTime = useTimeAgo(lastDraft?.updated_at || lastDraft?.created_at);

  if (drafts.length === 0) {
    return null;
  }

  const changeText = pluralize(drafts.length, "change");
  const instructorText = pluralize(stats.instructors, "instructor");
  const lastModifier = lastDraft?.creator?.full_name || "Unknown";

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
          Last changed by {lastModifier} · {lastModifiedTime}
        </div>
      </div>

      <div className={styles.actions}>
        <button
          className={styles.linkBtn}
          onClick={onShowDraftsOnly}
        >
          Show only drafts
        </button>

        <button
          className={styles.discardBtn}
          onClick={onDiscardDrafts}
          disabled={discarding}
        >
          {discarding ? "Discarding..." : "Discard draft"}
        </button>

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
