"use client";

import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import styles from "./ProgramsClient.module.css";
import ClassPanel from "./ClassPanel";
import ClassFormModal from "../components/ClassFormModal";
import ProgramOffDaysModal from "../components/ProgramOffDaysModal";
import SchoolPanel from "./SchoolPanel";
import ConfirmModal from "./ConfirmModal";
import DayOffImpactModal from "./DayOffImpactModal";
import {
  deleteDistrictAction,
  deleteSchoolAction,
  deleteClassAction,
  archiveClassAction,
  endClassEarlyAction,
  getClassDeleteImpactAction,
  renameDistrictAction,
  updateDistrictColorAction,
  createHolidayAction,
  deleteHolidayAction,
  addTypicalHolidaysAction,
  syncBlockInstructorsAction,
  clearAllDraftsAction,
} from "@/lib/schedule/actions";
import { getEffectiveAssignments } from "@/lib/schedule/effective-assignments";
import { slotsForClass, INSTRUCTOR_SLOTS } from "@/lib/schedule/slots";
import { classTimesVary, getTimeForDay, getEndTimeForDay } from "@/lib/schedule/class-times";
import { fitsClass } from "@/lib/availability/match";
import DraftBar from "@/app/admin/components/DraftBar";
import SendAssignmentsModal from "../instructors/SendAssignmentsModal";
import DeleteClassModal from "./DeleteClassModal";
import { getClassBlocks, formatBlockTimeRange } from "@/lib/schedule/class-blocks";
import { PROGRAMS, programShort, programColor } from "@/lib/programs";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const DISTRICT_COLORS = [
  "#3E8FA0", // teal
  "#6FCB55", // green
  "#9B59B6", // purple
  "#2C6E7D", // dark teal
  "#E74C3C", // red
  "#3498DB", // blue
  "#1ABC9C", // turquoise
  "#E91E63", // pink
];

const AVATAR_COLORS = [
  "#3E8FA0",
  "#2B4FA3",
  "#6FCB55",
  "#2C6E7D",
  "#1F3F91",
  "#3498DB",
];

function parseDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDateShort(dateStr) {
  if (!dateStr) return "";
  const date = parseDate(dateStr);
  return `${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}`;
}

function formatDateFull(dateStr) {
  if (!dateStr) return "";
  const date = parseDate(dateStr);
  const dayName = DAY_NAMES[date.getDay()];
  return `${dayName}, ${SHORT_MONTHS[date.getMonth()]} ${date.getDate()}`;
}

