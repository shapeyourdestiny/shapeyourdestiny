"use client";

import { useState, useMemo, useCallback, useRef } from "react";
import styles from "./ClassPanel.module.css";
import { fitsClass } from "@/lib/availability/match";
import { getClassBlocks, getBlockWindow, formatBlockTimeRange } from "@/lib/schedule/class-blocks";

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T12:00:00");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

function formatDaysShort(days) {
  if (!days || days.length === 0) return "";
  const abbrev = {
    Mon: "Mon",
    Tue: "Tue",
    Wed: "Wed",
    Thu: "Thu",
    Fri: "Fri",
    Monday: "Mon",
    Tuesday: "Tue",
    Wednesday: "Wed",
    Thursday: "Thu",
    Friday: "Fri",
  };
  return days.map((d) => abbrev[d] || d).join(", ");
}

export default function ClassPanel({
  classes = [],
  instructors = [],
  availabilityMap = {},
  drafts = [],
  selectedClassId = null,
  onSelectClass,
  onSuggestPlan,
}) {
  const [activeTab, setActiveTab] = useState("all");
  const [expanded, setExpanded] = useState(false);
  const [focusIndex, setFocusIndex] = useState(-1);
  const [searchQuery, setSearchQuery] = useState("");
  const gridRef = useRef(null);

  // Group classes by start date for tabs
  const { tabsData, classesForTab } = useMemo(() => {
    const dateMap = {};
    for (const cls of classes) {
      const date = cls.start_date || "unscheduled";
      if (!dateMap[date]) {
        dateMap[date] = [];
      }
      dateMap[date].push(cls);
    }

    const sortedDates = Object.keys(dateMap).sort((a, b) => {
      if (a === "unscheduled") return 1;
      if (b === "unscheduled") return -1;
      return a.localeCompare(b);
    });

    // Build tabs - All + date tabs
    const tabs = [{ id: "all", label: "All", count: classes.length }];

    for (let i = 0; i < Math.min(3, sortedDates.length); i++) {
      const date = sortedDates[i];
      if (date === "unscheduled") continue;

      tabs.push({
        id: date,
        label: `Starts ${formatDate(date)}`,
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

  // Group classes into blocks (back-to-back detection)
  const blocks = useMemo(() => {
    return getClassBlocks(classes);
  }, [classes]);

  // Get displayed blocks with draft info
  const displayedBlocks = useMemo(() => {
    let tabClasses = classesForTab(activeTab);

    // Apply search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      tabClasses = tabClasses.filter((cls) => {
        const school = cls.schoolName?.toLowerCase() || "";
        const program = cls.program?.toLowerCase() || "";
        return school.includes(q) || program.includes(q);
      });
    }

    // Build a set of class IDs in the filtered list
    const filteredClassIds = new Set(tabClasses.map((c) => c.id));

    // Filter blocks to only include those with classes in the filtered list
    // and add fit count / draft info
    return blocks
      .filter((block) => block.classIds.some((id) => filteredClassIds.has(id)))
      .map((block) => {
        // For fit checking, we need to ensure the person is free for the whole block span
        let fitCount = 0;
        const representativeClass = block.classes[0];
        const representativeDay = representativeClass.days?.[0];

        for (const instructor of instructors) {
          const avail = availabilityMap[instructor.id];
          if (!avail) continue;

          if (block.isBlock) {
            // For blocks, check if instructor is free for the entire combined span
            const blockWindow = getBlockWindow(block, representativeDay);
            if (blockWindow && avail.hours?.[representativeDay]) {
              // Check if any availability range covers the full block window
              const dayHours = avail.hours[representativeDay];
              let covered = false;
              for (const range of dayHours) {
                const rangeStart = parseTimeToMinutes(range.start);
                const rangeEnd = parseTimeToMinutes(range.end);
                if (rangeStart != null && rangeEnd != null) {
                  if (rangeStart <= blockWindow.start && rangeEnd >= blockWindow.end) {
                    covered = true;
                    break;
                  }
                }
              }
              if (covered) fitCount++;
            }
          } else {
            // Single class - use normal fit check
            const result = fitsClass(avail, representativeClass);
            if (result.status === "fits") {
              fitCount++;
            }
          }
        }

        // Check if any class in block has a draft
        const draftedClasses = block.classes.filter((c) =>
          drafts.some((d) => d.class_id === c.id)
        );
        const isDrafted = draftedClasses.length > 0;
        const draft = isDrafted ? drafts.find((d) => d.class_id === draftedClasses[0].id) : null;

        return {
          ...block,
          representativeClass,
          fitCount,
          draft,
          isDrafted,
        };
      });
  }, [blocks, classesForTab, activeTab, instructors, availabilityMap, drafts, searchQuery]);

  // Helper to parse time for block checking
  function parseTimeToMinutes(timeStr) {
    if (!timeStr) return null;
    const match = timeStr.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
    if (match) {
      let hours = parseInt(match[1], 10);
      const minutes = parseInt(match[2], 10);
      const ampm = match[3]?.toLowerCase();
      if (ampm === "pm" && hours !== 12) hours += 12;
      if (ampm === "am" && hours === 12) hours = 0;
      return hours * 60 + minutes;
    }
    return null;
  }

  // Sort: fewest fits first (hardest to staff), then by date/time
  const sortedBlocks = useMemo(() => {
    return [...displayedBlocks].sort((a, b) => {
      // Drafted blocks go to end
      if (a.isDrafted !== b.isDrafted) {
        return a.isDrafted ? 1 : -1;
      }

      // Fewest fits first (hardest to staff)
      if (a.fitCount !== b.fitCount) {
        return a.fitCount - b.fitCount;
      }

      // Then by start date
      const dateA = a.representativeClass?.start_date || "9999";
      const dateB = b.representativeClass?.start_date || "9999";
      if (dateA !== dateB) {
        return dateA.localeCompare(dateB);
      }

      // Then by time
      const timeA = a.earliestStart || 0;
      const timeB = b.earliestStart || 0;
      return timeA - timeB;
    });
  }, [displayedBlocks]);

  // Visible blocks (2 rows = 10 cards unless expanded)
  const visibleBlocks = expanded ? sortedBlocks : sortedBlocks.slice(0, 10);
  const hasMore = sortedBlocks.length > 10;

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e) => {
      if (!gridRef.current) return;

      const cols = 5;
      const total = visibleBlocks.length;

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
            const block = visibleBlocks[focusIndex];
            onSelectClass?.(block.representativeClass, block);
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
    [focusIndex, visibleBlocks, onSelectClass]
  );

  const handleCardClick = (block, index) => {
    setFocusIndex(index);
    onSelectClass?.(block.representativeClass, block);
  };

  return (
    <div className={styles.panel}>
      {/* Header Row */}
      <div className={styles.headerRow}>
        <div className={styles.titleGroup}>
          <h3 className={styles.title}>Needs an instructor</h3>
          <span className={styles.count}>{classes.length}</span>
        </div>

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
              <span className={styles.tabCount}> · {tab.count}</span>
            </button>
          ))}
        </div>

        {/* Search and Suggest */}
        <div className={styles.actions}>
          <div className={styles.searchWrapper}>
            <svg className={styles.searchIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Search school or program..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <button type="button" className={styles.suggestBtn} onClick={onSuggestPlan}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
            Suggest a plan
          </button>
        </div>
      </div>

      {/* Class Grid */}
      <div
        ref={gridRef}
        className={styles.grid}
        tabIndex={0}
        onKeyDown={handleKeyDown}
      >
        {visibleBlocks.map((block, index) => {
          const cls = block.representativeClass;
          const isSelected = block.classIds.includes(selectedClassId);
          const isFocused = index === focusIndex;
          const timeRange = formatBlockTimeRange(block);
          const classCount = block.classes.length;

          return (
            <button
              key={block.id}
              type="button"
              className={`${styles.card} ${isSelected ? styles.cardSelected : ""} ${
                isFocused ? styles.cardFocused : ""
              } ${block.isDrafted ? styles.cardDrafted : ""}`}
              onClick={() => handleCardClick(block, index)}
            >
              <div className={styles.cardTop}>
                <span className={styles.schoolProgram}>
                  {cls.schoolName}
                  {cls.program && ` · ${cls.program}`}
                </span>
                {!block.isDrafted && (
                  <span className={`${styles.fitBadge} ${block.fitCount === 0 ? styles.fitBadgeZero : ""}`}>
                    {block.fitCount} fit
                  </span>
                )}
              </div>
              <div className={styles.cardBottom}>
                <span className={styles.dayTime}>
                  {formatDaysShort(cls.days)} · {timeRange}
                  {classCount > 1 && ` · ${classCount} classes`}
                </span>
                {block.isDrafted && (
                  <span className={styles.draftBadge}>
                    Draft: {block.draft?.profile?.full_name?.split(" ")[0] || "..."}
                  </span>
                )}
              </div>
              {block.isBlock && !block.isDrafted && (
                <div className={styles.blockTag}>
                  Back to back · needs {block.instructorsNeeded}
                </div>
              )}
            </button>
          );
        })}

        {visibleBlocks.length === 0 && (
          <div className={styles.emptyState}>
            <p>All classes have instructors assigned</p>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className={styles.footer}>
        <div className={styles.footerLeft}>
          {hasMore && (
            <button
              type="button"
              className={styles.showMoreBtn}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Show less" : `Show all ${sortedBlocks.length}`}
            </button>
          )}
          {!expanded && sortedBlocks.length > 0 && (
            <span className={styles.footerNote}>
              Hardest to staff first · after you add someone, the next class is picked for you
            </span>
          )}
        </div>
        <button type="button" className={styles.checkTimeBtn}>
          + Check a time
        </button>
      </div>
    </div>
  );
}
