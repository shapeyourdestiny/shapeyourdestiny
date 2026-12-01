"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import styles from "./page.module.css";
import { TIME_BLOCKS, TIME_BLOCK_IDS, WEEKDAYS } from "@/lib/availability/blocks";

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

function isStale(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  const now = new Date();
  const days = (now - d) / (1000 * 60 * 60 * 24);
  return days > 90;
}

export default function AvailabilityGridClient({
  instructors,
  availabilityMap,
  assignmentCounts,
}) {
  const [filters, setFilters] = useState([]);

  // Generate filter options (day + block combinations)
  const filterOptions = useMemo(() => {
    const options = [];
    for (const day of WEEKDAYS) {
      for (const blockId of TIME_BLOCK_IDS) {
        options.push({
          id: `${day}-${blockId}`,
          day,
          blockId,
          label: `${day} ${TIME_BLOCKS[blockId].label.toLowerCase()}`,
        });
      }
    }
    return options;
  }, []);

  const toggleFilter = (filterId) => {
    setFilters((prev) =>
      prev.includes(filterId)
        ? prev.filter((f) => f !== filterId)
        : [...prev, filterId]
    );
  };

  const clearFilters = () => {
    setFilters([]);
  };

  // Filter instructors based on selected filters
  const filteredInstructors = useMemo(() => {
    if (filters.length === 0) return instructors;

    return instructors.filter((instructor) => {
      const availability = availabilityMap[instructor.id];
      if (!availability || !availability.blocks) return false;

      // Check if instructor matches ALL selected filters
      return filters.every((filterId) => {
        const [day, blockId] = filterId.split("-");
        const dayBlocks = availability.blocks[day] || [];
        return dayBlocks.includes(blockId);
      });
    });
  }, [instructors, filters, availabilityMap]);

  // Build column headers (Day + Block combinations)
  const columns = useMemo(() => {
    const cols = [];
    for (const day of WEEKDAYS) {
      for (const blockId of TIME_BLOCK_IDS) {
        cols.push({
          id: `${day}-${blockId}`,
          day,
          blockId,
          label: `${day} ${blockId.charAt(0).toUpperCase()}`,
          fullLabel: `${day} ${TIME_BLOCKS[blockId].label}`,
        });
      }
    }
    return cols;
  }, []);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <Link href="/admin/assign" className={styles.backBtn}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </Link>
          <h1 className={styles.title}>Availability Grid</h1>
        </div>
      </div>

      {/* Filters */}
      <div className={styles.filters}>
        {filters.length > 0 && (
          <button type="button" className={styles.clearBtn} onClick={clearFilters}>
            Clear all
          </button>
        )}
        {filterOptions.slice(0, 15).map((option) => (
          <button
            key={option.id}
            type="button"
            className={`${styles.filterChip} ${filters.includes(option.id) ? styles.active : ""}`}
            onClick={() => toggleFilter(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>

      {/* Grid */}
      <div className={styles.gridContainer}>
        {filteredInstructors.length === 0 ? (
          <div className={styles.emptyState}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 00-3-3.87" />
              <path d="M16 3.13a4 4 0 010 7.75" />
            </svg>
            <p>No instructors match your filters</p>
            <span>Try removing some filter chips above</span>
          </div>
        ) : (
          <div className={styles.grid}>
            {/* Header */}
            <div className={styles.gridHeader}>
              <div className={styles.gridHeaderCell}>Instructor</div>
              {columns.map((col) => (
                <div
                  key={col.id}
                  className={`${styles.gridHeaderCell} ${styles.blockCell}`}
                  title={col.fullLabel}
                >
                  {col.label}
                </div>
              ))}
              <div className={styles.gridHeaderCell}>Classes</div>
              <div className={styles.gridHeaderCell}>Updated</div>
            </div>

            {/* Rows */}
            {filteredInstructors.map((instructor) => {
              const availability = availabilityMap[instructor.id];
              const blocks = availability?.blocks || {};
              const updatedAt = availability?.updated_at;
              const stale = isStale(updatedAt);
              const classCount = assignmentCounts[instructor.id] || 0;
              const maxClasses = availability?.max_classes_per_week;

              return (
                <div
                  key={instructor.id}
                  className={`${styles.gridRow} ${stale ? styles.stale : ""}`}
                >
                  <div className={styles.gridCell}>
                    <div className={styles.nameCell}>
                      <span
                        className={styles.colorDot}
                        style={{ background: instructor.color || "#1F3F91" }}
                      />
                      <span className={styles.name}>{instructor.full_name}</span>
                    </div>
                  </div>

                  {columns.map((col) => {
                    const dayBlocks = blocks[col.day] || [];
                    const isFilled = dayBlocks.includes(col.blockId);

                    return (
                      <div key={col.id} className={styles.gridCell}>
                        {isFilled ? (
                          <div className={styles.blockFilled} title={col.fullLabel} />
                        ) : (
                          <div className={styles.blockEmpty} />
                        )}
                      </div>
                    );
                  })}

                  <div className={styles.gridCell}>
                    <span className={styles.loadCell}>
                      {maxClasses != null ? `${classCount}/${maxClasses}` : classCount}
                    </span>
                  </div>

                  <div className={styles.gridCell}>
                    <span
                      className={`${styles.updatedCell} ${
                        !updatedAt ? styles.notSet : stale ? styles.stale : ""
                      }`}
                    >
                      {updatedAt ? formatDate(updatedAt) : "Not set"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
