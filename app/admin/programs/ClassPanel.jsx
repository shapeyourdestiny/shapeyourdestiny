"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import styles from "./ClassPanel.module.css";
import { useToast } from "@/app/admin/components/Toast";
import {
  createClassWithProgramAction,
  updateClassAction,
  deleteClassAction,
  archiveClassAction,
  endClassEarlyAction,
  getClassDeleteImpactAction,
  assignInstructorAction,
  unassignInstructorAction,
  assignInstructorToBlockAction,
  unassignInstructorFromBlockAction,
  fetchClassNotesAction,
  fetchClassAveragesAction,
  fetchSessionReviewsAction,
} from "@/lib/schedule/actions";
import DeleteClassModal from "./DeleteClassModal";
import { computeClassOccurrences } from "@/lib/schedule/occurrences";
import { getClassBlocks, getBlockForClass } from "@/lib/schedule/class-blocks";
import { slotsForClass, slotLabel } from "@/lib/schedule/slots";
import { PROGRAMS, programLabel } from "@/lib/programs";

const DAY_OPTIONS = [
  { value: "Mon", label: "Mon" },
  { value: "Tue", label: "Tue" },
  { value: "Wed", label: "Wed" },
  { value: "Thu", label: "Thu" },
  { value: "Fri", label: "Fri" },
  { value: "Sat", label: "Sat" },
];

// Parse time string to minutes from midnight
function parseTimeToMinutes(timeStr) {
  const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!match) return 0;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const period = match[3].toUpperCase();
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

// Calculate hours between two time strings
function calculateHours(startTime, endTime) {
  const startMinutes = parseTimeToMinutes(startTime);
  const endMinutes = parseTimeToMinutes(endTime);
  const diff = endMinutes - startMinutes;
  if (diff <= 0) return 1;
  return Math.round(diff / 60);
}

// Calculate end time from start time and hours
function calculateEndTime(startTime, hours) {
  const startMinutes = parseTimeToMinutes(startTime);
  const endMinutes = startMinutes + hours * 60;
  const endHour24 = Math.floor(endMinutes / 60);
  const endMin = endMinutes % 60;
  const period = endHour24 >= 12 ? "PM" : "AM";
  const endHour12 = endHour24 > 12 ? endHour24 - 12 : endHour24 === 0 ? 12 : endHour24;
  return `${endHour12}:${endMin.toString().padStart(2, "0")} ${period}`;
}

// Convert "7:20 AM" to "07:20" (HTML time input format)
function to24HourFormat(timeStr) {
  const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!match) return "12:00";
  let hours = parseInt(match[1], 10);
  const minutes = match[2];
  const period = match[3].toUpperCase();
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return `${hours.toString().padStart(2, "0")}:${minutes}`;
}

// Convert "07:20" to "7:20 AM" (display format)
function to12HourFormat(timeStr) {
  const [hoursStr, minutes] = timeStr.split(":");
  let hours = parseInt(hoursStr, 10);
  const period = hours >= 12 ? "PM" : "AM";
  if (hours > 12) hours -= 12;
  if (hours === 0) hours = 12;
  return `${hours}:${minutes} ${period}`;
}

