"use client";

import { useState, useMemo, useCallback, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import styles from "./InstructorsList.module.css";
import AddPersonPanel from "./AddPersonPanel";
import InvitesView from "./InvitesView";
import SchedulingBoard from "./SchedulingBoard";
import ClassPanel from "./ClassPanel";
import DraftBar from "@/app/admin/components/DraftBar";
import PlanReviewModal from "./PlanReviewModal";
import SendAssignmentsModal from "./SendAssignmentsModal";
import { WEEKDAYS, formatHoursCompact } from "@/lib/availability/blocks";
import { sendBulkAvailabilityReminderAction } from "@/lib/availability/actions";
import {
  addToDraftAction,
  removeDraftAction,
  clearAllDraftsAction,
  applyDraftsAction,
  createRemovalDraftAction,
} from "@/lib/schedule/actions";
import { isClassRunning } from "@/lib/schedule/effective-assignments";
import { suggestPlan } from "@/lib/availability/plan";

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

function hasAvailabilityData(avail) {
  if (!avail) return false;
  if (avail.hours && Object.keys(avail.hours).length > 0) return true;
  return false;
}

export default function InstructorsList({
  instructors,
  availabilityMap = {},
  assignmentCounts = {},
  initialView = "list",
  inviteHistory = null,
  inviteCounts = null,
  classesNeedingInstructors = [],
  allClasses = [],
  drafts: initialDrafts = [],
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [addPanelOpen, setAddPanelOpen] = useState(false);
  const [view, setView] = useState(initialView);
  const [sendingReminder, setSendingReminder] = useState(false);

  // Scheduling board state
  const [drafts, setDrafts] = useState(initialDrafts);
  const [selectedClass, setSelectedClass] = useState(null);
  const [selectedBlock, setSelectedBlock] = useState(null);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [unassignable, setUnassignable] = useState([]);

  // Get today's date for running class detection
  const today = useMemo(() => new Date().toISOString().split("T")[0], []);

  // Count pending invites
  const pendingInviteCount = (inviteCounts?.waiting || 0) + (inviteCounts?.expired || 0);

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

  // Build class map
  const classMap = useMemo(() => {
    const map = {};
    for (const cls of allClasses) {
      map[cls.id] = cls;
    }
    return map;
  }, [allClasses]);

  // Filter instructors
  const filteredInstructors = useMemo(() => {
    return instructors.filter((inst) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        q === "" ||
        inst.full_name.toLowerCase().includes(q) ||
        (inst.email && inst.email.toLowerCase().includes(q)) ||
        (inst.phone && inst.phone.includes(q)) ||
        (inst.teachesAt && inst.teachesAt.toLowerCase().includes(q));

      let matchesStatus = statusFilter === "all" || inst.status === statusFilter;
      if (statusFilter === "pending") {
        matchesStatus = inst.status === "invited" || inst.status === "not_invited";
      }

      return matchesSearch && matchesStatus;
    });
  }, [instructors, searchQuery, statusFilter]);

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

  const _handleExportCSV = () => {
    const rows = [
      ["Name", "Email", "Mon", "Tue", "Wed", "Thu", "Fri", "Max Classes", "Current Classes", "Note", "Last Updated"],
    ];

    filteredInstructors.forEach((inst) => {
      const avail = availabilityMap[inst.id];
      const hours = avail?.hours || {};
      const currentClasses = assignmentCounts[inst.id] || 0;

      const dayValues = WEEKDAYS.map((day) => {
        const dayHours = hours[day] || [];
        if (dayHours.length === 0) return "Off";
        return dayHours.map((r) => `${r.start}-${r.end}`).join(", ");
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

  // Scheduling board handlers
  const handleSelectClass = (cls, block = null) => {
    setSelectedClass(cls);
    setSelectedBlock(block);
  };

  const handleAddToDraft = async (classId, slotType, profileId, block = null, fitDays = null) => {
    // If a block is provided, add to all classes in the block
    const targetClassIds = block?.isBlock ? block.classIds : [classId];

    // Check if any class is running
    const runningClasses = targetClassIds
      .map((id) => classMap[id])
      .filter((cls) => cls && isClassRunning(cls, today));

    if (runningClasses.length > 0) {
      const message = runningClasses.length === 1
        ? `This class is running. The instructor will see this assignment right away and get an email. Continue?`
        : `${runningClasses.length} of these classes are running. The instructor will see these assignments right away and get an email. Continue?`;

      const confirmed = window.confirm(message);
      if (!confirmed) return;

      // For running classes, apply immediately instead of drafting
      setApplying(true);
      const result = await applyDraftsAction([], true);
      setApplying(false);

      if (result.error) {
        alert(result.error);
        return;
      }
    }

    // Add draft for each class in the block
    const instructor = instructors.find((i) => i.id === profileId);
    const newDrafts = [];

    for (const targetClassId of targetClassIds) {
      // If fitDays provided (partial availability), create separate draft for each day
      // Otherwise, create a single draft for all days (weekday = null)
      const daysToAssign = fitDays && fitDays.length > 0 ? fitDays : [null];

      for (const weekday of daysToAssign) {
        startTransition(async () => {
          const result = await addToDraftAction(targetClassId, slotType, profileId, "assign", weekday);
          if (result.error) {
            alert(result.error);
          } else {
            newDrafts.push({
              id: result.draft?.id,
              class_id: targetClassId,
              slot_type: slotType,
              weekday,
              profile_id: profileId,
              action: "assign",
              profile: instructor ? { id: instructor.id, full_name: instructor.full_name } : null,
            });
          }
        });
      }
    }

    // Update local state for all drafts
    // If fitDays provided, create separate entries for each day
    const daysToAssign = fitDays && fitDays.length > 0 ? fitDays : [null];
    setDrafts((prev) => {
      const filtered = prev.filter(
        (d) => !targetClassIds.includes(d.class_id) || d.slot_type !== slotType
      );
      const newDraftEntries = [];
      for (const cid of targetClassIds) {
        for (const weekday of daysToAssign) {
          newDraftEntries.push({
            id: `temp-${cid}-${slotType}-${weekday || "all"}`,
            class_id: cid,
            slot_type: slotType,
            weekday,
            profile_id: profileId,
            action: "assign",
            profile: instructor ? { id: instructor.id, full_name: instructor.full_name } : null,
          });
        }
      }
      return [...filtered, ...newDraftEntries];
    });
  };

  const _handleCreateRemovalDraft = async (classId, slotType) => {
    const cls = classMap[classId];

    // Check if class is running
    if (cls && isClassRunning(cls, today)) {
      const confirmed = window.confirm(
        `This class is running. Removing the instructor will take effect immediately and they'll get an email. Continue?`
      );
      if (!confirmed) return;
    }

    startTransition(async () => {
      const result = await createRemovalDraftAction(classId, slotType);
      if (result.error) {
        alert(result.error);
      } else {
        // Update local state
        setDrafts((prev) => [
          ...prev.filter((d) => !(d.class_id === classId && d.slot_type === slotType)),
          {
            id: result.draft?.id,
            class_id: classId,
            slot_type: slotType,
            profile_id: null,
            action: "remove",
            profile: null,
          },
        ]);
      }
    });
  };

  const handleRemoveDraft = async (draftId) => {
    const draft = drafts.find((d) => d.id === draftId);
    if (!draft) return;

    startTransition(async () => {
      const result = await removeDraftAction(draft.class_id, draft.slot_type);
      if (result.error) {
        alert(result.error);
      } else {
        setDrafts((prev) => prev.filter((d) => d.id !== draftId));
      }
    });
  };

  const handleSuggestPlan = () => {
    const result = suggestPlan(
      classesNeedingInstructors,
      instructors,
      availabilityMap,
      drafts.map((d) => ({
        ...d,
        classDays: classMap[d.class_id]?.days,
        classTime: classMap[d.class_id]?.time,
        classEndTime: classMap[d.class_id]?.end_time,
        classDayTimes: classMap[d.class_id]?.day_times,
        schoolName: classMap[d.class_id]?.schoolName,
      })),
      allClasses,
      assignmentCounts
    );

    setUnassignable(result.unassignable);

    // Add plan entries as drafts
    if (result.plan.length > 0) {
      startTransition(async () => {
        for (const entry of result.plan) {
          await addToDraftAction(entry.classId, entry.slotType, entry.profileId);
        }
        // Refresh drafts
        router.refresh();
      });
    }

    if (result.unassignable.length > 0 || result.plan.length > 0) {
      setReviewModalOpen(true);
    }
  };

  const handleApplyDrafts = async (draftIds, sendEmails) => {
    setApplying(true);
    const result = await applyDraftsAction(draftIds || drafts.map((d) => d.id), sendEmails);
    setApplying(false);

    if (result.error) {
      alert(result.error);
    } else {
      setDrafts((prev) => prev.filter((d) => !(draftIds || drafts.map((x) => x.id)).includes(d.id)));
      setReviewModalOpen(false);
      router.refresh();
    }
  };

  const handleClearAllDrafts = async () => {
    if (!confirm("Clear all draft assignments?")) return;

    startTransition(async () => {
      const result = await clearAllDraftsAction();
      if (result.error) {
        alert(result.error);
      } else {
        setDrafts([]);
      }
    });
  };

  return (
    <div className={styles.container}>
      {/* Draft Bar */}
      {view === "availability" && drafts.length > 0 && (
        <DraftBar
          draftCount={drafts.length}
          onReview={() => setSendModalOpen(true)}
          onApply={() => setSendModalOpen(true)}
          applying={applying}
        />
      )}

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
        <button
          type="button"
          className={`${styles.viewBtn} ${view === "invites" ? styles.viewBtnActive : ""}`}
          onClick={() => handleViewChange("invites")}
        >
          Invites
          {pendingInviteCount > 0 && (
            <span className={styles.inviteBadge}>{pendingInviteCount}</span>
          )}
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
              ["pending", "Not signed up"],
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
            onClick={() => setAddPanelOpen(true)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Add person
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

      {/* Invites View */}
      {view === "invites" && inviteHistory && (
        <InvitesView invites={inviteHistory} counts={inviteCounts} />
      )}

      {/* Availability View with Scheduling Board */}
      {view === "availability" && (
        <>
          {/* Legend and Actions Row */}
          <div className={styles.legendRow}>
            <div className={styles.legendItems}>
              <span className={styles.legendLabel}>
                <span className={`${styles.legendSwatch} ${styles.swatchCanTeach}`} />
                Can teach
              </span>
              <span className={styles.legendLabel}>
                <span className={`${styles.legendSwatch} ${styles.swatchTeaching}`} />
                Teaching
              </span>
              <span className={styles.legendLabel}>
                <span className={`${styles.legendSwatch} ${styles.swatchDraft}`} />
                In draft
              </span>
              <span className={styles.legendLabel}>
                <span className={`${styles.legendSwatch} ${styles.swatchNotAvailable}`} />
                Not available
              </span>
            </div>
            {availabilityStats.stale > 0 && (
              <button
                type="button"
                className={styles.askUpdateBtn}
                onClick={handleAskEveryone}
                disabled={sendingReminder}
              >
                {sendingReminder ? "Sending..." : `Ask ${availabilityStats.stale} to update`}
              </button>
            )}
          </div>

          {/* Class Panel */}
          {classesNeedingInstructors.length > 0 && (
            <ClassPanel
              classes={classesNeedingInstructors}
              instructors={filteredInstructors}
              availabilityMap={availabilityMap}
              drafts={drafts}
              selectedClassId={selectedClass?.id}
              onSelectClass={handleSelectClass}
              onSuggestPlan={handleSuggestPlan}
            />
          )}

          {/* Scheduling Board */}
          <SchedulingBoard
            instructors={filteredInstructors}
            availabilityMap={availabilityMap}
            assignmentCounts={assignmentCounts}
            allClasses={allClasses}
            selectedClass={selectedClass}
            selectedBlock={selectedBlock}
            drafts={drafts}
            onAddToDraft={handleAddToDraft}
            onClearSelection={() => {
              setSelectedClass(null);
              setSelectedBlock(null);
            }}
          />
        </>
      )}

      {/* List View */}
      {view === "list" && (
        <div className={styles.listCard}>
          <div className={styles.listHead}>
            <span>Person</span>
            <span>Availability</span>
            <span>Account</span>
            <span>Status</span>
          </div>
          <div className={styles.listBody}>
            {filteredInstructors.length === 0 ? (
              <div className={styles.emptyState}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 00-3-3.87" />
                  <path d="M16 3.13a4 4 0 010 7.75" />
                </svg>
                <p>No people found</p>
                <button
                  type="button"
                  className={styles.addBtn}
                  onClick={() => setAddPanelOpen(true)}
                  style={{ marginTop: 16 }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  Add person
                </button>
              </div>
            ) : (
              filteredInstructors.map((instructor) => {
                const avail = availabilityMap[instructor.id];
                const hasAvailability = hasAvailabilityData(avail);
                const hoursCompact = hasAvailability ? formatHoursCompact(avail.hours) : null;
                const currentClasses = assignmentCounts[instructor.id] || 0;
                const maxClasses = avail?.max_classes_per_week;
                const stale = hasAvailability && isStale(avail.updated_at);

                return (
                  <div
                    key={instructor.id}
                    className={styles.listRow}
                    onClick={() => handleRowClick(instructor.id)}
                  >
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

                    <div className={styles.availabilityCell}>
                      {hasAvailability ? (
                        <>
                          <div className={styles.hoursCompact}>{hoursCompact}</div>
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

                    <div className={styles.accountCell}>
                      {instructor.status === "active" && instructor.hasAccount ? (
                        <span className={styles.accountText}>
                          Joined {formatDate(instructor.created_at)}
                        </span>
                      ) : instructor.status === "invited" ? (
                        <div className={styles.accountInvited}>
                          <span>Invite sent</span>
                          <button
                            type="button"
                            className={styles.copyLinkBtn}
                            onClick={(e) => {
                              e.stopPropagation();
                              router.push(`/admin/instructors/${instructor.id}#invite`);
                            }}
                          >
                            View
                          </button>
                        </div>
                      ) : instructor.status === "not_invited" ? (
                        <button
                          type="button"
                          className={styles.inviteSmallBtn}
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/admin/instructors/${instructor.id}#invite`);
                          }}
                        >
                          Invite
                        </button>
                      ) : (
                        <span className={styles.noContact}>—</span>
                      )}
                    </div>

                    <div className={styles.statusCell}>
                      <span className={`${styles.statusBadge} ${styles[instructor.status]}`}>
                        {instructor.status === "not_invited" ? "Not invited" :
                         instructor.status === "invited" ? "Invited" :
                         instructor.status.charAt(0).toUpperCase() + instructor.status.slice(1)}
                      </span>
                      {instructor.role === "admin" && (
                        <span className={styles.adminBadgeSmall}>Admin</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Add Person Panel */}
      <AddPersonPanel
        open={addPanelOpen}
        onClose={() => setAddPanelOpen(false)}
      />

      {/* Plan Review Modal (for auto-suggest results) */}
      <PlanReviewModal
        isOpen={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        drafts={drafts}
        classMap={classMap}
        instructors={instructors}
        availabilityMap={availabilityMap}
        assignmentCounts={assignmentCounts}
        unassignable={unassignable}
        onRemoveDraft={handleRemoveDraft}
        onApply={handleApplyDrafts}
        onClearAll={handleClearAllDrafts}
        applying={applying}
      />

      {/* Send Assignments Modal (main confirmation UI) */}
      <SendAssignmentsModal
        isOpen={sendModalOpen}
        onClose={() => setSendModalOpen(false)}
        drafts={drafts}
        classMap={classMap}
        instructorMap={Object.fromEntries(instructors.map((i) => [i.id, i]))}
        warnings={[]}
        onApply={handleApplyDrafts}
        applying={applying}
        season="Spring 2025"
      />
    </div>
  );
}
