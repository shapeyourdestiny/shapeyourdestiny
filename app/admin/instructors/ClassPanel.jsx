"use client";

import { useState, useMemo, useCallback, useRef } from "react";
import styles from "./ClassPanel.module.css";
import { fitsClass } from "@/lib/availability/match";

function formatTime(timeStr) {
  if (!timeStr) return "";
  // Handle "2:30pm" format
  const match = timeStr.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (!match) return timeStr;

  let hours = parseInt(match[1], 10);
  const mins = match[2];
  const ampm = match[3]?.toLowerCase() || "";

  // If no am/pm, it might be 24-hour format
  if (!ampm) {
    const h = hours;
    if (h >= 12) {
      return `${h === 12 ? 12 : h - 12}:${mins}pm`;
    }
    return `${h === 0 ? 12 : h}:${mins}am`;
  }

  return `${hours}:${mins}${ampm}`;
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T12:00:00");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

function formatDaysShort(days) {
  if (!days || days.length === 0) return "";
  const abbrev = {
    Mon: "M",
    Tue: "T",
    Wed: "W",
    Thu: "Th",
    Fri: "F",
    Monday: "M",
    Tuesday: "T",
    Wednesday: "W",
    Thursday: "Th",
    Friday: "F",
  };
  return days.map((d) => abbrev[d] || d.charAt(0)).join("/");
}

export default function ClassPanel({
  classes = [],
  instructors = [],
  availabilityMap = {},
  drafts = [],
  selectedClassId = null,
  onSelectClass,
}) {
  const [activeTab, setActiveTab] = useState("all");
  const [expanded, setExpanded] = useState(false);
  const [focusIndex, setFocusIndex] = useState(-1);
  const gridRef = useRef(null);

  // Group classes by start date for tabs
  const { tabsData, classesForTab } = useMemo(() => {
    // Get unique start dates
    const dateMap = {};
    for (const cls of classes) {
      const date = cls.start_date || "unscheduled";
      if (!dateMap[date]) {
        dateMap[date] = [];
      }
      dateMap[date].push(cls);
    }

    // Sort dates
    const sortedDates = Object.keys(dateMap).sort((a, b) => {
      if (a === "unscheduled") return 1;
      if (b === "unscheduled") return -1;
      return a.localeCompare(b);
    });

    // Build tabs (max 3 dates + All)
    const tabs = [{ id: "all", label: "All", count: classes.length }];

    for (let i = 0; i < Math.min(3, sortedDates.length); i++) {
      const date = sortedDates[i];
      if (date === "unscheduled") continue;

      tabs.push({
        id: date,
        label: formatDate(date),
        count: dateMap[date].length,
      });
    }

    return {
      tabsData: tabs,
      classesForTab: (tabId) => {
        if (tabId === "all") return classes;
        return dateMap[tabId] || [];
      },
    };
  }, [classes]);

  // Get displayed classes with draft info
  const displayedClasses = useMemo(() => {
    const tabClasses = classesForTab(activeTab);

    // Add fit count and draft info
    return tabClasses.map((cls) => {
      // Count how many instructors fit
      let fitCount = 0;
      for (const instructor of instructors) {
        const avail = availabilityMap[instructor.id];
        if (!avail) continue;

        const result = fitsClass(avail, cls);
        if (result.status === "fits") {
          fitCount++;
        }
      }

      // Check if has draft
      const draft = drafts.find((d) => d.class_id === cls.id);

      return {
        ...cls,
        fitCount,
        draft,
        isDrafted: !!draft,
      };
    });
  }, [classesForTab, activeTab, instructors, availabilityMap, drafts]);

  // Sort: non-drafted first, then by date/time
  const sortedClasses = useMemo(() => {
    return [...displayedClasses].sort((a, b) => {
      // Drafted classes go to end
      if (a.isDrafted !== b.isDrafted) {
        return a.isDrafted ? 1 : -1;
      }

      // Then by start date
      const dateA = a.start_date || "9999";
      const dateB = b.start_date || "9999";
      if (dateA !== dateB) {
        return dateA.localeCompare(dateB);
      }

      // Then by time
      const timeA = a.time || "00:00";
      const timeB = b.time || "00:00";
      return timeA.localeCompare(timeB);
    });
  }, [displayedClasses]);

  // Visible classes (2 rows = 10 cards unless expanded)
  const visibleClasses = expanded ? sortedClasses : sortedClasses.slice(0, 10);
  const hasMore = sortedClasses.length > 10;

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e) => {
      if (!gridRef.current) return;

      const cols = 5;
      const total = visibleClasses.length;

      let newIndex = focusIndex;

      switch (e.key) {
        case "ArrowRight":
          newIndex = Math.min(total - 1, focusIndex + 1);
          break;
        case "ArrowLeft":
          newIndex = Math.max(0, focusIndex - 1);
          break;
        case "ArrowDown":
          newIndex = Math.min(total - 1, focusIndex + cols);
          break;
        case "ArrowUp":
          newIndex = Math.max(0, focusIndex - cols);
          break;
        case "Enter":
        case " ":
          if (focusIndex >= 0 && focusIndex < total) {
            onSelectClass?.(visibleClasses[focusIndex]);
          }
          e.preventDefault();
          return;
        default:
          return;
      }

      if (newIndex !== focusIndex) {
        setFocusIndex(newIndex);
        e.preventDefault();
      }
    },
    [focusIndex, visibleClasses, onSelectClass]
  );


  const handleCardClick = (cls, index) => {
    setFocusIndex(index);
    onSelectClass?.(cls);
  };

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <h3 className={styles.title}>
          Needs an instructor
          <span className={styles.count}>{classes.length}</span>
        </h3>

        {/* Tabs */}
        <div className={styles.tabs}>
          {tabsData.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`${styles.tab} ${activeTab === tab.id ? styles.tabActive : ""}`}
              onClick={() => {
                setActiveTab(tab.id);
                setFocusIndex(-1);
              }}
            >
              {tab.label}
              <span className={styles.tabCount}>{tab.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Class Grid */}
      <div
        ref={gridRef}
        className={styles.grid}
        tabIndex={0}
        onKeyDown={handleKeyDown}
      >
        {visibleClasses.map((cls, index) => {
          const isSelected = cls.id === selectedClassId;
          const isFocused = index === focusIndex;

          return (
            <button
              key={cls.id}
              type="button"
              className={`${styles.card} ${isSelected ? styles.cardSelected : ""} ${
                isFocused ? styles.cardFocused : ""
              } ${cls.isDrafted ? styles.cardDrafted : ""}`}
              onClick={() => handleCardClick(cls, index)}
            >
              <div className={styles.cardTop}>
                <span className={styles.schoolProgram}>
                  {cls.schoolName}
                  {cls.program && ` · ${cls.program}`}
                </span>
              </div>
              <div className={styles.cardBottom}>
                <span className={styles.dayTime}>
                  {formatDaysShort(cls.days)} {formatTime(cls.time)}
                </span>
                {cls.isDrafted ? (
                  <span className={styles.draftBadge}>
                    Draft: {cls.draft?.profile?.full_name?.split(" ")[0] || "..."}
                  </span>
                ) : (
                  <span className={styles.fitBadge}>
                    {cls.fitCount} fit{cls.fitCount !== 1 ? "s" : ""}
                  </span>
                )}
              </div>
            </button>
          );
        })}

        {visibleClasses.length === 0 && (
          <div className={styles.emptyState}>
            <p>All classes have instructors assigned</p>
          </div>
        )}
      </div>

      {/* Show all / collapse */}
      {hasMore && (
        <button
          type="button"
          className={styles.showMoreBtn}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Show less" : `Show all ${sortedClasses.length}`}
        </button>
      )}
    </div>
  );
}
