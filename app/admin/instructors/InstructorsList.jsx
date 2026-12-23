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
import { WEEKDAYS } from "@/lib/availability/blocks";
import { sendBulkAvailabilityReminderAction } from "@/lib/availability/actions";
import { PROGRAMS, programColor } from "@/lib/programs";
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

function formatPhone(phone) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits[0] === "1") {
    return `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  return phone;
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
  const [programFilter, setProgramFilter] = useState("all");
  const [addPanelOpen, setAddPanelOpen] = useState(false);
  const [view, setView] = useState(initialView);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [toast, setToast] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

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

  // Calculate needs attention for each instructor
  const getAttentionItems = useCallback((inst) => {
    const items = [];

    // Check for missing pay rates
    if (inst.programs && inst.programs.length > 0) {
      const missingRates = inst.programs.filter(p => !p.rate && p.rate !== 0);
      if (missingRates.length > 0) {
        if (missingRates.length === inst.programs.length) {
          items.push({ type: "orange", text: "No pay rate set" });
        } else {
          missingRates.forEach(p => {
            items.push({ type: "orange", text: `${p.name} rate not set` });
          });
        }
      }
    }

    // Check if invited but hasn't signed in for more than 3 days
    if (inst.status === "invited") {
      const invitedAt = inst.invited_at ? new Date(inst.invited_at) : null;
      if (invitedAt) {
        const daysSinceInvite = (Date.now() - invitedAt.getTime()) / (1000 * 60 * 60 * 24);
        if (daysSinceInvite > 3) {
          items.push({ type: "orange", text: "Hasn't signed in yet" });
        }
      }
    }

    // Check for duplicate accounts (same name, email, or phone)
    const isDuplicate = instructors.some(other =>
      other.id !== inst.id &&
      other.linked_profile_id !== inst.id &&
      inst.linked_profile_id !== other.id &&
      (
        other.full_name === inst.full_name ||
        (inst.email && other.email === inst.email) ||
        (inst.phone && other.phone === inst.phone)
      )
    );
    if (isDuplicate) {
      items.push({ type: "red", text: "Possible duplicate account" });
    }

    return items;
  }, [instructors]);

  // Count people with attention items (for chip count)
  const needsAttentionCount = useMemo(() => {
    return instructors.filter(inst =>
      inst.status !== "archived" && getAttentionItems(inst).length > 0
    ).length;
  }, [instructors, getAttentionItems]);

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

      let matchesStatus = true;
      if (statusFilter === "all") {
        matchesStatus = inst.status !== "archived";
      } else if (statusFilter === "needsAttention") {
        matchesStatus = inst.status !== "archived" && getAttentionItems(inst).length > 0;
      } else if (statusFilter === "invited") {
        matchesStatus = inst.status === "invited";
      } else if (statusFilter === "archived") {
        matchesStatus = inst.status === "archived";
      }

      // Program filter
      let matchesProgram = programFilter === "all";
      if (!matchesProgram && inst.programs) {
        matchesProgram = inst.programs.some(p => p.key === programFilter);
      }

      return matchesSearch && matchesStatus && matchesProgram;
    });
  }, [instructors, searchQuery, statusFilter, programFilter, getAttentionItems]);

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

  // Copy handlers
  const handleCopyEmail = (e, email, id) => {
    e.stopPropagation();
    navigator.clipboard.writeText(email);
    setCopiedId(`email-${id}`);
    setToast(`Copied ${email}`);
    setTimeout(() => {
      setCopiedId(null);
      setToast(null);
    }, 2000);
  };

  const handleCopyPhone = (e, phone, id) => {
    e.stopPropagation();
    // Copy raw digits
    const digits = phone.replace(/\D/g, "");
    navigator.clipboard.writeText(digits);
    setCopiedId(`phone-${id}`);
    setToast(`Copied ${formatPhone(phone)}`);
    setTimeout(() => {
      setCopiedId(null);
      setToast(null);
    }, 2000);
  };

  const handleCopyAllEmails = () => {
    const emails = filteredInstructors
      .filter((inst) => inst.email)
      .map((inst) => inst.email);
    navigator.clipboard.writeText(emails.join(", "));
    setToast(`Copied ${emails.length} emails`);
    setTimeout(() => setToast(null), 2000);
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

      <div className={styles.toolbar}>
        <div className={styles.toolbarSearch}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-4-4" />
          </svg>
          <input
            type="text"
            placeholder="Search people"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className={styles.filterChips}>
          <button
            type="button"
            className={`${styles.filterChipNew} ${statusFilter === "all" ? styles.filterChipNewActive : ""}`}
            onClick={() => setStatusFilter("all")}
          >
            All <span className={styles.filterChipCount}>{statusCounts.all - statusCounts.archived}</span>
          </button>
          <button
            type="button"
            className={`${styles.filterChipNew} ${statusFilter === "needsAttention" ? styles.filterChipNewActive : ""}`}
            onClick={() => setStatusFilter("needsAttention")}
          >
            Needs attention{" "}
            {needsAttentionCount > 0 ? (
              <span className={styles.filterChipCountOrange}>{needsAttentionCount}</span>
            ) : (
              <span className={styles.filterChipCount}>0</span>
            )}
          </button>
          <button
            type="button"
            className={`${styles.filterChipNew} ${statusFilter === "invited" ? styles.filterChipNewActive : ""}`}
            onClick={() => setStatusFilter("invited")}
          >
            Invited <span className={styles.filterChipCount}>{statusCounts.invited || 0}</span>
          </button>
          <button
            type="button"
            className={`${styles.filterChipNew} ${statusFilter === "archived" ? styles.filterChipNewActive : ""}`}
            onClick={() => setStatusFilter("archived")}
          >
            Archived <span className={styles.filterChipCount}>{statusCounts.archived || 0}</span>
          </button>
        </div>

        <button
          type="button"
          className={styles.programSelect}
          onClick={() => {
            const programs = ["all", ...PROGRAMS.map((p) => p.key)];
            const idx = programs.indexOf(programFilter);
            const next = programs[(idx + 1) % programs.length];
            setProgramFilter(next);
          }}
        >
          {programFilter === "all"
            ? "All programs"
            : PROGRAMS.find((p) => p.key === programFilter)?.name || programFilter}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>

        <div className={styles.toolbarRight}>
          <button type="button" className={styles.copyEmailsBtn} onClick={handleCopyAllEmails}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="9" y="9" width="11" height="11" rx="2" />
              <path d="M5 15V5a2 2 0 0 1 2-2h8" />
            </svg>
            Copy emails ({filteredInstructors.filter((i) => i.email).length})
          </button>
          <button
            type="button"
            className={styles.addBtn}
            onClick={() => setAddPanelOpen(true)}
          >
            + Add person
          </button>
          <a
            href="/our-team"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.staffLink}
          >
            Staff page
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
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
            <span>Contact</span>
            <span>Programs</span>
            <span>Needs attention</span>
            <span></span>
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
                  + Add person
                </button>
              </div>
            ) : (
              filteredInstructors.map((instructor) => {
                const attentionItems = getAttentionItems(instructor);
                const isOfficeOnly = !instructor.programs || instructor.programs.length === 0;

                return (
                  <div
                    key={instructor.id}
                    className={styles.listRow}
                    onClick={() => handleRowClick(instructor.id)}
                  >
                    {/* Person Column */}
                    <div className={styles.personCell}>
                      {instructor.headshotUrl ? (
                        <Image
                          src={instructor.headshotUrl}
                          alt=""
                          width={38}
                          height={38}
                          className={styles.avatarImg}
                        />
                      ) : (
                        <div
                          className={styles.avatar}
                          style={{ background: getAvatarColor(instructor.full_name), width: 38, height: 38 }}
                        >
                          {getInitials(instructor.full_name)}
                        </div>
                      )}
                      <div className={styles.personInfo}>
                        <span className={styles.personName}>{instructor.full_name}</span>
                        {instructor.role === "admin" && (
                          <span className={styles.adminPill}>Admin</span>
                        )}
                        {instructor.lead_for && (
                          <span className={styles.rolePill}>{instructor.lead_for} lead</span>
                        )}
                        {instructor.linked_profile_id && (
                          <span className={styles.linkedPill}>Linked account</span>
                        )}
                        {instructor.status === "invited" && (
                          <span className={styles.invitedPill}>Invited</span>
                        )}
                      </div>
                    </div>

                    {/* Contact Column */}
                    <div className={styles.contactCell}>
                      {instructor.email && (
                        <div className={styles.contactLine}>
                          {instructor.email}
                          <button
                            type="button"
                            className={`${styles.copyBtn} ${copiedId === `email-${instructor.id}` ? styles.copyBtnDone : ""}`}
                            onClick={(e) => handleCopyEmail(e, instructor.email, instructor.id)}
                          >
                            {copiedId === `email-${instructor.id}` ? (
                              <>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
                                  <path d="M5 12l5 5 9-10" />
                                </svg>
                                Copied
                              </>
                            ) : (
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <rect x="9" y="9" width="11" height="11" rx="2" />
                                <path d="M5 15V5a2 2 0 0 1 2-2h8" />
                              </svg>
                            )}
                          </button>
                        </div>
                      )}
                      {instructor.phone && (
                        <div className={`${styles.contactLine} ${styles.contactLinePhone}`}>
                          {formatPhone(instructor.phone)}
                          <button
                            type="button"
                            className={`${styles.copyBtn} ${copiedId === `phone-${instructor.id}` ? styles.copyBtnDone : ""}`}
                            onClick={(e) => handleCopyPhone(e, instructor.phone, instructor.id)}
                          >
                            {copiedId === `phone-${instructor.id}` ? (
                              <>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
                                  <path d="M5 12l5 5 9-10" />
                                </svg>
                                Copied
                              </>
                            ) : (
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <rect x="9" y="9" width="11" height="11" rx="2" />
                                <path d="M5 15V5a2 2 0 0 1 2-2h8" />
                              </svg>
                            )}
                          </button>
                        </div>
                      )}
                      {!instructor.email && !instructor.phone && (
                        <span className={styles.noContact}>—</span>
                      )}
                    </div>

                    {/* Programs Column */}
                    <div className={styles.programsCell}>
                      {isOfficeOnly ? (
                        <span className={styles.officePill}>Office</span>
                      ) : (
                        instructor.programs.map((prog) => (
                          <span key={prog.key} className={styles.programPill}>
                            <i style={{ background: programColor(prog.key) }} />
                            {prog.name}
                          </span>
                        ))
                      )}
                    </div>

                    {/* Needs Attention Column */}
                    <div className={styles.attentionCell}>
                      {attentionItems.length === 0 ? (
                        <span className={styles.attentionOk}>Nothing to do</span>
                      ) : (
                        attentionItems.map((item, idx) => (
                          <span
                            key={idx}
                            className={`${styles.attentionPill} ${item.type === "red" ? styles.attentionPillRed : styles.attentionPillOrange}`}
                          >
                            {item.text}
                          </span>
                        ))
                      )}
                    </div>

                    {/* Chevron */}
                    <div className={styles.chevron}>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path d="M9 6l6 6-6 6" />
                      </svg>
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
        season="Spring 2027"
      />

      {/* Toast notification */}
      {toast && (
        <div className={styles.toast}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
            <path d="M5 12l5 5 9-10" />
          </svg>
          {toast}
        </div>
      )}
    </div>
  );
}