export default function ClassPanel({
  mode,
  classId,
  schoolId,
  // districtId - unused but passed from spread
  // today - unused but passed from spread
  data,
  progressMap,
  effectiveMap,
  onClose,
  onSave,
}) {
  const panelRef = useRef(null);
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Find existing class if editing
  const existingClass = classId
    ? data.districts
        .flatMap((d) => d.schools || [])
        .flatMap((s) => s.classes || [])
        .find((c) => c.id === classId)
    : null;

  // Find school for this class
  const classSchool = existingClass
    ? data.districts
        .flatMap((d) => d.schools || [])
        .find((s) => s.classes?.some((c) => c.id === classId))
    : schoolId
    ? data.districts
        .flatMap((d) => d.schools || [])
        .find((s) => s.id === schoolId)
    : null;

  // Get holidays and program off days from data (memoized to prevent unnecessary recalcs)
  const holidays = useMemo(() => data.holidays || [], [data.holidays]);
  const allProgramOffDays = useMemo(() => data.programOffDays || [], [data.programOffDays]);

  // Get initial end date - prefer stored end_date, fallback to computed from target_sessions
  const initialEndDate = useMemo(() => {
    // Use stored end_date if available
    if (existingClass?.end_date) {
      return existingClass.end_date;
    }
    // Fallback: compute from target_sessions for legacy data
    if (!existingClass?.target_sessions || !existingClass?.start_date || !existingClass?.days?.length) {
      return "";
    }
    const relevantOffDays = allProgramOffDays.filter(
      (pod) => pod.program === existingClass.program
    );
    const result = computeClassOccurrences({
      startDate: existingClass.start_date,
      days: existingClass.days,
      targetSessions: existingClass.target_sessions,
      holidays,
      programOffDays: relevantOffDays,
      classTime: existingClass.time,
    });
    return result.endDate || "";
  }, [existingClass, holidays, allProgramOffDays]);

  // Form state
  const [selectedSchoolId, setSelectedSchoolId] = useState(
    existingClass ? classSchool?.id : schoolId || ""
  );
  const [program, setProgram] = useState(existingClass?.program || "wellness");
  const [instructorsNeeded, setInstructorsNeeded] = useState(existingClass?.instructors_needed || 1);
  const [days, setDays] = useState(existingClass?.days || []);
  const [time, setTime] = useState(existingClass?.time || "2:00 PM");
  // Calculate initial end time from existing data or default to 1 hour after start
  const initialEndTime = existingClass?.end_time ||
    (existingClass?.time && existingClass?.hours_per_day
      ? calculateEndTime(existingClass.time, existingClass.hours_per_day)
      : "3:00 PM");
  const [endTime, setEndTime] = useState(initialEndTime);
  const [startDate, setStartDate] = useState(existingClass?.start_date || "");
  const [endDate, setEndDate] = useState(initialEndDate);

  // Per-day times state
  const [sameTimeEveryDay, setSameTimeEveryDay] = useState(
    !existingClass?.day_times || Object.keys(existingClass?.day_times || {}).length === 0
  );
  const [perDayTimes, setPerDayTimes] = useState(() => {
    // Initialize from existing day_times if available
    if (existingClass?.day_times) {
      const result = {};
      for (const [day, times] of Object.entries(existingClass.day_times)) {
        result[day] = {
          time: times.time || "",
          endTime: times.end_time || "",
        };
      }
      return result;
    }
    return {};
  });

  // Auto-calculate hours per day from time range
  const hoursPerDay = useMemo(() => {
    return calculateHours(time, endTime);
  }, [time, endTime]);

  // Handle start time change - adjust end time if needed
  const handleStartTimeChange = (newTime) => {
    setTime(newTime);
    const newStartMinutes = parseTimeToMinutes(newTime);
    const currentEndMinutes = parseTimeToMinutes(endTime);
    if (currentEndMinutes <= newStartMinutes) {
      // Set end time to 1 hour after new start time
      setEndTime(calculateEndTime(newTime, 1));
    }
  };

  // Compute session count between start and end date
  const sessionPreview = useMemo(() => {
    if (!startDate || days.length === 0) return null;
    if (!endDate) return null;

    // Filter program off days to only those matching the selected program
    const relevantOffDays = allProgramOffDays.filter(
      (pod) => pod.program === program
    );

    const result = computeClassOccurrences({
      startDate,
      days,
      targetSessions: null,
      holidays,
      programOffDays: relevantOffDays,
      classTime: time,
      rangeEnd: endDate,
    });

    return result;
  }, [startDate, endDate, days, holidays, allProgramOffDays, program, time]);

  // Instructor assignment
  // Now stores { slot, weekday } or null
  const [showInstructorPicker, setShowInstructorPicker] = useState(null);
  const [instructorFitData, setInstructorFitData] = useState(null);
  const [instructorFitLoading, setInstructorFitLoading] = useState(false);
  const [instructorSearch, setInstructorSearch] = useState("");

  // Class notes
  const [classNotes, setClassNotes] = useState([]);
  const [classAverages, setClassAverages] = useState(null);
  const [notesLoading, setNotesLoading] = useState(false);

  // Session reviews
  const [sessionReviews, setSessionReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  // Delete modal state
  const [deleteModal, setDeleteModal] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Live change confirmation state (for classes that have already started)
  const [pendingLiveChange, setPendingLiveChange] = useState(null);

  // Get instructors from data
  const instructors = data.instructors || [];

  // Current assignments - get slots for this class
  // Use effectiveMap if available to show drafts alongside confirmed
  // Now supports per-weekday assignments
  const classSlots = slotsForClass(existingClass || { instructors_needed: instructorsNeeded });
  const classEffective = effectiveMap?.get(classId) || {};
  const classDays = existingClass?.days || days || [];
  const hasMultipleDays = classDays.length > 1;

  // Build slot assignments with per-weekday support
  const slotAssignments = classSlots.map((slot) => {
    const effectiveState = classEffective[slot] || {};
    const byWeekday = effectiveState.byWeekday || {};

    // Build per-weekday assignments for this slot
    const weekdayAssignments = [];

    // Check if there's an ALL days assignment
    const allDaysState = byWeekday["ALL"];
    if (allDaysState && allDaysState.profileId) {
      weekdayAssignments.push({
        weekday: null,
        weekdayLabel: "All days",
        profile: allDaysState.profile,
        profileId: allDaysState.profileId,
        isDraft: allDaysState.status === "draft-new" || allDaysState.status === "draft-replace",
        isRemoving: false,
        previousProfile: allDaysState.previousProfile,
      });
    } else if (allDaysState?.status === "draft-remove" && allDaysState.previousProfile) {
      // Add remove entry only if we have previous profile to show
      weekdayAssignments.push({
        weekday: null,
        weekdayLabel: "All days",
        profile: null,
        profileId: null,
        isDraft: true,
        isRemoving: true,
        previousProfile: allDaysState.previousProfile,
      });
    }

    // Check per-day assignments (only if no ALL days assignment)
    // Check per-day when: no profileId on ALL, and status is empty or missing (not draft-remove)
    if (!allDaysState?.profileId && allDaysState?.status !== "draft-remove") {
      for (const day of classDays) {
        const dayState = byWeekday[day];
        if (dayState && dayState.profileId) {
          weekdayAssignments.push({
            weekday: day,
            weekdayLabel: day,
            profile: dayState.profile,
            profileId: dayState.profileId,
            isDraft: dayState.status === "draft-new" || dayState.status === "draft-replace",
            isRemoving: false,
            previousProfile: dayState.previousProfile,
          });
        } else if (dayState?.status === "draft-remove" && dayState.previousProfile) {
          // Add remove entry only if we have previous profile to show
          weekdayAssignments.push({
            weekday: day,
            weekdayLabel: day,
            profile: null,
            profileId: null,
            isDraft: true,
            isRemoving: true,
            previousProfile: dayState.previousProfile,
          });
        }
      }
    }

    // Also check raw confirmed assignments if effectiveMap doesn't have them
    if (weekdayAssignments.length === 0 && existingClass?.assignments) {
      const slotConfirmed = existingClass.assignments.filter(
        (a) => a.slotType === slot || a.slot_type === slot
      );
      for (const a of slotConfirmed) {
        // Only add entries that have a valid profile to display
        if (!a.profile) continue;
        weekdayAssignments.push({
          weekday: a.weekday || null,
          weekdayLabel: a.weekday || "All days",
          profile: a.profile,
          isDraft: false,
          isRemoving: false,
          previousProfile: null,
        });
      }
    }

    // Determine which days are unassigned (for showing + Assign buttons)
    const assignedDays = new Set(weekdayAssignments.map((a) => a.weekday));
    const hasAllDays = assignedDays.has(null);
    const unassignedDays = hasAllDays ? [] : classDays.filter((d) => !assignedDays.has(d));

    return {
      slot,
      weekdayAssignments,
      unassignedDays,
      hasAllDays,
      hasMultipleDays,
    };
  });

  // State for weekday picker when assigning
  const [weekdayPickerSlot, setWeekdayPickerSlot] = useState(null);

  // Back-to-back block detection
  const classBlock = useMemo(() => {
    if (!classSchool || !existingClass) return null;

    // Get all classes from this school
    const schoolClasses = classSchool.classes || [];
    if (schoolClasses.length < 2) return null;

    // Compute blocks
    const blocks = getClassBlocks(schoolClasses);

    // Find the block containing this class
    const block = getBlockForClass(existingClass.id, blocks);

    // Only return if it's a multi-class block
    return block?.isBlock ? block : null;
  }, [classSchool, existingClass]);

  // Get the other classes in the block (for display)
  const otherBlockClasses = useMemo(() => {
    if (!classBlock) return [];
    return classBlock.classes.filter((c) => c.id !== existingClass?.id);
  }, [classBlock, existingClass]);

  // Progress info
  const progress = existingClass ? progressMap[existingClass.id] : null;

  // Close on escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Focus trap
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const firstFocusable = panel.querySelector("button, input, select, textarea");
    firstFocusable?.focus();
  }, []);

  // Fetch instructor fit data when picker opens
  useEffect(() => {
    if (!showInstructorPicker) return;

    let cancelled = false;

    async function fetchFitData() {
      setInstructorFitLoading(true);
      try {
        const body = classId
          ? { classId }
          : {
              days,
              time,
              endTime,
              dayTimes: !sameTimeEveryDay ? perDayTimes : null,
              schoolId: selectedSchoolId,
              startDate,
              endDate,
            };

        const res = await fetch("/api/admin/instructor-fit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        if (res.ok && !cancelled) {
          const data = await res.json();
          setInstructorFitData(data);
        }
      } catch (err) {
        console.error("Failed to fetch instructor fit data:", err);
      } finally {
        if (!cancelled) setInstructorFitLoading(false);
      }
    }

    fetchFitData();

    return () => {
      cancelled = true;
    };
  }, [showInstructorPicker, classId, days, time, endTime, sameTimeEveryDay, perDayTimes, selectedSchoolId, startDate, endDate]);

  // Reset fit data when picker closes
  const handleClosePicker = () => {
    setShowInstructorPicker(null);
    setInstructorFitData(null);
    setInstructorSearch("");
  };

  // Fetch class notes, averages, and session reviews for existing class
  useEffect(() => {
    if (!classId || mode !== "edit") return;

    async function fetchNotesAndReviews() {
      setNotesLoading(true);
      setReviewsLoading(true);
      try {
        const [notes, averages, reviews] = await Promise.all([
          fetchClassNotesAction(classId, 10),
          fetchClassAveragesAction(classId),
          fetchSessionReviewsAction(classId, 10),
        ]);
        setClassNotes(notes || []);
        setClassAverages(averages);
        setSessionReviews(reviews || []);
      } catch (err) {
        console.error("Failed to fetch class data:", err);
      } finally {
        setNotesLoading(false);
        setReviewsLoading(false);
      }
    }

    fetchNotesAndReviews();
  }, [classId, mode]);

  const handleDayToggle = (day) => {
    setDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  // Helper to update per-day time
  const updatePerDayTime = (day, field, value) => {
    setPerDayTimes(prev => ({
      ...prev,
      [day]: {
        ...prev[day],
        [field]: value,
      },
    }));
  };

  // Build day_times JSONB for submission
  const buildDayTimesPayload = () => {
    if (sameTimeEveryDay || days.length === 0) return null;

    // Check if all days have the same times
    const times = days.map(day => perDayTimes[day]?.time || time);
    const endTimes = days.map(day => perDayTimes[day]?.endTime || endTime);
    const allSameTime = times.every(t => t === times[0]);
    const allSameEndTime = endTimes.every(t => t === endTimes[0]);

    if (allSameTime && allSameEndTime) return null;

    // Build the JSONB object
    const result = {};
    for (const day of days) {
      const dayTime = perDayTimes[day]?.time || time;
      const dayEndTime = perDayTimes[day]?.endTime || endTime;
      if (dayTime) {
        result[day] = {
          time: dayTime,
          end_time: dayEndTime || null,
        };
      }
    }
    return Object.keys(result).length > 0 ? result : null;
  };

  // Check if times vary for display
  const timesVary = useMemo(() => {
    if (sameTimeEveryDay || days.length <= 1) return false;
    const times = days.map(day => perDayTimes[day]?.time || time);
    return !times.every(t => t === times[0]);
  }, [sameTimeEveryDay, days, perDayTimes, time]);

  const handleSave = async () => {
    setError(null);

    if (!selectedSchoolId) {
      setError("Please select a school");
      return;
    }
    if (days.length === 0) {
      setError("Please select at least one day");
      return;
    }
    if (!startDate) {
      setError("Please enter a start date");
      return;
    }
    if (!endDate) {
      setError("Please select an end date");
      return;
    }

    // Calculate target sessions from the preview (sessions per day)
    let targetSessions = null;
    if (sessionPreview && sessionPreview.occurrences.length > 0) {
      const countsByDay = {};
      sessionPreview.occurrences.forEach(occ => {
        countsByDay[occ.weekday] = (countsByDay[occ.weekday] || 0) + 1;
      });
      targetSessions = Math.max(...Object.values(countsByDay));
    }

    setLoading(true);

    try {
      // Get the primary time (first day's time if per-day, otherwise the common time)
      const primaryTime = sameTimeEveryDay
        ? time
        : (perDayTimes[days[0]]?.time || time);
      const primaryEndTime = sameTimeEveryDay
        ? endTime
        : (perDayTimes[days[0]]?.endTime || endTime);

      const dayTimesPayload = buildDayTimesPayload();

      if (mode === "create") {
        await createClassWithProgramAction({
          schoolId: selectedSchoolId,
          program,
          days,
          time: primaryTime,
          endTime: primaryEndTime,
          dayTimes: dayTimesPayload,
          startDate,
          endDate,
          targetSessions,
          hoursPerDay,
          instructorsNeeded,
        });
      } else {
        await updateClassAction(classId, {
          program,
          days,
          time: primaryTime,
          end_time: primaryEndTime,
          day_times: dayTimesPayload,
          start_date: startDate,
          end_date: endDate,
          target_sessions: targetSessions,
          hours_per_day: hoursPerDay,
          instructors_needed: instructorsNeeded,
        });
      }
      await onSave();
      onClose();
    } catch (err) {
      setError(err.message || "Failed to save");
    } finally {
      setLoading(false);
    }
  };

  // Open delete modal - fetch impact first
  const handleDeleteClick = async () => {
    setDeleteLoading(true);
    try {
      const impact = await getClassDeleteImpactAction(classId);
      setDeleteModal(impact);
    } catch (err) {
      setError(err.message || "Failed to check delete impact");
    } finally {
      setDeleteLoading(false);
    }
  };

  // Handle actual delete (called from modal)
  const handleDelete = async (notifyInstructors) => {
    setDeleteLoading(true);
    try {
      // If notifyInstructors is true and there are instructors, we need to send emails
      // The delete action itself doesn't send emails, so we need to handle that
      if (notifyInstructors && deleteModal?.assignedInstructors?.length > 0) {
        // End class with notification instead of hard delete
        // This preserves the notification behavior
        const { sendClassCanceledEmail } = await import("@/lib/email");

        for (const instructor of deleteModal.assignedInstructors) {
          if (instructor.email) {
            try {
              await sendClassCanceledEmail({
                to: instructor.email,
                firstName: instructor.name?.split(" ")[0] || "there",
                schoolName: deleteModal.schoolName,
                program: programLabel(deleteModal.program),
                days: deleteModal.days?.join(" & ") || "",
                time: deleteModal.time || "",
              });
            } catch (emailErr) {
              console.error("Failed to send canceled email:", emailErr);
            }
          }
        }
      }

      await deleteClassAction(classId);
      await onSave();
      onClose();
    } catch (err) {
      setError(err.message || "Failed to delete");
      setDeleteModal(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  // Handle end class (set end date to today)
  const handleEndClass = async (notifyInstructors) => {
    setDeleteLoading(true);
    try {
      const today = new Date().toISOString().split("T")[0];
      await endClassEarlyAction(classId, today, notifyInstructors);
      await onSave();
      onClose();
    } catch (err) {
      setError(err.message || "Failed to end class");
      setDeleteModal(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  // Handle archive class
  const handleArchive = async () => {
    setDeleteLoading(true);
    try {
      await archiveClassAction(classId);
      await onSave();
      onClose();
    } catch (err) {
      setError(err.message || "Failed to archive");
      setDeleteModal(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleAssignInstructor = async (profileId, slotType, weekday = null, confirmedLive = false) => {
    setLoading(true);
    try {
      let result;
      // If this class is part of a block, assign to all classes in the block
      if (classBlock) {
        result = await assignInstructorToBlockAction(classBlock.classIds, profileId, slotType, confirmedLive);
      } else {
        result = await assignInstructorAction(classId, profileId, slotType, weekday, confirmedLive);
      }

      // Check if we need confirmation (class has already started)
      if (result?.error === "CLASS_ALREADY_STARTED" || result?.error === "BLOCK_HAS_STARTED_CLASSES") {
        setPendingLiveChange({
          type: "assign",
          profileId,
          slotType,
          weekday,
          message: result.message || "This class has already started. The instructor will see this change immediately.",
        });
        return;
      }

      if (result?.error) {
        setError(result.error);
        return;
      }

      // Show toast for draft assignments
      if (result?.isDraft) {
        const instructor = instructors.find((i) => i.id === profileId);
        const name = instructor?.full_name?.split(" ")[0] || "Instructor";
        showToast({
          message: `${name} added to the draft. Not sent yet.`,
          type: "info",
        });
      }

      await onSave();
      setShowInstructorPicker(null);
    } catch (err) {
      setError(err.message || "Failed to assign");
    } finally {
      setLoading(false);
    }
  };

  const handleUnassignInstructor = async (slotType, weekday = null, confirmedLive = false) => {
    setLoading(true);
    try {
      let result;
      // If this class is part of a block, unassign from all classes in the block
      if (classBlock) {
        result = await unassignInstructorFromBlockAction(classBlock.classIds, slotType, confirmedLive);
      } else {
        result = await unassignInstructorAction(classId, slotType, weekday, confirmedLive);
      }

      // Check if we need confirmation (class has already started)
      if (result?.error === "CLASS_ALREADY_STARTED" || result?.error === "BLOCK_HAS_STARTED_CLASSES") {
        setPendingLiveChange({
          type: "unassign",
          slotType,
          weekday,
          message: result.message || "This class has already started. The instructor will be removed immediately.",
        });
        return;
      }

      if (result?.error) {
        setError(result.error);
        return;
      }

      // Show toast for draft removals
      if (result?.isDraft) {
        showToast({
          message: "Removal added to the draft. Not sent yet.",
          type: "info",
        });
      }

      await onSave();
    } catch (err) {
      setError(err.message || "Failed to unassign");
    } finally {
      setLoading(false);
    }
  };

  // Handle confirmed live change (for classes that have already started)
  const handleConfirmLiveChange = async () => {
    if (!pendingLiveChange) return;

    if (pendingLiveChange.type === "assign") {
      await handleAssignInstructor(pendingLiveChange.profileId, pendingLiveChange.slotType, pendingLiveChange.weekday, true);
    } else if (pendingLiveChange.type === "unassign") {
      await handleUnassignInstructor(pendingLiveChange.slotType, pendingLiveChange.weekday, true);
    }

    setPendingLiveChange(null);
  };

  return (
    <>
      <div className={styles.overlay} onClick={onClose} />
      <div className={styles.panel} ref={panelRef}>
        <div className={styles.header}>
          <h2>{mode === "create" ? "Add class" : "Edit class"}</h2>
          <button className={styles.closeBtn} onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className={styles.content}>
          {error && <div className={styles.error}>{error}</div>}

          {/* School selection (only for create without preset school) */}
          {mode === "create" && !schoolId && (
            <div className={styles.field}>
              <label>School</label>
              <select
                value={selectedSchoolId}
                onChange={(e) => setSelectedSchoolId(e.target.value)}
              >
                <option value="">Select a school...</option>
                {data.districts.map((district) => (
                  <optgroup key={district.id} label={district.name}>
                    {(district.schools || []).map((school) => (
                      <option key={school.id} value={school.id}>
                        {school.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}

          {/* School info (display only when preset or editing) */}
          {classSchool && (
            <div className={styles.schoolInfo}>
              <span className={styles.schoolLabel}>School</span>
              <span className={styles.schoolName}>{classSchool.name}</span>
            </div>
          )}

          {/* Program */}
          <div className={styles.field}>
            <label>Program</label>
            <select
              value={program}
              onChange={(e) => setProgram(e.target.value)}
            >
              {PROGRAMS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* Days */}
          <div className={styles.field}>
            <label>Days</label>
            <div className={styles.daysPicker}>
              {DAY_OPTIONS.map((day) => (
                <button
                  key={day.value}
                  type="button"
                  className={`${styles.dayBtn} ${days.includes(day.value) ? styles.dayBtnActive : ""}`}
                  onClick={() => handleDayToggle(day.value)}
                >
                  {day.label}
                </button>
              ))}
            </div>
          </div>

          {/* Same time toggle - only show when 2+ days selected */}
          {days.length > 1 && (
            <div className={styles.sameTimeToggle}>
              <button
                type="button"
                className={`${styles.toggleSwitch} ${sameTimeEveryDay ? styles.toggleSwitchActive : ""}`}
                onClick={() => setSameTimeEveryDay(!sameTimeEveryDay)}
                aria-pressed={sameTimeEveryDay}
              />
              <span>Same time every day</span>
            </div>
          )}

          {/* Time - either single time or per-day times */}
          {sameTimeEveryDay ? (
            <>
              <div className={styles.field}>
                <label>Start time</label>
                <input
                  type="time"
                  value={to24HourFormat(time)}
                  onChange={(e) => handleStartTimeChange(to12HourFormat(e.target.value))}
                />
              </div>

              <div className={styles.field}>
                <label>End time</label>
                <input
                  type="time"
                  value={to24HourFormat(endTime)}
                  onChange={(e) => setEndTime(to12HourFormat(e.target.value))}
                />
                <span className={styles.hint}>
                  {hoursPerDay} hour{hoursPerDay !== 1 ? "s" : ""} ({hoursPerDay} class{hoursPerDay !== 1 ? "es" : ""} for payroll)
                </span>
              </div>
            </>
          ) : days.length > 0 && (
            <div className={styles.perDayTimes}>
              {days.map((day) => (
                <div key={day} className={styles.perDayRow}>
                  <span className={styles.perDayLabel}>{day}</span>
                  <input
                    type="time"
                    className={styles.perDayInput}
                    value={to24HourFormat(perDayTimes[day]?.time || time)}
                    onChange={(e) => updatePerDayTime(day, "time", to12HourFormat(e.target.value))}
                  />
                  <span className={styles.perDaySeparator}>to</span>
                  <input
                    type="time"
                    className={styles.perDayInput}
                    value={to24HourFormat(perDayTimes[day]?.endTime || endTime)}
                    onChange={(e) => updatePerDayTime(day, "endTime", to12HourFormat(e.target.value))}
                  />
                </div>
              ))}
              {timesVary && (
                <div className={styles.timesVaryNote}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <span>Times vary by day. Instructors will see the correct time for each session.</span>
                </div>
              )}
            </div>
          )}

          {/* Start date */}
          <div className={styles.field}>
            <label>Start date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          {/* End date */}
          <div className={styles.field}>
            <label>End date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              min={startDate}
            />
          </div>

          {/* Instructors needed */}
          <div className={styles.field}>
            <label>Instructors needed</label>
            <div className={styles.segmentedControl} style={{ width: '100%' }}>
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`${styles.segmentBtn} ${instructorsNeeded === n ? styles.segmentBtnActive : ""}`}
                  onClick={() => setInstructorsNeeded(n)}
                  disabled={loading}
                >
                  {n}
                </button>
              ))}
            </div>
            <span className={styles.hint}>Bigger classes can have up to 4.</span>
          </div>

          {/* Session count preview */}
          {sessionPreview && sessionPreview.occurrences.length > 0 && (
            <div className={styles.sessionPreview}>
              <span className={styles.sessionCount}>{sessionPreview.occurrences.length}</span>
              <span className={styles.sessionLabel}>sessions</span>
            </div>
          )}

          {/* Progress info (edit mode only) */}
          {existingClass && progress && (
            <div className={styles.progressSection}>
              <h4>Progress</h4>
              <div className={styles.progressInfo}>
                {sessionPreview ? (
                  <span>
                    {progress.sessionsDone} of {sessionPreview.occurrences.length} sessions completed
                    {endDate && ` · Ends ${endDate}`}
                  </span>
                ) : (
                  <span>
                    {progress.sessionsDone} sessions completed
                  </span>
                )}
              </div>
              <div className={styles.statusPill} data-status={progress.status}>
                {progress.status === "starts_soon"
                  ? "Starts soon"
                  : progress.status === "ended"
                  ? "Ended"
                  : "Running"}
              </div>
            </div>
          )}

          {/* Back-to-back classes section (edit mode only, when in a block) */}
          {existingClass && classBlock && (
            <div className={styles.backToBackSection}>
              <h4 className={styles.backToBackSectionTitle}>Back-to-back classes</h4>
              <div className={styles.backToBackCard}>
                <div className={styles.backToBackTop}>
                  <span className={styles.backToBackIcon}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/>
                      <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/>
                    </svg>
                  </span>
                  <div className={styles.backToBackText}>
                    <b>Back to back with {otherBlockClasses.map((c) => `${c.days?.[0] || ""} · ${c.time}`).join(", ")}</b>
                    <p>Same school, same day, so they automatically share instructors.</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Instructors (edit mode only) */}
          {existingClass && (
            <div className={styles.instructorsSection}>
              {classBlock ? (
                <h4 className={styles.instructorsSectionTitle}>
                  Instructors · Shared with the {otherBlockClasses.map((c) => c.time).join(", ")} class{otherBlockClasses.length > 1 ? "es" : ""}
                </h4>
              ) : (
                <h4>Instructors</h4>
              )}

              {/* Dynamic instructor slots with per-weekday support */}
              {slotAssignments.map(({ slot, weekdayAssignments, unassignedDays, hasAllDays, hasMultipleDays }) => (
                <div key={slot} className={styles.instructorSlotContainer}>
                  <span className={styles.slotLabel}>{slotLabel(slot)}</span>

                  {/* Show existing assignments */}
                  {weekdayAssignments.map((wa, idx) => (
                    <div
                      key={`${slot}-${wa.weekday || "all"}-${idx}`}
                      className={`${styles.instructorSlot} ${wa.isDraft ? styles.instructorSlotDraft : ""}`}
                    >
                      {wa.profile ? (
                        <div className={`${styles.assignedInstructor} ${wa.isDraft ? styles.assignedInstructorDraft : ""}`}>
                          <span className={`${styles.instructorInitial} ${wa.isDraft ? styles.instructorInitialDraft : ""}`}>
                            {wa.profile?.full_name?.charAt(0)}
                          </span>
                          <span className={styles.instructorName}>
                            {wa.profile?.full_name}
                            {hasMultipleDays && wa.weekday && (
                              <span className={styles.weekdayBadge}>{wa.weekday}</span>
                            )}
                            {wa.isDraft && <span className={styles.draftBadge}>Draft</span>}
                          </span>
                          <button
                            className={styles.removeBtn}
                            onClick={() => handleUnassignInstructor(slot, wa.weekday)}
                            disabled={loading}
                          >
                            Remove
                          </button>
                        </div>
                      ) : wa.isRemoving && wa.previousProfile ? (
                        <div className={`${styles.assignedInstructor} ${styles.assignedInstructorRemoving}`}>
                          <span className={`${styles.instructorInitial} ${styles.instructorInitialRemoving}`}>
                            {wa.previousProfile.full_name?.charAt(0)}
                          </span>
                          <span className={styles.instructorName}>
                            <s>{wa.previousProfile.full_name}</s>
                            {hasMultipleDays && wa.weekday && (
                              <span className={styles.weekdayBadge}>{wa.weekday}</span>
                            )}
                            <span className={styles.removingBadge}>Removing</span>
                          </span>
                          <button
                            className={styles.undoBtn}
                            onClick={() => handleAssignInstructor(wa.previousProfile.id, slot, wa.weekday)}
                            disabled={loading}
                          >
                            Undo
                          </button>
                        </div>
                      ) : wa.profileId ? (
                        // Fallback: we have profileId but no profile data - show loading state
                        <div className={`${styles.assignedInstructor} ${wa.isDraft ? styles.assignedInstructorDraft : ""}`}>
                          <span className={`${styles.instructorInitial} ${wa.isDraft ? styles.instructorInitialDraft : ""}`}>
                            ?
                          </span>
                          <span className={styles.instructorName}>
                            Loading...
                            {hasMultipleDays && wa.weekday && (
                              <span className={styles.weekdayBadge}>{wa.weekday}</span>
                            )}
                            {wa.isDraft && <span className={styles.draftBadge}>Draft</span>}
                          </span>
                          <button
                            className={styles.removeBtn}
                            onClick={() => handleUnassignInstructor(slot, wa.weekday)}
                            disabled={loading}
                          >
                            Remove
                          </button>
                        </div>
                      ) : null}
                      {classBlock && wa.profile && (
                        <span className={styles.slotSubLabel}>
                          teaches {classBlock.classes.length === 2 ? "both classes" : `all ${classBlock.classes.length} classes`}
                        </span>
                      )}
                    </div>
                  ))}

                  {/* Show + Assign button(s) for unassigned slots/days */}
                  {weekdayAssignments.length === 0 ? (
                    // No assignments yet - show single assign button
                    hasMultipleDays ? (
                      <div className={styles.instructorSlot}>
                        <div className={styles.weekdayAssignOptions}>
                          <button
                            className={styles.assignBtn}
                            onClick={() => setShowInstructorPicker({ slot, weekday: null })}
                            disabled={loading}
                          >
                            + Assign all days
                          </button>
                          <span className={styles.orDivider}>or</span>
                          {classDays.map((day) => (
                            <button
                              key={day}
                              className={styles.assignDayBtn}
                              onClick={() => setShowInstructorPicker({ slot, weekday: day })}
                              disabled={loading}
                            >
                              {day}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className={styles.instructorSlot}>
                        <button
                          className={styles.assignBtn}
                          onClick={() => setShowInstructorPicker({ slot, weekday: null })}
                          disabled={loading}
                        >
                          + Assign
                        </button>
                      </div>
                    )
                  ) : !hasAllDays && unassignedDays.length > 0 ? (
                    // Some days assigned, show buttons for remaining days
                    <div className={styles.instructorSlot}>
                      <div className={styles.weekdayAssignOptions}>
                        {unassignedDays.map((day) => (
                          <button
                            key={day}
                            className={styles.assignDayBtn}
                            onClick={() => setShowInstructorPicker({ slot, weekday: day })}
                            disabled={loading}
                          >
                            + {day}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ))}

              {/* Shared note for back-to-back classes */}
              {classBlock && (
                <div className={styles.sharedNote}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/>
                    <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/>
                  </svg>
                  Changing someone here changes them on {classBlock.classes.length === 2 ? "both classes" : `all ${classBlock.classes.length} classes`}.
                </div>
              )}

              {/* Instructor picker dropdown */}
              {showInstructorPicker && (
                <div className={styles.instructorPicker}>
                  <div className={styles.pickerHeader}>
                    <span>
                      Select instructor
                      {showInstructorPicker.weekday && ` for ${showInstructorPicker.weekday}`}
                    </span>
                    <button onClick={handleClosePicker}>Cancel</button>
                  </div>
                  <div className={styles.pickerSearch}>
                    <input
                      type="text"
                      placeholder="Search by name..."
                      value={instructorSearch}
                      onChange={(e) => setInstructorSearch(e.target.value)}
                      autoFocus
                    />
                  </div>
                  <div className={styles.instructorList}>
                    {instructorFitLoading ? (
                      <p className={styles.noInstructors}>Loading...</p>
                    ) : instructorFitData ? (
                      <>
                        {/* Recommended group */}
                        {instructorFitData.recommended?.filter(
                          (i) => !instructorSearch || i.name.toLowerCase().includes(instructorSearch.toLowerCase())
                        ).length > 0 && (
                          <>
                            <div className={styles.pickerGroupLabel}>Recommended</div>
                            {instructorFitData.recommended
                              .filter((i) => !instructorSearch || i.name.toLowerCase().includes(instructorSearch.toLowerCase()))
                              .map((instructor) => (
                                <button
                                  key={instructor.id}
                                  className={styles.instructorOption}
                                  onClick={() => handleAssignInstructor(instructor.id, showInstructorPicker.slot, showInstructorPicker.weekday)}
                                  disabled={loading}
                                >
                                  <span className={styles.instructorInitial}>
                                    {instructor.name?.charAt(0)}
                                  </span>
                                  <span className={styles.instructorNameCol}>
                                    <span>{instructor.name}</span>
                                    <span className={styles.instructorReason}>{instructor.reason}</span>
                                  </span>
                                  <span className={`${styles.fitPill} ${styles[`pill_${instructor.pillColor}`]}`}>
                                    {instructor.pill}
                                  </span>
                                </button>
                              ))}
                          </>
                        )}

                        {/* Everyone else group */}
                        {instructorFitData.others?.filter(
                          (i) => !instructorSearch || i.name.toLowerCase().includes(instructorSearch.toLowerCase())
                        ).length > 0 && (
                          <>
                            <div className={styles.pickerGroupLabel}>Everyone else</div>
                            {instructorFitData.others
                              .filter((i) => !instructorSearch || i.name.toLowerCase().includes(instructorSearch.toLowerCase()))
                              .map((instructor) => (
                                <button
                                  key={instructor.id}
                                  className={styles.instructorOption}
                                  onClick={() => handleAssignInstructor(instructor.id, showInstructorPicker.slot, showInstructorPicker.weekday)}
                                  disabled={loading}
                                >
                                  <span className={styles.instructorInitial}>
                                    {instructor.name?.charAt(0)}
                                  </span>
                                  <span className={styles.instructorNameCol}>
                                    <span>{instructor.name}</span>
                                    <span className={styles.instructorReason}>{instructor.reason}</span>
                                  </span>
                                  <span className={`${styles.fitPill} ${styles[`pill_${instructor.pillColor}`]}`}>
                                    {instructor.pill}
                                  </span>
                                </button>
                              ))}
                          </>
                        )}

                        {/* No results */}
                        {instructorFitData.recommended?.filter(
                          (i) => !instructorSearch || i.name.toLowerCase().includes(instructorSearch.toLowerCase())
                        ).length === 0 &&
                          instructorFitData.others?.filter(
                            (i) => !instructorSearch || i.name.toLowerCase().includes(instructorSearch.toLowerCase())
                          ).length === 0 && (
                            <p className={styles.noInstructors}>No instructors match your search</p>
                          )}
                      </>
                    ) : instructors.length === 0 ? (
                      <p className={styles.noInstructors}>No instructors available</p>
                    ) : (
                      // Fallback to simple list if API failed
                      instructors
                        .filter((i) => !instructorSearch || i.full_name.toLowerCase().includes(instructorSearch.toLowerCase()))
                        .map((instructor) => (
                          <button
                            key={instructor.id}
                            className={styles.instructorOption}
                            onClick={() => handleAssignInstructor(instructor.id, showInstructorPicker.slot, showInstructorPicker.weekday)}
                            disabled={loading}
                          >
                            <span className={styles.instructorInitial}>
                              {instructor.full_name?.charAt(0)}
                            </span>
                            <span>{instructor.full_name}</span>
                          </button>
                        ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Class Notes (edit mode only) */}
          {existingClass && (
            <div className={styles.notesSection}>
              <h4>Class notes</h4>
              {notesLoading ? (
                <p className={styles.notesLoading}>Loading notes...</p>
              ) : classNotes.length === 0 ? (
                <p className={styles.noNotes}>No notes from instructors yet.</p>
              ) : (
                <>
                  {/* 30-day averages */}
                  {classAverages && (
                    <div className={styles.notesAverages}>
                      <span className={styles.averagesLabel}>30-day avg</span>
                      <div className={styles.averagesRow}>
                        <span className={styles.avgLabel}>Overall</span>
                        <span className={styles.avgStars}>
                          {[1, 2, 3, 4, 5].map((i) => (
                            <svg key={i} viewBox="0 0 24 24" className={i <= Math.round(classAverages.overall) ? styles.starFilled : styles.starEmpty}>
                              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                            </svg>
                          ))}
                        </span>
                        <span className={styles.avgValue}>
                          {classAverages.overall.toFixed(1)}
                        </span>
                      </div>
                      {classAverages.attention != null && (
                        <div className={styles.averagesRow}>
                          <span className={styles.avgLabel}>Attention</span>
                          <span className={styles.avgStars}>
                            {[1, 2, 3, 4, 5].map((i) => (
                              <svg key={i} viewBox="0 0 24 24" className={i <= Math.round(classAverages.attention) ? styles.starFilled : styles.starEmpty}>
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                              </svg>
                            ))}
                          </span>
                          <span className={styles.avgValue}>
                            {classAverages.attention.toFixed(1)}
                          </span>
                        </div>
                      )}
                      {classAverages.behavior != null && (
                        <div className={styles.averagesRow}>
                          <span className={styles.avgLabel}>Behavior</span>
                          <span className={styles.avgStars}>
                            {[1, 2, 3, 4, 5].map((i) => (
                              <svg key={i} viewBox="0 0 24 24" className={i <= Math.round(classAverages.behavior) ? styles.starFilled : styles.starEmpty}>
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                              </svg>
                            ))}
                          </span>
                          <span className={styles.avgValue}>
                            {classAverages.behavior.toFixed(1)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                  <div className={styles.notesList}>
                    {classNotes.map((note) => (
                      <div key={note.id} className={styles.noteItem}>
                        <div className={styles.noteHeader}>
                          <span className={styles.noteInstructor}>
                            {note.profile?.full_name?.split(" ")[0]}
                          </span>
                          <span className={styles.noteDate}>
                            {new Date(note.session_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          </span>
                        </div>
                        <div className={styles.noteStars}>
                          <div className={styles.noteStarRow}>
                            <span className={styles.noteStarLabel}>Overall</span>
                            <span className={styles.noteStarIcons}>
                              {[1, 2, 3, 4, 5].map((i) => (
                                <svg key={i} viewBox="0 0 24 24" className={i <= note.overall ? styles.starFilled : styles.starEmpty}>
                                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                </svg>
                              ))}
                            </span>
                          </div>
                          {note.attention && (
                            <div className={styles.noteStarRow}>
                              <span className={styles.noteStarLabel}>Attention</span>
                              <span className={styles.noteStarIcons}>
                                {[1, 2, 3, 4, 5].map((i) => (
                                  <svg key={i} viewBox="0 0 24 24" className={i <= note.attention ? styles.starFilled : styles.starEmpty}>
                                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                  </svg>
                                ))}
                              </span>
                            </div>
                          )}
                          {note.behavior && (
                            <div className={styles.noteStarRow}>
                              <span className={styles.noteStarLabel}>Behavior</span>
                              <span className={styles.noteStarIcons}>
                                {[1, 2, 3, 4, 5].map((i) => (
                                  <svg key={i} viewBox="0 0 24 24" className={i <= note.behavior ? styles.starFilled : styles.starEmpty}>
                                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                                  </svg>
                                ))}
                              </span>
                            </div>
                          )}
                          {note.needs_supplies && (
                            <span className={styles.needsSuppliesBadge}>Needs supplies</span>
                          )}
                        </div>
                        {note.body && (
                          <p className={styles.noteBody}>{note.body}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Session Reviews (edit mode only) */}
          {existingClass && sessionReviews.length > 0 && (
            <div className={styles.notesSection}>
              <h4>Session reviews</h4>
              {reviewsLoading ? (
                <p className={styles.notesLoading}>Loading reviews...</p>
              ) : (
                <div className={styles.notesList}>
                  {sessionReviews.map((review) => (
                    <div key={review.id} className={styles.noteItem}>
                      <div className={styles.noteHeader}>
                        <span className={styles.noteInstructor}>
                          {review.profile?.full_name}
                        </span>
                        <span className={styles.noteDate}>
                          {new Date(review.session_end + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </span>
                      </div>
                      <div className={styles.noteStars}>
                        <div className={styles.noteStarRow}>
                          <span className={styles.noteStarLabel}>Overall</span>
                          <span className={styles.noteStarIcons}>
                            {[1, 2, 3, 4, 5].map((i) => (
                              <svg key={i} viewBox="0 0 24 24" className={i <= review.overall ? styles.starFilled : styles.starEmpty}>
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                              </svg>
                            ))}
                          </span>
                        </div>
                        <div className={styles.noteStarRow}>
                          <span className={styles.noteStarLabel}>Kids</span>
                          <span className={styles.noteStarIcons}>
                            {[1, 2, 3, 4, 5].map((i) => (
                              <svg key={i} viewBox="0 0 24 24" className={i <= review.kids_growth ? styles.starFilled : styles.starEmpty}>
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                              </svg>
                            ))}
                          </span>
                        </div>
                        <div className={styles.noteStarRow}>
                          <span className={styles.noteStarLabel}>Support</span>
                          <span className={styles.noteStarIcons}>
                            {[1, 2, 3, 4, 5].map((i) => (
                              <svg key={i} viewBox="0 0 24 24" className={i <= review.support ? styles.starFilled : styles.starEmpty}>
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                              </svg>
                            ))}
                          </span>
                        </div>
                      </div>
                      {review.went_well && (
                        <p className={styles.noteBody}>
                          <strong>Went well:</strong> {review.went_well}
                        </p>
                      )}
                      {review.change_next && (
                        <p className={styles.noteBody}>
                          <strong>Change next time:</strong> {review.change_next}
                        </p>
                      )}
                      {review.needs && (
                        <p className={styles.noteBody}>
                          <strong>Needs:</strong> {review.needs}
                        </p>
                      )}
                      {review.coworkers?.length > 0 && (
                        <div className={styles.coworkerRatings}>
                          {review.coworkers.filter(cw => cw.rating != null).map((cw) => (
                            <span key={cw.id} className={styles.coworkerRating}>
                              {cw.profiles?.full_name?.split(" ")[0]}: {cw.rating}/5
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className={styles.footer}>
          {mode === "edit" && (
            <button
              className={styles.deleteBtn}
              onClick={handleDeleteClick}
              disabled={loading || deleteLoading}
            >
              {deleteLoading ? "Checking..." : "Delete class"}
            </button>
          )}
          <div className={styles.footerRight}>
            <button className={styles.cancelBtn} onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button
              className={styles.saveBtn}
              onClick={handleSave}
              disabled={loading}
            >
              {loading ? "Saving..." : mode === "create" ? "Add class" : "Save changes"}
            </button>
          </div>
        </div>

        {/* Delete confirmation modal */}
        {deleteModal && (
          <DeleteClassModal
            impact={deleteModal}
            loading={deleteLoading}
            onDelete={handleDelete}
            onEndClass={handleEndClass}
            onArchive={handleArchive}
            onCancel={() => setDeleteModal(null)}
          />
        )}

        {/* Live change confirmation modal */}
        {pendingLiveChange && (
          <>
            <div className={styles.confirmOverlay} onClick={() => setPendingLiveChange(null)} />
            <div className={styles.confirmModal}>
              <h3>This class has already started</h3>
              <p>{pendingLiveChange.message}</p>
              <p className={styles.confirmWarning}>
                They&apos;ll see this change right away and get an email notification.
              </p>
              <div className={styles.confirmActions}>
                <button
                  className={styles.cancelBtn}
                  onClick={() => setPendingLiveChange(null)}
                  disabled={loading}
                >
                  Cancel
                </button>
                <button
                  className={styles.confirmBtn}
                  onClick={handleConfirmLiveChange}
                  disabled={loading}
                >
                  {loading ? "Saving..." : "Yes, make this change"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