function getAvatarColor(name) {
  if (!name) return AVATAR_COLORS[0];
  const hash = name.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function getShortName(fullName) {
  if (!fullName) return "";
  const parts = fullName.trim().split(" ");
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].charAt(0)}.`;
}

export default function ProgramsClient({
  initialData,
  progressMap: initialProgressMap,
  today: initialToday,
  drafts: initialDrafts = [],
  availabilityMap: initialAvailabilityMap = {},
}) {
  const [data, setData] = useState(initialData);
  const [progressMap, setProgressMap] = useState(initialProgressMap);
  const [today, setToday] = useState(initialToday);
  const [drafts, setDrafts] = useState(initialDrafts);
  const [availabilityMap] = useState(initialAvailabilityMap);
  const [activeTab, setActiveTab] = useState("classes");
  const [searchQuery, setSearchQuery] = useState("");
  const [programFilter, setProgramFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("current");

  // Draft modal state
  const [showSendModal, setShowSendModal] = useState(false);
  const [discardingDrafts, setDiscardingDrafts] = useState(false);
  const [applyingDrafts, setApplyingDrafts] = useState(false);

  // Panel state
  const [classPanel, setClassPanel] = useState(null);
  const [schoolPanel, setSchoolPanel] = useState(null);
  const [showOffDaysModal, setShowOffDaysModal] = useState(false);

  // Holidays tab state
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayName, setHolidayName] = useState("");
  const [holidayScope, setHolidayScope] = useState("all");
  const [holidayTimePeriod, setHolidayTimePeriod] = useState("all_day");
  const [offDayProgram, setOffDayProgram] = useState("wellness");
  const [offDayDate, setOffDayDate] = useState("");
  const [offDayReason, setOffDayReason] = useState("");
  const [offDayTimePeriod, setOffDayTimePeriod] = useState("all_day");
  const [programOffDays, setProgramOffDays] = useState([]);
  const [showPastHolidays, setShowPastHolidays] = useState(false);

  // Confirm modal
  const [confirmModal, setConfirmModal] = useState(null);

  // Delete class modal
  const [deleteClassModal, setDeleteClassModal] = useState(null);
  const [deleteClassId, setDeleteClassId] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Day-off impact preview
  const [dayOffPreview, setDayOffPreview] = useState(null);
  const [dayOffImpact, setDayOffImpact] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Loading/saving states
  const [loading, setLoading] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);

  // Refetch data
  const refreshData = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/schedule");
      if (res.ok) {
        const result = await res.json();
        setData(result.scheduleData);
        setProgressMap(result.progressMap);
        setToday(result.today);
      }
      // Also refresh drafts
      const draftsRes = await fetch("/api/admin/drafts");
      if (draftsRes.ok) {
        const draftsData = await draftsRes.json();
        setDrafts(draftsData.drafts || []);
      }
    } catch (err) {
      console.error("Failed to refresh data:", err);
    }
  }, []);

  // Load program off days
  useEffect(() => {
    const fetchOffDays = async () => {
      try {
        const res = await fetch("/api/admin/program-off-days");
        if (res.ok) {
          const offDays = await res.json();
          setProgramOffDays(offDays);
        }
      } catch (err) {
        console.error("Failed to fetch program off days:", err);
      }
    };
    fetchOffDays();
  }, []);

  // Show save message briefly
  const showSaved = (message = "Saved") => {
    setSaveMessage(message);
    setTimeout(() => setSaveMessage(null), 2000);
  };

  const showError = (message) => {
    setSaveMessage({ error: true, text: message });
    setTimeout(() => setSaveMessage(null), 3000);
  };

  // Build a flat map of all classes for draft operations
  const classMap = useMemo(() => {
    const map = {};
    for (const district of data.districts) {
      for (const school of district.schools || []) {
        for (const cls of school.classes || []) {
          map[cls.id] = { ...cls, school, district };
        }
      }
    }
    return map;
  }, [data]);

  // Build effective assignments map (confirmed + drafts merged)
  const effectiveMap = useMemo(() => {
    const allClasses = Object.values(classMap);
    return getEffectiveAssignments(allClasses, drafts);
  }, [classMap, drafts]);

  // Helper to check if class needs an instructor (considering drafts)
  const classNeedsInstructor = useCallback((cls) => {
    const slots = slotsForClass(cls);
    const classEffective = effectiveMap.get(cls.id) || {};

    for (const slot of slots) {
      const slotState = classEffective[slot];
      // If slot is empty or being removed, it needs an instructor
      if (!slotState || slotState.status === "empty" || slotState.status === "draft-remove") {
        return true;
      }
    }
    return false;
  }, [effectiveMap]);

  // Helper to check if class is in draft state
  // A class is a draft if it has pending draft assignments OR has no assigned instructors
  const classHasDrafts = useCallback((classId) => {
    // Check for pending draft assignments
    if (drafts.some((d) => d.class_id === classId)) {
      return true;
    }
    // Check if class has no instructors (also a draft state)
    const cls = classMap[classId];
    if (cls) {
      const slots = slotsForClass(cls);
      const classEffective = effectiveMap.get(classId) || {};
      // If ALL slots are empty, it's a draft
      const allEmpty = slots.every((slot) => {
        const slotState = classEffective[slot];
        return !slotState || slotState.status === "empty";
      });
      if (allEmpty) {
        return true;
      }
    }
    return false;
  }, [drafts, classMap, effectiveMap]);

  // Compute stats for filters
  const stats = useMemo(() => {
    let currentClasses = 0;
    let needInstructor = 0;
    let startingSoon = 0;
    let endedClasses = 0;
    let draftsCount = 0;
    const schoolsWithCurrent = new Set();

    for (const district of data.districts) {
      for (const school of district.schools || []) {
        for (const cls of school.classes || []) {
          const progress = progressMap[cls.id] || {};
          if (progress.status === "ended") {
            endedClasses++;
          } else if (progress.status === "starts_soon") {
            startingSoon++;
            currentClasses++;
            schoolsWithCurrent.add(school.id);
            // Also check needs instructor for starting soon
            if (classNeedsInstructor(cls)) {
              needInstructor++;
            }
            // Count as draft if has drafts or no instructors
            if (classHasDrafts(cls.id)) {
              draftsCount++;
            }
          } else {
            currentClasses++;
            schoolsWithCurrent.add(school.id);
            if (classNeedsInstructor(cls)) {
              needInstructor++;
            }
            // Count as draft if has drafts or no instructors
            if (classHasDrafts(cls.id)) {
              draftsCount++;
            }
          }
        }
      }
    }

    return {
      currentClasses,
      needInstructor,
      startingSoon,
      endedClasses,
      drafts: draftsCount,
      schoolsWithCurrent: schoolsWithCurrent.size,
    };
  }, [data, progressMap, classNeedsInstructor, classHasDrafts]);

  // Filter classes - only show schools with matching classes
  const filteredData = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();

    return data.districts
      .map((district) => {
        const filteredSchools = (district.schools || [])
          .map((school) => {
            const filteredClasses = (school.classes || []).filter((cls) => {
              const progress = progressMap[cls.id] || {};

              // Status filter
              if (statusFilter === "current") {
                if (progress.status === "ended") return false;
              } else if (statusFilter === "ended") {
                if (progress.status !== "ended") return false;
              } else if (statusFilter === "needInstructor") {
                if (progress.status === "ended") return false;
                if (!classNeedsInstructor(cls)) return false;
              } else if (statusFilter === "startingSoon") {
                if (progress.status !== "starts_soon") return false;
              } else if (statusFilter === "drafts") {
                if (!classHasDrafts(cls.id)) return false;
              }

              // Program filter
              if (programFilter !== "all" && (cls.program || "wellness") !== programFilter) {
                return false;
              }

              // Search filter
              if (query) {
                const schoolMatch = school.name.toLowerCase().includes(query);
                const instructorMatch = cls.assignments?.some((a) =>
                  a.profile?.full_name?.toLowerCase().includes(query)
                );
                if (!schoolMatch && !instructorMatch) return false;
              }

              return true;
            });

            return { ...school, classes: filteredClasses };
          })
          .filter((school) => school.classes.length > 0);

        return { ...district, schools: filteredSchools };
      })
      .filter((district) => district.schools.length > 0);
  }, [data, progressMap, searchQuery, programFilter, statusFilter, classNeedsInstructor, classHasDrafts]);

  // Handle discard all drafts
  const handleDiscardDrafts = async () => {
    if (!confirm("Discard all draft changes? This cannot be undone.")) return;
    setDiscardingDrafts(true);
    try {
      await clearAllDraftsAction();
      setDrafts([]);
      showSaved("Drafts discarded");
    } catch (err) {
      showError(err.message || "Failed to discard drafts");
    } finally {
      setDiscardingDrafts(false);
    }
  };

  // Handle apply drafts (called from SendAssignmentsModal)
  const handleApplyDrafts = async (selectedDraftIds, sendEmails) => {
    setApplyingDrafts(true);
    try {
      const { applyDraftsAction } = await import("@/lib/schedule/actions");
      const result = await applyDraftsAction(selectedDraftIds, sendEmails);
      if (result.error) {
        throw new Error(result.error);
      }
      await refreshData();
      setShowSendModal(false);
      showSaved("Assignments sent");
    } catch (err) {
      showError(err.message || "Failed to apply drafts");
    } finally {
      setApplyingDrafts(false);
    }
  };

  // Open delete class modal
  const handleOpenDeleteClass = async (cls) => {
    setDeleteLoading(true);
    setDeleteClassId(cls.id);
    try {
      const impact = await getClassDeleteImpactAction(cls.id);
      setDeleteClassModal(impact);
    } catch (err) {
      showError(err.message || "Failed to check delete impact");
    } finally {
      setDeleteLoading(false);
    }
  };

  // Handle class delete
  const handleDeleteClass = async (notifyInstructors) => {
    if (!deleteClassId) return;
    setDeleteLoading(true);
    try {
      // Send notification emails if requested
      if (notifyInstructors && deleteClassModal?.assignedInstructors?.length > 0) {
        const { sendClassCanceledEmail } = await import("@/lib/email");
        for (const instructor of deleteClassModal.assignedInstructors) {
          if (instructor.email) {
            try {
              await sendClassCanceledEmail({
                to: instructor.email,
                firstName: instructor.name?.split(" ")[0] || "there",
                schoolName: deleteClassModal.schoolName,
                program: programShort(deleteClassModal.program),
                days: deleteClassModal.days?.join(" & ") || "",
                time: deleteClassModal.time || "",
              });
            } catch (emailErr) {
              console.error("Failed to send canceled email:", emailErr);
            }
          }
        }
      }

      await deleteClassAction(deleteClassId);
      await refreshData();
      showSaved("Deleted");
      setDeleteClassModal(null);
      setDeleteClassId(null);
    } catch (err) {
      showError(err.message);
    } finally {
      setDeleteLoading(false);
    }
  };

  // Handle end class early
  const handleEndClass = async (notifyInstructors) => {
    if (!deleteClassId) return;
    setDeleteLoading(true);
    try {
      const today = new Date().toISOString().split("T")[0];
      await endClassEarlyAction(deleteClassId, today, notifyInstructors);
      await refreshData();
      showSaved("Class ended");
      setDeleteClassModal(null);
      setDeleteClassId(null);
    } catch (err) {
      showError(err.message);
    } finally {
      setDeleteLoading(false);
    }
  };

  // Handle archive class
  const handleArchiveClass = async () => {
    if (!deleteClassId) return;
    setDeleteLoading(true);
    try {
      await archiveClassAction(deleteClassId);
      await refreshData();
      showSaved("Archived");
      setDeleteClassModal(null);
      setDeleteClassId(null);
    } catch (err) {
      showError(err.message);
    } finally {
      setDeleteLoading(false);
    }
  };

  // Delete district
  const handleDeleteDistrict = async (district) => {
    setConfirmModal({
      title: "Delete district?",
      message: `This will delete ${district.name} and all its ${district.schools?.length || 0} schools and ${
        district.schools?.reduce((sum, s) => sum + (s.classes?.length || 0), 0) || 0
      } classes. This cannot be undone.`,
      confirmLabel: "Delete district",
      onConfirm: async () => {
        setLoading(true);
        try {
          await deleteDistrictAction(district.id);
          await refreshData();
          showSaved("Deleted");
        } catch (err) {
          showError(err.message);
        } finally {
          setLoading(false);
          setConfirmModal(null);
        }
      },
    });
  };

  // Rename district
  const handleRenameDistrict = async (district, newName) => {
    if (!newName.trim() || newName.trim() === district.name) return;
    setLoading(true);
    try {
      await renameDistrictAction(district.id, newName.trim());
      await refreshData();
      showSaved();
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Change district color
  const handleChangeDistrictColor = async (district, newColor) => {
    if (newColor === district.color) return;
    setLoading(true);
    try {
      await updateDistrictColorAction(district.id, newColor);
      await refreshData();
      showSaved();
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Preview holiday impact before adding
  const handlePreviewHoliday = async () => {
    if (!holidayDate || !holidayName.trim()) return;
    setPreviewLoading(true);

    let districtId = null;
    let schoolId = null;
    let scope = "global";

    if (holidayScope !== "all") {
      if (holidayScope.startsWith("district:")) {
        districtId = holidayScope.replace("district:", "");
        scope = "district";
      } else if (holidayScope.startsWith("school:")) {
        schoolId = holidayScope.replace("school:", "");
        scope = "school";
      }
    }

    try {
      const res = await fetch("/api/admin/day-off-impact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: holidayDate,
          scope,
          timePeriod: holidayTimePeriod,
          districtId,
          schoolId,
          name: holidayName.trim(),
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to preview");
      }

      const impact = await res.json();
      setDayOffImpact(impact);
      setDayOffPreview({
        type: "holiday",
        date: holidayDate,
        name: holidayName.trim(),
        scope: holidayScope,
        timePeriod: holidayTimePeriod,
        districtId,
        schoolId,
      });
    } catch (err) {
      showError(err.message);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Add holiday after confirming impact
  const handleConfirmHoliday = async () => {
    if (!dayOffPreview) return;
    setLoading(true);

    try {
      await createHolidayAction(
        dayOffPreview.date,
        dayOffPreview.name,
        dayOffPreview.districtId,
        dayOffPreview.schoolId,
        dayOffPreview.timePeriod
      );

      await refreshData();
      setHolidayDate("");
      setHolidayName("");
      setHolidayScope("all");
      setHolidayTimePeriod("all_day");
      setDayOffPreview(null);
      setDayOffImpact(null);
      showSaved();
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Delete holiday
  const handleDeleteHoliday = async (holidayId) => {
    setLoading(true);
    try {
      await deleteHolidayAction(holidayId);
      await refreshData();
      showSaved("Deleted");
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Add typical holidays
  const handleAddTypicalHolidays = async () => {
    setLoading(true);
    try {
      const year = new Date().getFullYear();
      await addTypicalHolidaysAction(year);
      await refreshData();
      showSaved("Holidays added");
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Preview program off day impact before adding
  const handlePreviewOffDay = async () => {
    if (!offDayDate || !offDayReason.trim()) return;
    setPreviewLoading(true);

    try {
      const res = await fetch("/api/admin/day-off-impact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: offDayDate,
          scope: "program",
          timePeriod: offDayTimePeriod,
          program: offDayProgram,
          name: offDayReason.trim(),
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to preview");
      }

      const impact = await res.json();
      setDayOffImpact(impact);
      setDayOffPreview({
        type: "program",
        date: offDayDate,
        name: offDayReason.trim(),
        scope: "program",
        timePeriod: offDayTimePeriod,
        program: offDayProgram,
      });
    } catch (err) {
      showError(err.message);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Add program off day after confirming impact
  const handleConfirmOffDay = async () => {
    if (!dayOffPreview) return;
    setLoading(true);

    try {
      const res = await fetch("/api/admin/program-off-days", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program: dayOffPreview.program,
          date: dayOffPreview.date,
          reason: dayOffPreview.name,
          time_period: dayOffPreview.timePeriod,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to add");
      }
      const newOffDay = await res.json();

      setProgramOffDays((prev) => [...prev, newOffDay].sort((a, b) => a.date.localeCompare(b.date)));
      setOffDayDate("");
      setOffDayReason("");
      setOffDayTimePeriod("all_day");
      setDayOffPreview(null);
      setDayOffImpact(null);
      showSaved();
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Update program off day time period
  const handleUpdateOffDayTimePeriod = async (id, newTimePeriod) => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/program-off-days", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, time_period: newTimePeriod }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to update");
      }
      const updated = await res.json();
      setProgramOffDays((prev) =>
        prev.map((od) => (od.id === id ? updated : od))
      );
      showSaved();
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Add program off day directly (from modal)
  const handleAddOffDay = async ({ program, date, reason, timePeriod }) => {
    const res = await fetch("/api/admin/program-off-days", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        program,
        date,
        reason,
        time_period: timePeriod,
      }),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || "Failed to add");
    }
    const newOffDay = await res.json();
    setProgramOffDays((prev) => [...prev, newOffDay].sort((a, b) => a.date.localeCompare(b.date)));
    showSaved("Added");
  };

  // Delete program off day
  const handleDeleteOffDay = async (id) => {
    setLoading(true);
    try {
      await fetch(`/api/admin/program-off-days?id=${id}`, { method: "DELETE" });
      setProgramOffDays((prev) => prev.filter((od) => od.id !== id));
      showSaved("Deleted");
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Sync instructors for a back-to-back block
  const handleSyncBlockInstructors = async (block) => {
    if (!block?.classIds || block.classIds.length < 2) return;

    setLoading(true);
    try {
      const result = await syncBlockInstructorsAction(block.classIds);
      if (result.error) {
        showError(result.error);
      } else {
        await refreshData();
        showSaved("Instructors synced");
      }
    } catch (err) {
      showError(err.message || "Failed to sync instructors");
    } finally {
      setLoading(false);
    }
  };

  // Split holidays into upcoming and past
  const { upcomingHolidays, pastHolidays } = useMemo(() => {
    const upcoming = [];
    const past = [];
    for (const h of data.holidays || []) {
      if (h.date >= today) {
        upcoming.push(h);
      } else {
        past.push(h);
      }
    }
    return { upcomingHolidays: upcoming, pastHolidays: past.reverse() };
  }, [data.holidays, today]);

  // Group program off days by program
  const offDaysByProgram = useMemo(() => {
    const groups = {};
    PROGRAMS.forEach(p => { groups[p.key] = []; });
    for (const od of programOffDays) {
      if (groups[od.program]) {
        groups[od.program].push(od);
      }
    }
    return groups;
  }, [programOffDays]);

  // Get scope display for a holiday
  const getHolidayScope = (holiday) => {
    if (holiday.school_id) {
      for (const district of data.districts) {
        const school = district.schools?.find((s) => s.id === holiday.school_id);
        if (school) {
          return { type: "school", name: school.name, color: district.color };
        }
      }
    }
    if (holiday.district_id) {
      const district = data.districts.find((d) => d.id === holiday.district_id);
      if (district) {
        return { type: "district", name: district.name, color: district.color };
      }
    }
    return { type: "all", name: "All schools", color: null };
  };

  return (
    <div className={styles.page}>
      {/* Save message */}
      {saveMessage && (
        <div className={`${styles.saveMessage} ${saveMessage.error ? styles.saveError : ""}`}>
          {saveMessage.error ? saveMessage.text : saveMessage}
        </div>
      )}

      {/* Draft bar */}
      {activeTab === "classes" && drafts.length > 0 && (
        <DraftBar
          drafts={drafts}
          classMap={classMap}
          onShowDraftsOnly={() => setStatusFilter("drafts")}
          onDiscardDrafts={handleDiscardDrafts}
          onReviewAndSend={() => setShowSendModal(true)}
          discarding={discardingDrafts}
        />
      )}

      {/* Classes view */}
      {activeTab === "classes" && (
        <>
          {/* Header */}
          <div className={styles.header}>
            <div className={styles.headerText}>
              <h1>Programs</h1>
              <p className={styles.subtitle}>
                {stats.currentClasses} classes at {stats.schoolsWithCurrent} schools. Click any class to edit it.
              </p>
            </div>
            <div className={styles.headerActions}>
              <button
                className={styles.ghostBtn}
                onClick={() => setActiveTab("manage")}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4 12.5-12.5z" />
                </svg>
                Manage
              </button>
              <button
                className={styles.ghostBtn}
                onClick={() => setActiveTab("holidays")}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                Holidays & days off
              </button>
              <button
                className={styles.ghostBtn}
                onClick={() => setShowOffDaysModal(true)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                Program off days
              </button>
              <button
                className={styles.ghostBtn}
                onClick={() => setSchoolPanel({ mode: "create" })}
              >
                + Add school
              </button>
              <button
                className={styles.addClassBtn}
                onClick={() => setClassPanel({ mode: "create" })}
              >
                + Add class
              </button>
            </div>
          </div>

          {/* Filter bar */}
          <div className={styles.filterBar}>
            <div className={styles.segmentedControl}>
              {[
                { key: "current", label: "Current", count: stats.currentClasses },
                { key: "needInstructor", label: "Needs instructor", count: stats.needInstructor },
                { key: "startingSoon", label: "Starting soon", count: stats.startingSoon },
                { key: "drafts", label: "Drafts", count: stats.drafts },
                { key: "ended", label: "Ended", count: stats.endedClasses },
              ].map(({ key, label, count }) => (
                <button
                  key={key}
                  className={`${styles.segment} ${statusFilter === key ? styles.segmentActive : ""}`}
                  onClick={() => setStatusFilter(key)}
                >
                  {label}
                  <span
                    className={`${styles.segmentCount} ${
                      key === "needInstructor" && count > 0 && statusFilter !== key
                        ? styles.segmentCountAlert
                        : ""
                    }`}
                  >
                    {count}
                  </span>
                </button>
              ))}
            </div>

            <div className={styles.programChips}>
              <button
                key="all"
                className={`${styles.programChip} ${programFilter === "all" ? styles.programChipActive : ""}`}
                onClick={() => setProgramFilter("all")}
              >
                <span className={styles.programDot} style={{ background: "#9CA3AF" }} />
                All
              </button>
              {PROGRAMS.map((p) => (
                <button
                  key={p.key}
                  className={`${styles.programChip} ${programFilter === p.key ? styles.programChipActive : ""}`}
                  onClick={() => setProgramFilter(p.key)}
                >
                  <span className={styles.programDot} style={{ background: p.color }} />
                  {p.short}
                </button>
              ))}
            </div>

            <div className={styles.searchBox}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                placeholder="Search school or instructor"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {/* Legend */}
          {drafts.length > 0 && (
            <div className={styles.legend}>
              <span className={styles.legendItem}>
                <span className={styles.legendAvatarSolid}>AB</span>
                Sent to instructor
              </span>
              <span className={styles.legendItem}>
                <span className={styles.legendAvatarDraft}>AB</span>
                Draft, not sent
              </span>
              <span className={styles.legendItem}>
                <span className={styles.legendAvatarOpen}>+</span>
                Open spot
              </span>
              <span className={styles.legendItem}>
                <span className={styles.legendAvatarWarn}>AB</span>
                Outside their hours
              </span>
              <span className={styles.legendItem}>
                <span className={styles.legendDraftTag}>Draft · not sent</span>
                Class has unsent changes
              </span>
            </div>
          )}

          {/* Districts list */}
          <div className={styles.districtsList}>
            {filteredData.length === 0 ? (
              <div className={styles.emptyState}>
                <p>Nothing matches that. Try another search or clear the filter.</p>
              </div>
            ) : (
              filteredData.map((district) => (
                <DistrictSection
                  key={district.id}
                  district={district}
                  progressMap={progressMap}
                  drafts={drafts}
                  effectiveMap={effectiveMap}
                  availabilityMap={availabilityMap}
                  onEditSchool={(school) => setSchoolPanel({ mode: "edit", schoolId: school.id, districtId: district.id })}
                  onAddClass={(school) => setClassPanel({ mode: "create", schoolId: school.id, districtId: district.id })}
                  onEditClass={(cls) => setClassPanel({ mode: "edit", classId: cls.id })}
                  onDeleteClass={handleOpenDeleteClass}
                  onDeleteDistrict={() => handleDeleteDistrict(district)}
                  onRenameDistrict={(newName) => handleRenameDistrict(district, newName)}
                  onChangeColor={(newColor) => handleChangeDistrictColor(district, newColor)}
                  onSyncBlockInstructors={handleSyncBlockInstructors}
                  statusFilter={statusFilter}
                />
              ))
            )}
          </div>
        </>
      )}

      {/* Holidays view */}
      {activeTab === "holidays" && (
        <div className={styles.holidaysTab}>
          <button
            className={styles.backLink}
            onClick={() => setActiveTab("classes")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            Back to classes
          </button>

          <h1 className={styles.holidaysTitle}>Holidays & days off</h1>
          <p className={styles.holidaysIntro}>
            Classes skip these dates automatically, so session counts, end dates, My Schedule and payroll all stay right.
          </p>

          <div className={styles.holidaysGrid}>
            {/* School closures & holidays */}
            <div className={styles.holidayCard}>
              <h3>School closures & holidays</h3>
              <p className={styles.holidayCardDesc}>Apply to every program at the schools you pick.</p>

              {/* Add holiday form */}
              <div className={styles.addHolidayForm}>
                <input
                  type="date"
                  value={holidayDate}
                  onChange={(e) => setHolidayDate(e.target.value)}
                />
                <input
                  type="text"
                  value={holidayName}
                  onChange={(e) => setHolidayName(e.target.value)}
                  placeholder="e.g., Thanksgiving"
                />
                <select
                  value={holidayScope}
                  onChange={(e) => setHolidayScope(e.target.value)}
                >
                  <option value="all">All schools</option>
                  {data.districts.map((d) => (
                    <optgroup key={d.id} label={d.name}>
                      <option value={`district:${d.id}`}>{d.name} (district)</option>
                      {d.schools?.map((s) => (
                        <option key={s.id} value={`school:${s.id}`}>{s.name}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <select
                  value={holidayTimePeriod}
                  onChange={(e) => setHolidayTimePeriod(e.target.value)}
                  className={styles.timePeriodSelect}
                >
                  <option value="all_day">All day</option>
                  <option value="am">AM only</option>
                  <option value="pm">PM only</option>
                </select>
                <button
                  className={styles.addBtn}
                  onClick={handlePreviewHoliday}
                  disabled={loading || previewLoading || !holidayDate || !holidayName.trim()}
                >
                  {previewLoading ? "..." : "Add"}
                </button>
              </div>

              {/* Holidays list */}
              <div className={styles.holidaysList}>
                {upcomingHolidays.map((h) => {
                  const scope = getHolidayScope(h);
                  return (
                    <div key={h.id} className={styles.holidayRow}>
                      <span className={styles.holidayDate}>
                        {formatDateFull(h.date)}
                        {h.time_period && h.time_period !== "all_day" && (
                          <span className={styles.timePeriodBadge}>
                            {h.time_period === "am" ? "AM" : "PM"}
                          </span>
                        )}
                      </span>
                      <span className={styles.holidayName}>{h.name}</span>
                      <span className={styles.holidayScope}>
                        {scope.color && <span className={styles.scopeDot} style={{ background: scope.color }} />}
                        {scope.name}
                      </span>
                      <button
                        className={styles.deleteBtn}
                        onClick={() => handleDeleteHoliday(h.id)}
                        disabled={loading}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <line x1="18" y1="6" x2="6" y2="18" />
                          <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Past holidays */}
              {pastHolidays.length > 0 && (
                <button
                  className={styles.showPastBtn}
                  onClick={() => setShowPastHolidays(!showPastHolidays)}
                >
                  {showPastHolidays ? "Hide past" : `Show past (${pastHolidays.length})`}
                </button>
              )}
              {showPastHolidays && (
                <div className={`${styles.holidaysList} ${styles.pastHolidays}`}>
                  {pastHolidays.map((h) => {
                    const scope = getHolidayScope(h);
                    return (
                      <div key={h.id} className={styles.holidayRow}>
                        <span className={styles.holidayDate}>
                          {formatDateFull(h.date)}
                          {h.time_period && h.time_period !== "all_day" && (
                            <span className={styles.timePeriodBadge}>
                              {h.time_period === "am" ? "AM" : "PM"}
                            </span>
                          )}
                        </span>
                        <span className={styles.holidayName}>{h.name}</span>
                        <span className={styles.holidayScope}>
                          {scope.color && <span className={styles.scopeDot} style={{ background: scope.color }} />}
                          {scope.name}
                        </span>
                        <button
                          className={styles.deleteBtn}
                          onClick={() => handleDeleteHoliday(h.id)}
                          disabled={loading}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                className={styles.typicalHolidaysLink}
                onClick={handleAddTypicalHolidays}
                disabled={loading}
              >
                Add typical holidays for this school year
              </button>
            </div>

            {/* Program days off */}
            <div className={styles.holidayCard}>
              <h3>Program days off</h3>
              <p className={styles.holidayCardDesc}>Skip one program everywhere, like a training day or field trip.</p>

              {/* Add off day form */}
              <div className={styles.addHolidayForm}>
                <select
                  value={offDayProgram}
                  onChange={(e) => setOffDayProgram(e.target.value)}
                >
                  {PROGRAMS.map((p) => (
                    <option key={p.key} value={p.key}>{p.label}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={offDayDate}
                  onChange={(e) => setOffDayDate(e.target.value)}
                />
                <input
                  type="text"
                  value={offDayReason}
                  onChange={(e) => setOffDayReason(e.target.value)}
                  placeholder="Reason, e.g., Field trip"
                />
                <select
                  value={offDayTimePeriod}
                  onChange={(e) => setOffDayTimePeriod(e.target.value)}
                  className={styles.timePeriodSelect}
                >
                  <option value="all_day">All day</option>
                  <option value="am">AM only</option>
                  <option value="pm">PM only</option>
                </select>
                <button
                  className={styles.addBtn}
                  onClick={handlePreviewOffDay}
                  disabled={loading || previewLoading || !offDayDate || !offDayReason.trim()}
                >
                  {previewLoading ? "..." : "Add day off"}
                </button>
              </div>

              {/* Off days by program */}
              {PROGRAMS.map((p) => (
                <div key={p.key} className={styles.offDayGroup}>
                  <span className={`${styles.offDayProgramPill} ${styles[`program_${p.key}`]}`}>
                    {p.label}
                  </span>
                  {(offDaysByProgram[p.key] || []).length === 0 ? (
                    <p className={styles.noOffDays}>No days off scheduled</p>
                  ) : (
                    <div className={styles.offDaysList}>
                      {offDaysByProgram[p.key].map((od) => (
                        <div key={od.id} className={styles.offDayRow}>
                          <span className={styles.offDayDate}>
                            {formatDateFull(od.date)}
                            {od.time_period && od.time_period !== "all_day" && (
                              <span className={styles.timePeriodBadge}>
                                {od.time_period === "am" ? "AM" : "PM"}
                              </span>
                            )}
                          </span>
                          <span className={styles.offDayReason}>{od.reason}</span>
                          <select
                            value={od.time_period || "all_day"}
                            onChange={(e) => handleUpdateOffDayTimePeriod(od.id, e.target.value)}
                            className={styles.timePeriodSelectSmall}
                            disabled={loading}
                          >
                            <option value="all_day">All day</option>
                            <option value="am">AM</option>
                            <option value="pm">PM</option>
                          </select>
                          <button
                            className={styles.deleteBtn}
                            onClick={() => handleDeleteOffDay(od.id)}
                            disabled={loading}
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <line x1="18" y1="6" x2="6" y2="18" />
                              <line x1="6" y1="6" x2="18" y2="18" />
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Manage tab */}
      {activeTab === "manage" && (
        <div className={styles.manageTab}>
          <button
            className={styles.backLink}
            onClick={() => setActiveTab("classes")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            Back to classes
          </button>

          <h1 className={styles.manageTitle}>Manage Districts & Schools</h1>
          <p className={styles.manageIntro}>
            Delete duplicate schools or clean up unused districts. Schools without classes are shown here.
          </p>

          <div className={styles.manageList}>
            {data.districts.map((district) => (
              <div key={district.id} className={styles.manageDistrict}>
                <div className={styles.manageDistrictHeader}>
                  <span className={styles.manageDot} style={{ background: district.color }} />
                  <span className={styles.manageDistrictName}>{district.name}</span>
                  <span className={styles.manageDistrictMeta}>
                    {district.schools?.length || 0} schools
                  </span>
                  <button
                    className={styles.manageDeleteBtn}
                    onClick={() => handleDeleteDistrict(district)}
                    disabled={loading}
                  >
                    Delete district
                  </button>
                </div>
                <div className={styles.manageSchools}>
                  {(district.schools || []).length === 0 ? (
                    <div className={styles.manageEmpty}>No schools in this district</div>
                  ) : (
                    (district.schools || []).map((school) => (
                      <div key={school.id} className={styles.manageSchoolRow}>
                        <div className={styles.manageSchoolInfo}>
                          <span className={styles.manageSchoolName}>{school.name}</span>
                          <span className={styles.manageSchoolMeta}>
                            {school.classes?.length || 0} classes
                            {school.address && ` · ${school.address}`}
                          </span>
                        </div>
                        <div className={styles.manageSchoolActions}>
                          <button
                            className={styles.manageEditBtn}
                            onClick={() => setSchoolPanel({ mode: "edit", schoolId: school.id, districtId: district.id })}
                          >
                            Edit
                          </button>
                          <button
                            className={styles.manageDeleteSmall}
                            onClick={async () => {
                              const classCount = school.classes?.length || 0;
                              const message = classCount > 0
                                ? `Delete ${school.name}? This will also delete ${classCount} class${classCount === 1 ? "" : "es"}. This cannot be undone.`
                                : `Delete ${school.name}? This cannot be undone.`;
                              if (!confirm(message)) return;
                              setLoading(true);
                              try {
                                await deleteSchoolAction(school.id);
                                await refreshData();
                                showSaved("Deleted");
                              } catch (err) {
                                showError(err.message);
                              } finally {
                                setLoading(false);
                              }
                            }}
                            disabled={loading}
                          >
                            Delete
                          </button>
                        </div>
                        {/* Classes under this school */}
                        {(school.classes || []).length > 0 && (
                          <div className={styles.manageClasses}>
                            {school.classes.map((cls) => (
                              <div key={cls.id} className={styles.manageClassRow}>
                                <span className={styles.manageClassInfo}>
                                  {cls.days?.join(" & ")} · {cls.time}
                                  <span className={styles.manageClassProgram}>
                                    {programShort(cls.program)}
                                  </span>
                                </span>
                                <button
                                  className={styles.manageDeleteSmall}
                                  onClick={() => handleOpenDeleteClass(cls)}
                                  disabled={loading || deleteLoading}
                                >
                                  Delete
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Class panel - Add mode uses ClassFormModal, Edit mode uses ClassPanel */}
      {classPanel && classPanel.mode === "create" && (
        <ClassFormModal
          open={true}
          mode="add"
          districts={data.districts}
          holidays={data.holidays || []}
          programOffDays={programOffDays}
          instructors={data.instructors || []}
          prefilledDistrictId={classPanel.districtId || null}
          prefilledSchoolId={classPanel.schoolId || null}
          onClose={() => setClassPanel(null)}
          onSave={async () => {
            await refreshData();
            showSaved();
          }}
        />
      )}
      {classPanel && classPanel.mode === "edit" && (
        <ClassPanel
          {...classPanel}
          data={data}
          progressMap={progressMap}
          today={today}
          onClose={() => setClassPanel(null)}
          onSave={async () => {
            await refreshData();
            showSaved();
          }}
        />
      )}

      {/* School panel */}
      {schoolPanel && (
        <SchoolPanel
          {...schoolPanel}
          data={data}
          onClose={() => setSchoolPanel(null)}
          onSave={async (message) => {
            await refreshData();
            showSaved(message || "Saved");
          }}
          onDelete={async () => {
            await refreshData();
            showSaved("Deleted");
          }}
        />
      )}

      {/* Confirm modal */}
      {confirmModal && (
        <ConfirmModal
          {...confirmModal}
          onCancel={() => setConfirmModal(null)}
        />
      )}

      {/* Day-off impact preview modal */}
      {dayOffPreview && dayOffImpact && (
        <DayOffImpactModal
          date={dayOffPreview.date}
          name={dayOffPreview.name}
          scope={dayOffPreview.scope}
          timePeriod={dayOffPreview.timePeriod}
          impact={dayOffImpact}
          loading={loading}
          onConfirm={dayOffPreview.type === "holiday" ? handleConfirmHoliday : handleConfirmOffDay}
          onCancel={() => {
            setDayOffPreview(null);
            setDayOffImpact(null);
          }}
        />
      )}

      {/* Delete class modal */}
      {deleteClassModal && (
        <DeleteClassModal
          impact={deleteClassModal}
          loading={deleteLoading}
          onDelete={handleDeleteClass}
          onEndClass={handleEndClass}
          onArchive={handleArchiveClass}
          onCancel={() => {
            setDeleteClassModal(null);
            setDeleteClassId(null);
          }}
        />
      )}

      {/* Program off days modal */}
      <ProgramOffDaysModal
        open={showOffDaysModal}
        programOffDays={programOffDays}
        onClose={() => setShowOffDaysModal(false)}
        onAdd={handleAddOffDay}
        onUpdate={handleUpdateOffDayTimePeriod}
        onDelete={handleDeleteOffDay}
      />

      {/* Send assignments modal */}
      <SendAssignmentsModal
        isOpen={showSendModal}
        onClose={() => setShowSendModal(false)}
        drafts={drafts}
        classMap={classMap}
        instructorMap={{}}
        warnings={[]}
        onApply={handleApplyDrafts}
        applying={applyingDrafts}
      />
    </div>
  );
}

// District section component
function DistrictSection({
  district,
  progressMap,
  drafts,
  effectiveMap,
  availabilityMap,
  onEditSchool,
  onAddClass,
  onEditClass,
  onDeleteClass,
  onDeleteDistrict,
  onRenameDistrict,
  onChangeColor,
  onSyncBlockInstructors,
  statusFilter,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renamingValue, setRenamingValue] = useState(district.name);
  const [changingColor, setChangingColor] = useState(false);
  const menuRef = useRef(null);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const handleRename = () => {
    onRenameDistrict(renamingValue);
    setRenaming(false);
  };

  const currentClassCount = (district.schools || []).reduce((sum, school) => {
    return sum + (school.classes || []).filter((cls) => {
      const progress = progressMap[cls.id] || {};
      return progress.status !== "ended";
    }).length;
  }, 0);

  const totalClassCount = (district.schools || []).reduce(
    (sum, school) => sum + (school.classes || []).length,
    0
  );

  return (
    <div className={styles.districtSection}>
      {/* District heading */}
      <div className={styles.districtHeading}>
        <span className={styles.districtDot} style={{ background: district.color }} />
        {renaming ? (
          <input
            type="text"
            value={renamingValue}
            onChange={(e) => setRenamingValue(e.target.value)}
            onBlur={handleRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleRename();
              if (e.key === "Escape") {
                setRenamingValue(district.name);
                setRenaming(false);
              }
            }}
            className={styles.renameInput}
            autoFocus
          />
        ) : (
          <h2 className={styles.districtName}>{district.name}</h2>
        )}
        <span className={styles.districtMeta}>
          {district.schools?.length || 0} schools · {statusFilter === "ended" ? totalClassCount : currentClassCount} classes
        </span>
        <div className={styles.districtLine} />
        <div className={styles.menuWrapper} ref={menuRef}>
          <button
            className={`${styles.menuBtn} ${menuOpen ? styles.menuBtnActive : ""}`}
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="District options"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="5" r="1" />
              <circle cx="12" cy="12" r="1" />
              <circle cx="12" cy="19" r="1" />
            </svg>
          </button>
          {menuOpen && (
            <div className={styles.menu}>
              <button onClick={() => { setRenaming(true); setMenuOpen(false); }}>
                Rename
              </button>
              <button onClick={() => { setChangingColor(true); setMenuOpen(false); }}>
                Change color
              </button>
              <button className={styles.menuDanger} onClick={() => { onDeleteDistrict(); setMenuOpen(false); }}>
                Delete
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Color picker */}
      {changingColor && (
        <div className={styles.colorPickerRow}>
          {DISTRICT_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              className={`${styles.colorSwatch} ${district.color === color ? styles.colorSelected : ""}`}
              style={{ background: color }}
              onClick={() => {
                onChangeColor(color);
                setChangingColor(false);
              }}
            />
          ))}
          <button
            className={styles.colorCancel}
            onClick={() => setChangingColor(false)}
          >
            Cancel
          </button>
        </div>
      )}

      {/* Schools grid */}
      <div className={styles.schoolsGrid}>
        {(district.schools || []).map((school) => (
          <SchoolCard
            key={school.id}
            school={school}
            progressMap={progressMap}
            drafts={drafts}
            effectiveMap={effectiveMap}
            availabilityMap={availabilityMap}
            onEditSchool={() => onEditSchool(school)}
            onAddClass={() => onAddClass(school)}
            onEditClass={onEditClass}
            onDeleteClass={onDeleteClass}
            onSyncBlockInstructors={onSyncBlockInstructors}
            statusFilter={statusFilter}
          />
        ))}
      </div>
    </div>
  );
}

// Link icon for back-to-back blocks
function LinkIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/>
      <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/>
    </svg>
  );
}

// School card component
function SchoolCard({ school, progressMap, drafts, effectiveMap, availabilityMap, onEditSchool, onAddClass, onEditClass, onDeleteClass, onSyncBlockInstructors, statusFilter }) {
  const hasInstructions = school.instructions?.trim();
  const isEndedView = statusFilter === "ended";

  // Check if school has any drafts (used for menu items)
  const _schoolHasDrafts = useMemo(() => {
    return (school.classes || []).some((cls) =>
      drafts.some((d) => d.class_id === cls.id)
    );
  }, [school.classes, drafts]);

  // Group classes into blocks
  const blocks = useMemo(() => {
    const classes = school.classes || [];
    if (classes.length === 0) return [];
    return getClassBlocks(classes);
  }, [school.classes]);

  // Render a single class row (used both standalone and in blocks)
  const renderClassRow = (cls, isFirst, inBlock = false) => (
    <div key={cls.id} className={inBlock ? styles.blockClassRow : undefined}>
      <ClassRow
        cls={cls}
        progress={progressMap[cls.id] || {}}
        drafts={drafts}
        effectiveMap={effectiveMap}
        availabilityMap={availabilityMap}
        onClick={() => onEditClass(cls)}
        onDelete={() => onDeleteClass(cls)}
        isFirst={isFirst}
      />
    </div>
  );

  // Render a back-to-back block
  const renderBlock = (block) => {
    const daysDisplay = block.days?.[0] || "";
    const timeRange = formatBlockTimeRange(block);

    // Check if any class in block has drafts
    const blockHasDrafts = block.classes.some((cls) =>
      drafts.some((d) => d.class_id === cls.id)
    );

    // Get instructors from first class (they should all be the same)
    const firstClass = block.classes[0];
    const instructors = INSTRUCTOR_SLOTS
      .map((slot) => firstClass.assignments?.find((a) => a.slotType === slot)?.profile)
      .filter(Boolean);
    const hasInstructor = instructors.length > 0;
    const instructorsNeeded = block.instructorsNeeded || 1;
    const assignedCount = instructors.length;
    const needsMore = assignedCount < instructorsNeeded;

    return (
      <div key={block.id} className={`${styles.blockWrapper} ${blockHasDrafts ? styles.blockHasDrafts : ""}`}>
        {/* Block header */}
        <div className={styles.blockHeader}>
          <LinkIcon />
          <span className={styles.blockHeaderText}>
            Back to back · same instructors · {daysDisplay} {timeRange}
          </span>
          {blockHasDrafts && (
            <span className={styles.draftTag}>Draft · not sent</span>
          )}
          {/* Staffing status */}
          {needsMore ? (
            <div className={`${styles.blockHeaderStatus} ${styles.needsInstructor}`}>
              <span className={styles.alertDot} />
              Needs {instructorsNeeded - assignedCount} instructor{instructorsNeeded - assignedCount > 1 ? "s" : ""}
            </div>
          ) : hasInstructor ? (
            <div className={styles.blockAvatarStack}>
              {instructors.map((inst, idx) => (
                <span
                  key={inst.id || idx}
                  className={styles.blockAvatar}
                  style={{ background: getAvatarColor(inst.full_name) }}
                >
                  {inst.full_name?.charAt(0)}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {/* Class rows inside block */}
        {block.classes.map((cls, idx) => renderClassRow(cls, idx === 0, true))}

        {/* Mismatch warning (if classes have different instructors) */}
        {!block.allSameInstructors && (
          <div className={styles.blockMismatchWarning}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 9v4M12 17h.01" />
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            <span className={styles.blockMismatchText}>Different instructors assigned</span>
            <button
              className={styles.blockFixBtn}
              onClick={(e) => {
                e.stopPropagation();
                onSyncBlockInstructors(block);
              }}
            >
              Sync instructors
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={styles.schoolCard}>
      <div className={styles.schoolCardHeader}>
        <div className={styles.schoolInfo}>
          <span className={styles.schoolName}>{school.name}</span>
          {school.address && <span className={styles.schoolAddress}>{school.address}</span>}
        </div>
        <div className={styles.schoolActions}>
          <button
            className={styles.iconBtn}
            onClick={onAddClass}
            aria-label={`Add a class at ${school.name}`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
          <button
            className={styles.iconBtn}
            onClick={onEditSchool}
            aria-label={`Edit ${school.name}`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="5" r="1" />
              <circle cx="12" cy="12" r="1" />
              <circle cx="12" cy="19" r="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* Class rows - render blocks or standalone classes */}
      <div className={styles.classRows}>
        {blocks.map((block, idx) => {
          if (block.isBlock) {
            // Multi-class back-to-back block
            return renderBlock(block);
          } else {
            // Single class (not part of a block)
            return renderClassRow(block.classes[0], idx === 0);
          }
        })}
      </div>

      {/* Add instructions prompt */}
      {!hasInstructions && !isEndedView && (
        <button className={styles.addInstructionsBtn} onClick={onEditSchool}>
          + Add arrival instructions for instructors
        </button>
      )}
    </div>
  );
}

// Class row - redesigned with 4-column layout
function ClassRow({ cls, progress = {}, drafts = [], effectiveMap, availabilityMap = {}, onClick, onDelete, isFirst }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const isEnded = progress?.status === "ended";
  const isStartingSoon = progress?.status === "starts_soon";
  const program = cls.program || "wellness";

  // Memoize days array to prevent dependency issues
  const days = useMemo(() => cls.days || [], [cls.days]);

  // Check if this class has any drafts
  const classDrafts = useMemo(() => drafts.filter((d) => d.class_id === cls.id), [drafts, cls.id]);
  const hasDrafts = classDrafts.length > 0;

  // Get effective assignments for this class (memoized)
  const classEffective = useMemo(() => effectiveMap?.get(cls.id) || {}, [effectiveMap, cls.id]);

  // Check if times vary by day
  const timesVary = classTimesVary(cls);

  // Build time display - per-day or single line
  const timeLines = useMemo(() => {
    if (!timesVary) {
      // All days same time - single line
      const startTime = cls.time || "";
      const endTime = cls.end_time || "";
      const dayStr = days.join(" · ");
      return [{ days: dayStr, time: startTime, endTime }];
    }

    // Times vary - show per-day
    return days.map((day) => ({
      days: day.toUpperCase(),
      time: getTimeForDay(cls, day),
      endTime: getEndTimeForDay(cls, day),
    }));
  }, [cls, days, timesVary]);

  // Get slots for this class
  const slots = useMemo(() => slotsForClass(cls), [cls]);
  const instructorsNeeded = cls.instructors_needed || 1;

  // Build instructor display data with effective states
  const instructorDisplays = useMemo(() => {
    const displays = [];

    for (const slot of slots) {
      const slotState = classEffective[slot];

      if (!slotState || slotState.status === "empty") {
        // Open spot
        displays.push({ type: "open", slot });
      } else if (slotState.status === "draft-new") {
        // Draft assignment (new)
        displays.push({
          type: "draft",
          slot,
          profile: slotState.profile,
          profileId: slotState.profileId,
        });
      } else if (slotState.status === "draft-replace") {
        // Draft replacement
        displays.push({
          type: "draft",
          slot,
          profile: slotState.profile,
          profileId: slotState.profileId,
        });
      } else if (slotState.status === "draft-remove") {
        // Being removed - show as open
        displays.push({ type: "open", slot });
      } else {
        // Confirmed
        displays.push({
          type: "confirmed",
          slot,
          profile: slotState.profile,
          profileId: slotState.profileId,
        });
      }
    }

    return displays;
  }, [slots, classEffective]);

  // Count assigned vs needed
  const assignedCount = instructorDisplays.filter((d) => d.type !== "open").length;
  const needsMore = assignedCount < instructorsNeeded;
  const openSlots = instructorsNeeded - assignedCount;

  // Check for outside hours warnings
  const outsideHoursNotes = useMemo(() => {
    const notes = [];
    for (const disp of instructorDisplays) {
      if (disp.type === "open" || !disp.profileId) continue;

      const avail = availabilityMap[disp.profileId];
      if (!avail) continue;

      const result = fitsClass(avail, cls);
      if (result.status === "partial" && result.missDays?.length > 0) {
        notes.push({
          name: disp.profile?.full_name?.split(" ")[0] || "Instructor",
          days: result.missDays,
        });
      } else if (result.status === "none") {
        notes.push({
          name: disp.profile?.full_name?.split(" ")[0] || "Instructor",
          days: days,
        });
      }
    }
    return notes;
  }, [instructorDisplays, availabilityMap, cls, days]);

  // Date display
  let dateDisplay = "";
  if (isStartingSoon) {
    dateDisplay = `Starts ${formatDateShort(cls.start_date)}`;
  } else if (isEnded) {
    dateDisplay = `Ended ${formatDateShort(progress?.endDate || cls.start_date)}`;
  } else if (progress?.totalSessions) {
    dateDisplay = `Ends ${formatDateShort(progress?.endDate)}`;
  } else {
    dateDisplay = `Ongoing since ${formatDateShort(cls.start_date)}`;
  }

  // Hours per day display (if times vary)
  const hoursDisplay = useMemo(() => {
    if (!timesVary) return null;
    const parts = days.map((day) => {
      const startTime = getTimeForDay(cls, day);
      const endTime = getEndTimeForDay(cls, day);
      if (startTime && endTime) {
        const startMins = parseTimeToMinutes(startTime);
        const endMins = parseTimeToMinutes(endTime);
        if (startMins != null && endMins != null) {
          const h = Math.round((endMins - startMins) / 60 * 10) / 10;
          return `${day} ${h} hr${h !== 1 ? "s" : ""}`;
        }
      }
      return null;
    }).filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : null;
  }, [cls, days, timesVary]);

  // Staffing status text
  const staffingText = needsMore
    ? `${openSlots} of ${instructorsNeeded} open`
    : `${assignedCount} of ${instructorsNeeded} staffed`;

  // Close menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  // Helper to parse time for hours calc
  function parseTimeToMinutes(timeStr) {
    if (!timeStr) return null;
    const match12 = timeStr.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
    if (match12) {
      let hours = parseInt(match12[1], 10);
      const minutes = parseInt(match12[2], 10);
      const ampm = match12[3]?.toLowerCase();
      if (ampm === "pm" && hours !== 12) hours += 12;
      if (ampm === "am" && hours === 12) hours = 0;
      return hours * 60 + minutes;
    }
    return null;
  }

  return (
    <div
      className={`${styles.classRowWrapper} ${isEnded ? styles.classRowEnded : ""} ${isFirst ? "" : styles.classRowBorder} ${hasDrafts ? styles.classRowDraft : ""}`}
    >
      <button
        className={styles.classRow}
        onClick={onClick}
      >
        {/* Column 1: Program and times */}
        <div className={styles.classCol1}>
          <div className={styles.classFirstLine}>
            <span
              className={styles.programLabel}
              style={{ color: programColor(program) }}
            >
              {programShort(program)}
            </span>
            {hasDrafts && (
              <span className={styles.draftTag}>Draft · not sent</span>
            )}
          </div>
          <div className={styles.timeLines}>
            {timeLines.map((line, idx) => (
              <div key={idx} className={styles.timeLine}>
                <span className={styles.timeDays}>{line.days}</span>
                <span className={styles.timeRange}>
                  {line.time}
                  {line.endTime && ` to ${line.endTime}`}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Column 2: Instructors */}
        <div className={styles.classCol2}>
          <div className={styles.instructorStack}>
            {instructorDisplays.slice(0, instructorsNeeded).map((disp) => {
              if (disp.type === "open") {
                return (
                  <span key={disp.slot} className={styles.avatarOpen}>+</span>
                );
              }

              // Check if outside hours
              const isOutsideHours = outsideHoursNotes.some(
                (n) => n.name === disp.profile?.full_name?.split(" ")[0]
              );

              const avatarClass = disp.type === "draft"
                ? styles.avatarDraft
                : isOutsideHours
                  ? styles.avatarWarn
                  : styles.avatar;

              return (
                <span
                  key={disp.slot}
                  className={avatarClass}
                  style={disp.type === "confirmed" && !isOutsideHours ? { background: getAvatarColor(disp.profile?.full_name) } : undefined}
                >
                  {disp.profile?.full_name?.charAt(0) || "?"}
                </span>
              );
            })}
            <span className={styles.instructorNames}>
              {instructorDisplays
                .filter((d) => d.type !== "open")
                .map((d) => getShortName(d.profile?.full_name))
                .join(", ")}
            </span>
          </div>
          {needsMore && (
            <div className={styles.needsInstructor}>
              <span className={styles.alertDot} />
              Needs {openSlots} more · {assignedCount} of {instructorsNeeded}
            </div>
          )}
          {outsideHoursNotes.length > 0 && (
            <div className={styles.outsideHoursNote}>
              {outsideHoursNotes.map((n) => `${n.name} is outside hours ${n.days.join(", ")}`).join("; ")}
            </div>
          )}
        </div>

        {/* Column 3: Dates and staffing */}
        <div className={styles.classCol3}>
          <span className={`${styles.dateDisplay} ${isStartingSoon ? styles.dateStartsSoon : ""}`}>
            {dateDisplay}
          </span>
          {progress?.totalSessions && !isStartingSoon && (
            <div className={styles.progressRow}>
              <div className={styles.progressBarSmall}>
                <div
                  className={styles.progressFill}
                  style={{ width: `${Math.min(100, ((progress?.sessionsDone || 0) / progress.totalSessions) * 100)}%` }}
                />
              </div>
              <span className={styles.sessionCount}>
                {progress?.sessionsDone || 0} of {progress?.totalSessions}
              </span>
            </div>
          )}
          {hoursDisplay && (
            <span className={styles.hoursDisplay}>{hoursDisplay}</span>
          )}
          <span className={`${styles.staffingStatus} ${needsMore ? styles.staffingNeed : styles.staffingOk}`}>
            {staffingText}
          </span>
        </div>

        {/* Column 4: Chevron */}
        <svg className={styles.chevron} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>

      {/* More menu button */}
      <div className={styles.classMenuWrapper} ref={menuRef}>
        <button
          className={styles.classMenuBtn}
          onClick={(e) => {
            e.stopPropagation();
            setMenuOpen(!menuOpen);
          }}
          aria-label="Class options"
        >
          <svg viewBox="0 0 24 24" fill="currentColor">
            <circle cx="12" cy="6" r="1.5" />
            <circle cx="12" cy="12" r="1.5" />
            <circle cx="12" cy="18" r="1.5" />
          </svg>
        </button>
        {menuOpen && (
          <div className={styles.classMenu}>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClick();
                setMenuOpen(false);
              }}
            >
              Edit class
            </button>
            <button
              className={styles.classMenuDanger}
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
                setMenuOpen(false);
              }}
            >
              Delete class
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
