"use client";

import { useState, useMemo, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import styles from "./InstructorsList.module.css";
import AddInstructorModal from "./AddInstructorModal";
import { formatPhone } from "@/lib/format";
import { TIME_BLOCKS, TIME_BLOCK_IDS, WEEKDAYS, minutesToTime, timeToMinutes, formatHoursCompact } from "@/lib/availability/blocks";
import { sendBulkAvailabilityReminderAction } from "@/lib/availability/actions";

const AVATAR_COLORS = [
  "#3E8FA0",
  "#6FCB55",
  "#3FC0E8",
  "#2B4FA3",
  "#2C6E7D",
  "#1F3F91",
];

function getAvatarColor(name) {
  const hash = name.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function getInitials(name) {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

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

// Get short block label: "M" for morning, "Mid" for midday, "AS" for after_school
function getBlockShort(blockId) {
  const mapping = {
    morning: "M",
    midday: "Mid",
    after_school: "AS",
  };
  return mapping[blockId] || blockId;
}

// Check if availability has any data (supports all formats)
function hasAvailabilityData(avail) {
  if (!avail) return false;
  // New "hours you can teach" format
  if (avail.hours && Object.keys(avail.hours).length > 0) return true;
  // Legacy unavailable format
  if (avail.unavailable && Object.keys(avail.unavailable).length > 0) return true;
  // Legacy blocks format
  if (avail.blocks && Object.keys(avail.blocks).length > 0) return true;
  return false;
}

// Format hours for display (new "hours you CAN teach" model)
function formatHoursChips(hours) {
  if (!hours || Object.keys(hours).length === 0) return null;

  const chips = [];
  for (const day of WEEKDAYS) {
    const dayHours = hours[day];
    if (!dayHours || dayHours.length === 0) {
      chips.push({ day, status: "off", label: "Off" });
    } else {
      // Format time ranges
      const ranges = dayHours.map((r) => {
        const start = minutesToTime(timeToMinutes(r.start));
        const end = minutesToTime(timeToMinutes(r.end));
        return `${start}-${end}`;
      }).join(", ");
      chips.push({ day, status: "available", label: ranges });
    }
  }
  return chips;
}

// Format unavailable times for display (legacy format)
function formatUnavailableChips(unavailable) {
  if (!unavailable || Object.keys(unavailable).length === 0) return null;

  const chips = [];
  for (const day of WEEKDAYS) {
    const dayData = unavailable[day];
    if (!dayData) {
      chips.push({ day, status: "available", label: "Free" });
    } else if (dayData === "all_day") {
      chips.push({ day, status: "unavailable", label: "Off" });
    } else if (Array.isArray(dayData) && dayData.length > 0) {
      // Format time ranges
      const ranges = dayData.map((r) => {
        const start = minutesToTime(timeToMinutes(r.start));
        const end = minutesToTime(timeToMinutes(r.end));
        return `${start}-${end}`;
      }).join(", ");
      chips.push({ day, status: "partial", label: ranges });
    } else {
      chips.push({ day, status: "available", label: "Free" });
    }
  }
  return chips.filter((c) => c.status !== "available" || chips.every((x) => x.status === "available"));
}

// Format availability as compact day chips: "Mon: M, Mid", "Tue: AS" (legacy format)
function formatAvailabilityChips(blocks) {
  if (!blocks || Object.keys(blocks).length === 0) return null;

  const chips = [];
  for (const day of WEEKDAYS) {
    const dayBlocks = blocks[day];
    if (dayBlocks && dayBlocks.length > 0) {
      const blockLabels = dayBlocks.map(getBlockShort).join(", ");
      chips.push({ day, blocks: blockLabels });
    }
  }
  return chips;
}

export default function InstructorsList({
  instructors,
  availabilityMap = {},
  assignmentCounts = {},
  initialView = "list",
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [view, setView] = useState(initialView);
  const [availabilityFilters, setAvailabilityFilters] = useState([]);
  const [availabilitySummaryFilter, setAvailabilitySummaryFilter] = useState(null);
  const [sendingReminder, setSendingReminder] = useState(false);

  // Count instructors by status
  const statusCounts = useMemo(() => {
    const counts = { all: 0, active: 0, invited: 0, archived: 0, not_invited: 0 };
    instructors.forEach((inst) => {
      counts.all++;
      counts[inst.status] = (counts[inst.status] || 0) + 1;
    });
    counts.pending = (counts.not_invited || 0) + (counts.invited || 0);
    return counts;
  }, [instructors]);

  // Availability stats
  const availabilityStats = useMemo(() => {
    let set = 0;
    let notSet = 0;
    let stale = 0;

    instructors.forEach((inst) => {
      const avail = availabilityMap[inst.id];
      if (hasAvailabilityData(avail)) {
        set++;
        if (isStale(avail.updated_at)) {
          stale++;
        }
      } else {
        notSet++;
      }
    });

    return { set, notSet, stale };
  }, [instructors, availabilityMap]);

  // Filter options for day + block combinations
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
    setAvailabilityFilters((prev) =>
      prev.includes(filterId)
        ? prev.filter((f) => f !== filterId)
        : [...prev, filterId]
    );
  };

  const clearFilters = () => {
    setAvailabilityFilters([]);
    setAvailabilitySummaryFilter(null);
  };

  // Filter instructors
  const filteredInstructors = useMemo(() => {
    return instructors.filter((inst) => {
      // Search filter
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        q === "" ||
        inst.full_name.toLowerCase().includes(q) ||
        (inst.email && inst.email.toLowerCase().includes(q)) ||
        (inst.phone && inst.phone.includes(q)) ||
        (inst.teachesAt && inst.teachesAt.toLowerCase().includes(q));

      // Status filter
      let matchesStatus = statusFilter === "all" || inst.status === statusFilter;
      if (statusFilter === "pending") {
        matchesStatus = inst.status === "invited" || inst.status === "not_invited";
      }

      // Availability summary filter
      let matchesSummary = true;
      if (availabilitySummaryFilter) {
        const avail = availabilityMap[inst.id];
        const hasAvailability = hasAvailabilityData(avail);

        if (availabilitySummaryFilter === "set") {
          matchesSummary = hasAvailability;
        } else if (availabilitySummaryFilter === "notSet") {
          matchesSummary = !hasAvailability;
        } else if (availabilitySummaryFilter === "stale") {
          matchesSummary = hasAvailability && isStale(avail.updated_at);
        }
      }

      // Day/block filters (only in availability view)
      let matchesDayBlock = true;
      if (view === "availability" && availabilityFilters.length > 0) {
        const avail = availabilityMap[inst.id];
        if (!avail || !avail.blocks) {
          matchesDayBlock = false;
        } else {
          matchesDayBlock = availabilityFilters.every((filterId) => {
            const [day, blockId] = filterId.split("-");
            const dayBlocks = avail.blocks[day] || [];
            return dayBlocks.includes(blockId);
          });
        }
      }

      return matchesSearch && matchesStatus && matchesSummary && matchesDayBlock;
    });
  }, [instructors, searchQuery, statusFilter, availabilitySummaryFilter, availabilityFilters, view, availabilityMap]);

  // Build grid columns
  const gridColumns = useMemo(() => {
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

  const handleViewChange = useCallback((newView) => {
    setView(newView);
    const params = new URLSearchParams(searchParams);
    if (newView === "list") {
      params.delete("view");
    } else {
      params.set("view", newView);
    }
    const query = params.toString();
    router.push(`/admin/instructors${query ? `?${query}` : ""}`, { scroll: false });
  }, [router, searchParams]);

  const handleRowClick = (id) => {
    router.push(`/admin/instructors/${id}#availability`);
  };

  const handleOpenAddModal = () => {
    setAddModalOpen(true);
  };

  const handleCloseAddModal = () => {
    setAddModalOpen(false);
  };

  const handleInstructorAdded = (profileId) => {
    setAddModalOpen(false);
    router.refresh();
    if (profileId) {
      router.push(`/admin/instructors/${profileId}`);
    }
  };

  const handleSummaryChipClick = (filterType) => {
    if (availabilitySummaryFilter === filterType) {
      setAvailabilitySummaryFilter(null);
    } else {
      setAvailabilitySummaryFilter(filterType);
    }
  };

  const handleAskEveryone = async () => {
    if (!confirm("Send a reminder to all instructors to update their availability?")) {
      return;
    }
    setSendingReminder(true);
    const result = await sendBulkAvailabilityReminderAction();
    setSendingReminder(false);
    if (result.error) {
      alert(result.error);
    } else {
      alert(`Reminder sent to ${result.sent} instructors.`);
    }
  };

  const handleExportCSV = () => {
    const rows = [
      ["Name", "Email", "Mon", "Tue", "Wed", "Thu", "Fri", "Max Classes", "Current Classes", "Note", "Last Updated"],
    ];

    filteredInstructors.forEach((inst) => {
      const avail = availabilityMap[inst.id];
      const blocks = avail?.blocks || {};
      const currentClasses = assignmentCounts[inst.id] || 0;

      const dayValues = WEEKDAYS.map((day) => {
        const dayBlocks = blocks[day] || [];
        return dayBlocks.map(getBlockShort).join(", ");
      });

      rows.push([
        inst.full_name,
        inst.email || "",
        ...dayValues,
        avail?.max_classes_per_week ?? "",
        currentClasses,
        avail?.note || "",
        avail?.updated_at ? formatDate(avail.updated_at) : "",
      ]);
    });

    const csvContent = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "instructor-availability.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={styles.container}>
      {/* View Switch */}
      <div className={styles.viewSwitch}>
        <button
          type="button"
          className={`${styles.viewBtn} ${view === "list" ? styles.viewBtnActive : ""}`}
          onClick={() => handleViewChange("list")}
        >
          List
        </button>
        <button
          type="button"
          className={`${styles.viewBtn} ${view === "availability" ? styles.viewBtnActive : ""}`}
          onClick={() => handleViewChange("availability")}
        >
          Availability
        </button>
      </div>

      <div className={styles.controlsRow}>
        <div className={styles.searchWrap}>
          <svg
            className={styles.searchIcon}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            type="text"
            className={styles.searchInput}
            placeholder="Search name, email, phone, or school..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className={styles.filterRow}>
          <div className={styles.statusFilter}>
            {[
              ["all", "All"],
              ["active", "Active"],
              ["pending", "Pending"],
              ["archived", "Archived"],
            ].map(([status, label]) => (
              <button
                key={status}
                type="button"
                className={`${styles.filterPill} ${statusFilter === status ? styles.filterPillActive : ""}`}
                onClick={() => setStatusFilter(status)}
              >
                {label}
                <span className={styles.pillCount}>{statusCounts[status]}</span>
              </button>
            ))}
          </div>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.addBtn}
            onClick={handleOpenAddModal}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Add instructor
          </button>
          <a
            href="/our-team"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.staffPageBtn}
          >
            View staff page
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" />
            </svg>
          </a>
        </div>
      </div>

      {/* Availability View Controls */}
      {view === "availability" && (
        <>
          {/* Summary Chips */}
          <div className={styles.summaryChips}>
            <button
              type="button"
              className={`${styles.summaryChip} ${availabilitySummaryFilter === "set" ? styles.summaryChipActive : ""}`}
              onClick={() => handleSummaryChipClick("set")}
            >
              {availabilityStats.set} set
            </button>
            <button
              type="button"
              className={`${styles.summaryChip} ${styles.summaryChipGray} ${availabilitySummaryFilter === "notSet" ? styles.summaryChipActive : ""}`}
              onClick={() => handleSummaryChipClick("notSet")}
            >
              {availabilityStats.notSet} not set
            </button>
            {availabilityStats.stale > 0 && (
              <button
                type="button"
                className={`${styles.summaryChip} ${styles.summaryChipAmber} ${availabilitySummaryFilter === "stale" ? styles.summaryChipActive : ""}`}
                onClick={() => handleSummaryChipClick("stale")}
              >
                {availabilityStats.stale} older than 90 days
              </button>
            )}
          </div>

          {/* Day/Block Filters */}
          <div className={styles.blockFilters}>
            {availabilityFilters.length > 0 && (
              <button type="button" className={styles.clearBtn} onClick={clearFilters}>
                Clear all
              </button>
            )}
            {filterOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`${styles.filterChip} ${availabilityFilters.includes(option.id) ? styles.filterChipActive : ""}`}
                onClick={() => toggleFilter(option.id)}
              >
                Free {option.label}
              </button>
            ))}
          </div>

          {/* Action Buttons */}
          <div className={styles.availabilityActions}>
            <button
              type="button"
              className={styles.actionButton}
              onClick={handleAskEveryone}
              disabled={sendingReminder}
            >
              {sendingReminder ? "Sending..." : "Ask everyone to update"}
            </button>
            <button
              type="button"
              className={styles.actionButton}
              onClick={handleExportCSV}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />
              </svg>
              Export CSV
            </button>
          </div>
        </>
      )}

      {/* List View */}
      {view === "list" && (
        <div className={styles.listCard}>
          <div className={styles.listHead}>
            <span>Instructor</span>
            <span>Availability</span>
            <span>Contact</span>
            <span>Status</span>
          </div>
          <div className={styles.listBody}>
            {filteredInstructors.length === 0 ? (
              <div className={styles.emptyRow}>
                <p>No instructors found.</p>
              </div>
            ) : (
              filteredInstructors.map((instructor) => {
                const avail = availabilityMap[instructor.id];
                const hasAvailability = hasAvailabilityData(avail);
                // Use hours format if available, otherwise fall back to legacy formats
                const hasHoursFormat = avail?.hours && Object.keys(avail.hours).length > 0;
                const hasUnavailableFormat = avail?.unavailable && Object.keys(avail.unavailable).length > 0;
                const availChips = hasAvailability
                  ? (hasHoursFormat ? formatHoursChips(avail.hours) : hasUnavailableFormat ? formatUnavailableChips(avail.unavailable) : formatAvailabilityChips(avail.blocks))
                  : null;
                // Get compact summary for new format
                const hoursCompact = hasHoursFormat ? formatHoursCompact(avail.hours) : null;
                const currentClasses = assignmentCounts[instructor.id] || 0;
                const maxClasses = avail?.max_classes_per_week;
                const stale = hasAvailability && isStale(avail.updated_at);

                return (
                  <div
                    key={instructor.id}
                    className={styles.listRow}
                    onClick={() => handleRowClick(instructor.id)}
                  >
                    {/* Instructor column */}
                    <div className={styles.nameCell}>
                      {instructor.headshotUrl ? (
                        <Image
                          src={instructor.headshotUrl}
                          alt=""
                          width={36}
                          height={36}
                          className={styles.avatarImg}
                        />
                      ) : (
                        <div
                          className={styles.avatar}
                          style={{ background: getAvatarColor(instructor.full_name) }}
                        >
                          {getInitials(instructor.full_name)}
                        </div>
                      )}
                      <span className={styles.nameText}>
                        {instructor.needsAttention && (
                          <span className={styles.attentionDot} aria-label="Needs attention" />
                        )}
                        {instructor.full_name}
                        {instructor.role === "admin" && (
                          <span className={styles.adminBadge}>Admin</span>
                        )}
                      </span>
                    </div>

                    {/* Availability column */}
                    <div className={styles.availabilityCell}>
                      {hasAvailability ? (
                        <>
                          {hasHoursFormat ? (
                            // New hours format - show compact summary
                            <div className={styles.hoursCompact}>
                              {hoursCompact}
                            </div>
                          ) : (
                            // Legacy formats - show chips
                            <div className={styles.availChips}>
                              {availChips?.slice(0, 3).map((chip) => (
                                <span
                                  key={chip.day}
                                  className={`${styles.availChip} ${chip.status === "unavailable" || chip.status === "off" ? styles.availChipOff : chip.status === "partial" ? styles.availChipPartial : ""}`}
                                >
                                  {hasUnavailableFormat
                                    ? `${chip.day}: ${chip.label}`
                                    : `${chip.day}: ${chip.blocks}`}
                                </span>
                              ))}
                              {availChips && availChips.length > 3 && (
                                <span className={styles.availChipMore}>+{availChips.length - 3}</span>
                              )}
                            </div>
                          )}
                          <div className={styles.availMeta}>
                            <span className={styles.loadText}>
                              {maxClasses != null
                                ? currentClasses >= maxClasses
                                  ? "full"
                                  : `${currentClasses} of ${maxClasses}`
                                : `${currentClasses} classes`}
                            </span>
                            <span className={`${styles.updatedText} ${stale ? styles.updatedStale : ""}`}>
                              Updated {formatDate(avail.updated_at)}
                            </span>
                          </div>
                        </>
                      ) : (
                        <span className={styles.availNotSet}>Availability not set</span>
                      )}
                    </div>

                    {/* Contact column */}
                    <div className={styles.contactCell}>
                      {instructor.email && (
                        <div className={styles.contactRow}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="3" y="5" width="18" height="14" rx="2" />
                            <path d="M3 7l9 6 9-6" />
                          </svg>
                          <span>{instructor.email}</span>
                        </div>
                      )}
                      {instructor.phone && (
                        <div className={styles.contactRow}>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6A19.79 19.79 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z" />
                          </svg>
                          <span>{formatPhone(instructor.phone)}</span>
                        </div>
                      )}
                      {!instructor.email && !instructor.phone && (
                        <span className={styles.noContact}>-</span>
                      )}
                    </div>

                    {/* Status column */}
                    <div className={styles.statusCell}>
                      <span className={`${styles.statusBadge} ${styles[instructor.status === "not_invited" ? "invited" : instructor.status]}`}>
                        {instructor.status === "not_invited" ? "Not invited" :
                         instructor.status.charAt(0).toUpperCase() + instructor.status.slice(1)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Availability Grid View */}
      {view === "availability" && (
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
                {gridColumns.map((col) => (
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
                const avail = availabilityMap[instructor.id];
                const blocks = avail?.blocks || {};
                const updatedAt = avail?.updated_at;
                const stale = isStale(updatedAt);
                const classCount = assignmentCounts[instructor.id] || 0;
                const maxClasses = avail?.max_classes_per_week;

                return (
                  <div
                    key={instructor.id}
                    className={`${styles.gridRow} ${stale ? styles.gridRowStale : ""}`}
                    onClick={() => handleRowClick(instructor.id)}
                  >
                    <div className={styles.gridCell}>
                      <div className={styles.gridNameCell}>
                        <span
                          className={styles.colorDot}
                          style={{ background: getAvatarColor(instructor.full_name) }}
                        />
                        <span className={styles.gridName}>{instructor.full_name}</span>
                      </div>
                    </div>

                    {gridColumns.map((col) => {
                      const dayBlocks = blocks[col.day] || [];
                      const isFilled = dayBlocks.includes(col.blockId);
                      const isDimmed = availabilityFilters.length > 0 && !availabilityFilters.includes(col.id);

                      return (
                        <div key={col.id} className={`${styles.gridCell} ${isDimmed ? styles.gridCellDimmed : ""}`}>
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
                          !updatedAt ? styles.notSet : stale ? styles.staleText : ""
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
      )}

      {/* Add Instructor Modal */}
      {addModalOpen && (
        <AddInstructorModal
          onClose={handleCloseAddModal}
          onSuccess={handleInstructorAdded}
        />
      )}

      {/* Scrim */}
      {addModalOpen && (
        <div
          className={styles.scrim}
          onClick={handleCloseAddModal}
        />
      )}
    </div>
  );
}
