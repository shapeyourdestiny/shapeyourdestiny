"use client";

import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import styles from "./ScheduleBoard.module.css";
import { useToast } from "@/app/admin/components/Toast";
import BottomSheet from "../components/BottomSheet";
import ClassFormModal from "@/app/admin/components/ClassFormModal";
import WeekSummary from "./WeekSummary";
import SlotMenu from "./SlotMenu";
import MarkOutModal from "./MarkOutModal";
import TeamEventModal from "./TeamEventModal";
import TeamEventDetail from "./TeamEventDetail";
import AttendanceModal from "./AttendanceModal";
import {
  assignInstructorAction,
} from "@/lib/schedule/actions";
import { computeClassOccurrences, getTimePeriod } from "@/lib/schedule/occurrences";
import { getClassSessionStaff, SlotStatus, countNeedsSub, getAbsencesInRange } from "@/lib/schedule/session-staff";
import { getTimeForDay, classTimesVary } from "@/lib/schedule/class-times";
import { slotsForClass } from "@/lib/schedule/slots";
import { programColor, isSportsProgram } from "@/lib/programs";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const DAYS_WITH_SAT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Team event type colors
const TEAM_EVENT_COLORS = {
  meeting: "#1F3F91",   // navy
  training: "#3E8FA0",  // teal
  social: "#F2A65E",    // amber
};

// Avatar colors for initials (consistent hashing from profile ID)
const AVATAR_COLORS = [
  "#3E8FA0", // teal
  "#1F3F91", // navy
  "#E07A3E", // orange
  "#7B4FA0", // purple
  "#4A9F6E", // green
  "#C45F5F", // coral
  "#5F8AC4", // blue
  "#9F7B4F", // brown
];

function getAvatarColor(profileId) {
  if (!profileId) return AVATAR_COLORS[0];
  // Simple hash based on profile ID string
  let hash = 0;
  const str = String(profileId);
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

// Get Monday of the week containing a date
function getWeekStart(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Adjust for Sunday
  return new Date(d.setDate(diff));
}

// Format date range for week nav (e.g., "Aug 24-28" or "Aug 24-29" with Saturday)
function formatWeekRange(weekStart, includeSaturday = false) {
  const start = new Date(weekStart);
  const end = new Date(weekStart);
  end.setDate(end.getDate() + (includeSaturday ? 5 : 4)); // Friday or Saturday

  const startMonth = SHORT_MONTHS[start.getMonth()];
  const endMonth = SHORT_MONTHS[end.getMonth()];

  if (startMonth === endMonth) {
    return `${startMonth} ${start.getDate()}-${end.getDate()}`;
  }
  return `${startMonth} ${start.getDate()} - ${endMonth} ${end.getDate()}`;
}

// Get date for a day column in the current week
function getDateForDay(weekStart, dayIndex) {
  const d = new Date(weekStart);
  d.setDate(d.getDate() + dayIndex);
  return d;
}

// Check if date is today
function isToday(date) {
  const today = new Date();
  return date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear();
}

// Format date as YYYY-MM-DD for comparison
function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Check if mobile viewport
function useIsMobile(breakpoint = 640) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < breakpoint);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [breakpoint]);

  return isMobile;
}

export default function ScheduleBoard({ initialData }) {
  const [data, setData] = useState(initialData);
  const isMobile = useIsMobile(640);
  const { showToast } = useToast();

  // Refetch data from API
  const refreshData = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/schedule");
      if (res.ok) {
        const { scheduleData } = await res.json();
        setData(scheduleData);
      }
    } catch (err) {
      console.error("Failed to refresh data:", err);
    }
  }, []);

  const [view, setView] = useState("week");
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()));
  const [addClassOpen, setAddClassOpen] = useState(false);

  // Month view selected day state
  const [selectedMonthDay, setSelectedMonthDay] = useState(null);

  // Click-to-assign state
  const [pickerOpen, setPickerOpen] = useState(null); // { classId, slotType, anchorRect }
  const [pickerSearch, setPickerSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const popoverRef = useRef(null);

  // Slot menu state
  const [slotMenuOpen, setSlotMenuOpen] = useState(null); // { cls, slotType, slotState, date, anchorRect }

  // Mark out modal state
  const [markOutOpen, setMarkOutOpen] = useState(false);
  const [markOutMode, setMarkOutMode] = useState("one_day"); // "one_day" or "several_days"
  const [markOutInstructor, setMarkOutInstructor] = useState(null);
  const [markOutClass, setMarkOutClass] = useState(null);
  const [markOutDate, setMarkOutDate] = useState(null);
  const [markOutSlotType, setMarkOutSlotType] = useState(null);

  // Live change confirmation state
  const [pendingLiveChange, setPendingLiveChange] = useState(null);

  // Team event state
  const [teamEvents, setTeamEvents] = useState([]);
  const [teamEventModalOpen, setTeamEventModalOpen] = useState(false);
  const [teamEventDetailOpen, setTeamEventDetailOpen] = useState(null); // event object
  const [attendanceModalOpen, setAttendanceModalOpen] = useState(null); // event object
  const [editingTeamEvent, setEditingTeamEvent] = useState(null);

  // Fetch team events when week changes
  useEffect(() => {
    async function fetchTeamEvents() {
      const startDate = formatDateKey(weekStart);
      const end = new Date(weekStart);
      end.setDate(end.getDate() + 6);
      const endDate = formatDateKey(end);

      try {
        const res = await fetch(`/api/admin/team-events?start=${startDate}&end=${endDate}`);
        if (res.ok) {
          const events = await res.json();
          setTeamEvents(events);
        }
      } catch (err) {
        console.error("Failed to fetch team events:", err);
      }
    }
    fetchTeamEvents();
  }, [weekStart]);

  // Close popover when clicking outside
  useEffect(() => {
    if (!pickerOpen || isMobile) return;

    const handleClickOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setPickerOpen(null);
        setPickerSearch("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [pickerOpen, isMobile]);

  // Get all assigned instructor IDs (for filtering available instructors)
  const assignedInstructorIds = useMemo(() => {
    const ids = new Set();
    (data.districts || []).forEach((district) => {
      district.schools?.forEach((school) => {
        school.classes?.forEach((cls) => {
          cls.assignments?.forEach((a) => {
            if (a.profile?.id) ids.add(a.profile.id);
          });
        });
      });
    });
    return ids;
  }, [data]);

  // Get available instructors (not already assigned)
  const availableInstructors = useMemo(() => {
    return data.instructors.filter((i) => !assignedInstructorIds.has(i.id));
  }, [data.instructors, assignedInstructorIds]);

  // Get district info for an instructor
  const getInstructorDistrict = useCallback((instructor) => {
    const districtIds = instructor.district_ids || [];
    if (districtIds.length === 0) return null;
    return (data.districts || []).find((d) => districtIds.includes(d.id));
  }, [data.districts]);

  // Week navigation
  const goToPrevWeek = () => {
    const newStart = new Date(weekStart);
    newStart.setDate(newStart.getDate() - 7);
    setWeekStart(newStart);
  };

  const goToNextWeek = () => {
    const newStart = new Date(weekStart);
    newStart.setDate(newStart.getDate() + 7);
    setWeekStart(newStart);
  };

  // Open picker (click on slot) - Note: currently unused, slot menu is used instead
  const _openPicker = (classId, slotType, event) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    setPickerOpen({ classId, slotType, anchorRect: rect });
    setPickerSearch("");
  };

  // Close picker
  const closePicker = () => {
    setPickerOpen(null);
    setPickerSearch("");
  };

  // Assign instructor
  const handleAssign = async (instructor, confirmedLive = false) => {
    if (!pickerOpen || loading) return;
    setLoading(true);
    try {
      const result = await assignInstructorAction(
        pickerOpen.classId,
        instructor.id,
        pickerOpen.slotType,
        null,
        confirmedLive
      );

      // Check if we need confirmation (class has already started)
      if (result?.error === "CLASS_ALREADY_STARTED") {
        setPendingLiveChange({
          instructor,
          classId: pickerOpen.classId,
          slotType: pickerOpen.slotType,
          message: result.message || "This class has already started. The instructor will see this change immediately.",
        });
        setLoading(false);
        return;
      }

      if (result?.error) {
        console.error("Failed to assign:", result.error);
        setLoading(false);
        closePicker();
        return;
      }

      // Show toast for draft assignments
      if (result?.isDraft) {
        const name = instructor.full_name?.split(" ")[0] || "Instructor";
        showToast({
          message: `${name} added to the draft. Not sent yet.`,
          type: "info",
        });
      }

      await refreshData();
    } catch (err) {
      console.error("Failed to assign:", err);
    } finally {
      setLoading(false);
      closePicker();
    }
  };

  // Handle confirmed live change
  const handleConfirmLiveChange = async () => {
    if (!pendingLiveChange) return;
    setLoading(true);
    try {
      const result = await assignInstructorAction(
        pendingLiveChange.classId,
        pendingLiveChange.instructor.id,
        pendingLiveChange.slotType,
        null,
        true // confirmedLive
      );
      if (!result?.error) {
        await refreshData();
      }
    } catch (err) {
      console.error("Failed to assign:", err);
    } finally {
      setLoading(false);
      setPendingLiveChange(null);
      closePicker();
    }
  };

  // Open slot menu
  const openSlotMenu = (cls, slotType, slotState, date, event) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    setSlotMenuOpen({ cls, slotType, slotState, date, anchorRect: rect });
  };

  // Close slot menu
  const closeSlotMenu = () => {
    setSlotMenuOpen(null);
  };

  // Handle slot menu actions
  const handleMarkOut = (cls, slotType, date, instructor) => {
    closeSlotMenu();
    setMarkOutMode("one_day");
    setMarkOutInstructor(instructor);
    setMarkOutClass(cls);
    setMarkOutDate(date);
    setMarkOutSlotType(slotType);
    setMarkOutOpen(true);
  };

  const handleOpenMarkOutModal = (mode = "several_days") => {
    setMarkOutMode(mode);
    setMarkOutInstructor(null);
    setMarkOutClass(null);
    setMarkOutDate(null);
    setMarkOutSlotType(null);
    setMarkOutOpen(true);
  };

  const handleCloseMarkOutModal = () => {
    setMarkOutOpen(false);
    setMarkOutInstructor(null);
    setMarkOutClass(null);
    setMarkOutDate(null);
    setMarkOutSlotType(null);
  };

  // Filter holidays to those applicable to a specific school
  // Includes: global holidays, district holidays, and school-specific holidays
  const getHolidaysForSchool = (districtId, schoolId) => {
    return (data.holidays || []).filter(h => {
      // Global holiday (applies to all)
      if (h.district_id === null && h.school_id === null) return true;
      // District-specific holiday (applies to all schools in district)
      if (h.district_id === districtId && h.school_id === null) return true;
      // School-specific holiday
      if (h.school_id === schoolId) return true;
      return false;
    });
  };

  // Check if a class should appear on a specific date
  const isClassActiveOnDate = (cls, dateStr, districtId, schoolId) => {
    if (!cls.start_date) return true;
    if (dateStr < cls.start_date) return false;
    // Check stored end_date
    if (cls.end_date && dateStr > cls.end_date) return false;

    const classProgram = cls.program || "wellness";
    const offDaysForProgram = (data.programOffDays || []).filter(
      od => od.program === classProgram
    );

    // Only apply holidays that are global, for this district, or for this school
    const applicableHolidays = getHolidaysForSchool(districtId, schoolId);

    // Check if any holiday affects this specific class (time-period-aware)
    const classPeriod = getTimePeriod(cls.time);
    const isHolidayDate = applicableHolidays.some(h => {
      if (h.date !== dateStr) return false;
      const holidayPeriod = h.time_period || 'all_day';
      return holidayPeriod === 'all_day' || holidayPeriod === classPeriod;
    });

    const isOffDay = offDaysForProgram.some(od => od.date === dateStr);
    if (isHolidayDate || isOffDay) return false;

    if (!cls.target_sessions) return true;

    const result = computeClassOccurrences({
      startDate: cls.start_date,
      days: cls.days,
      targetSessions: cls.target_sessions,
      holidays: applicableHolidays,
      programOffDays: offDaysForProgram,
      classTime: cls.time,
    });

    return result.occurrences.some(o => o.date === dateStr);
  };

  // Get classes for a specific day and date
  const getClassesForDay = (day, date = null) => {
    const classes = [];
    const dateStr = date ? formatDateKey(date) : null;

    (data.districts || []).forEach((district) => {
      district.schools?.forEach((school) => {
        school.classes?.forEach((cls) => {
          if (cls.days?.includes(day)) {
            if (dateStr && !isClassActiveOnDate(cls, dateStr, district.id, school.id)) {
              return;
            }
            classes.push({
              ...cls,
              school,
              district,
            });
          }
        });
      });
    });
    return classes;
  };

  // Get holidays for a specific date
  const getHolidaysForDate = (date) => {
    const dateKey = formatDateKey(date);
    return (data.holidays || []).filter((h) => h.date === dateKey);
  };

  // Calendar utilities
  const getDaysInMonth = (year, month) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (year, month) => {
    return new Date(year, month, 1).getDay();
  };

  const getDayName = (dayIndex) => {
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return names[dayIndex];
  };

  const getClassesForDate = (year, month, day) => {
    const date = new Date(year, month, day);
    const dayName = getDayName(date.getDay());
    if (!DAYS_WITH_SAT.includes(dayName)) return [];
    return getClassesForDay(dayName, date);
  };

  // Check if this week has any Saturday classes
  const hasSaturdayThisWeek = useMemo(() => {
    const saturdayDate = getDateForDay(weekStart, 5); // Saturday is index 5
    const satClasses = getClassesForDay("Sat", saturdayDate);
    return satClasses.length > 0;
  }, [weekStart, data]);

  // Get the days to show based on Saturday presence
  const daysToShow = hasSaturdayThisWeek ? DAYS_WITH_SAT : WEEKDAYS;

  // Get week date range for session changes
  const weekDateRange = useMemo(() => {
    const startDate = formatDateKey(weekStart);
    const endDate = formatDateKey(getDateForDay(weekStart, hasSaturdayThisWeek ? 5 : 4));
    return { startDate, endDate };
  }, [weekStart, hasSaturdayThisWeek]);

  // Compute week summary data
  const weekSummary = useMemo(() => {
    const sessionChanges = data.sessionChanges || [];
    let classCount = 0;
    const instructorIds = new Set();

    // Count classes and instructors for each day
    for (let i = 0; i < daysToShow.length; i++) {
      const day = daysToShow[i];
      const date = getDateForDay(weekStart, i);
      const classes = getClassesForDay(day, date);
      classCount += classes.length;

      classes.forEach(cls => {
        cls.assignments?.forEach(a => {
          if (a.profile?.id) instructorIds.add(a.profile.id);
        });
      });
    }

    // Get absences and needs-sub count
    const absences = getAbsencesInRange(sessionChanges, weekDateRange.startDate, weekDateRange.endDate);
    const needsSubCount = countNeedsSub(sessionChanges, weekDateRange.startDate, weekDateRange.endDate);

    return {
      classCount,
      instructorCount: instructorIds.size,
      absences,
      needsSubCount,
    };
  }, [weekStart, daysToShow, data, weekDateRange]);

  // Get initials from full name
  const getInitials = (fullName) => {
    if (!fullName) return "?";
    const parts = fullName.split(" ").filter(Boolean);
    if (parts.length >= 2) {
      return parts[0][0] + parts[parts.length - 1][0];
    }
    return parts[0]?.[0] || "?";
  };

  // Filter instructors by search
  const filteredInstructors = useMemo(() => {
    const search = pickerSearch.toLowerCase().trim();
    if (!search) return availableInstructors;
    return availableInstructors.filter((i) =>
      i.full_name.toLowerCase().includes(search)
    );
  }, [availableInstructors, pickerSearch]);

  // Render slot with session change awareness
  const renderSlotWithState = (cls, slotType, date, slotState) => {
    const isMenuOpen = slotMenuOpen?.cls?.id === cls.id &&
                       slotMenuOpen?.slotType === slotType &&
                       slotMenuOpen?.date === date;
    const { status, actualInstructor, absentInstructor, reason } = slotState;

    // Normal slot - regular instructor teaching
    if (status === SlotStatus.NORMAL && actualInstructor) {
      const avatarColor = getAvatarColor(actualInstructor.id);
      return (
        <div key={slotType} className={styles.slotWrapper}>
          <div
            className={`${styles.normalSlot} ${isMenuOpen ? styles.slotActive : ""}`}
            onClick={(e) => openSlotMenu(cls, slotType, slotState, date, e)}
          >
            <span className={styles.slotInitials} style={{ "--avatar-color": avatarColor }}>
              {getInitials(actualInstructor.full_name)}
            </span>
            <span className={styles.slotName}>{actualInstructor.full_name}</span>
            <span className={styles.slotMenuIcon}>&#x22ee;</span>
          </div>
        </div>
      );
    }

    // Sub slot - substitute teaching
    if (status === SlotStatus.SUB && actualInstructor) {
      const avatarColor = getAvatarColor(actualInstructor.id);
      return (
        <div key={slotType} className={styles.slotWrapper}>
          <div
            className={`${styles.subSlot} ${isMenuOpen ? styles.slotActive : ""}`}
            onClick={(e) => openSlotMenu(cls, slotType, slotState, date, e)}
          >
            <div className={styles.subSlotMain}>
              <span className={styles.slotInitials} style={{ "--avatar-color": avatarColor }}>
                {getInitials(actualInstructor.full_name)}
              </span>
              <span className={styles.slotName}>{actualInstructor.full_name}</span>
              <span className={styles.slotMenuIcon}>&#x22ee;</span>
            </div>
            <div className={styles.subSlotInfo}>
              Subbing for {absentInstructor?.full_name?.split(" ")[0] || "someone"}
              {reason && ` \u00b7 ${reason}`}
            </div>
          </div>
        </div>
      );
    }

    // Needs sub slot - someone is out, no sub yet
    if (status === SlotStatus.NEEDS_SUB) {
      return (
        <div key={slotType} className={styles.slotWrapper}>
          <div
            className={`${styles.needsSubSlot} ${isMenuOpen ? styles.slotActive : ""}`}
            onClick={(e) => openSlotMenu(cls, slotType, slotState, date, e)}
          >
            <div className={styles.needsSubMain}>
              {absentInstructor?.full_name?.split(" ")[0] || "Someone"} is out
            </div>
            <div className={styles.needsSubInfo}>
              {reason || "No reason"} \u00b7 no one teaching yet
            </div>
            <button className={styles.findSubBtn}>Find a sub</button>
          </div>
        </div>
      );
    }

    // One-time slot - temp assignment just for this day
    if (status === SlotStatus.ONE_TIME && actualInstructor) {
      const avatarColor = getAvatarColor(actualInstructor.id);
      return (
        <div key={slotType} className={styles.slotWrapper}>
          <div
            className={`${styles.oneTimeSlot} ${isMenuOpen ? styles.slotActive : ""}`}
            onClick={(e) => openSlotMenu(cls, slotType, slotState, date, e)}
          >
            <span className={styles.slotInitials} style={{ "--avatar-color": avatarColor }}>
              {getInitials(actualInstructor.full_name)}
            </span>
            <span className={styles.slotName}>{actualInstructor.full_name}</span>
            <span className={styles.slotMenuIcon}>&#x22ee;</span>
            <div className={styles.oneTimeLabel}>Just this day</div>
          </div>
        </div>
      );
    }

    // Empty slot - no one assigned
    return (
      <div key={slotType} className={styles.slotWrapper}>
        <div
          className={`${styles.emptySlot} ${isMenuOpen ? styles.slotActive : ""}`}
          onClick={(e) => openSlotMenu(cls, slotType, slotState, date, e)}
        >
          <span className={styles.emptyPlus}>+</span>
          <span className={styles.emptyLabel}>Add instructor</span>
        </div>
      </div>
    );
  };

  // Render grid class card (for Week view columns) with session state awareness
  const renderGridClassCard = (cls, date) => {
    const program = cls.program || "wellness";
    const cardColor = programColor(program);
    const dateStr = formatDateKey(date);

    // Get the weekday abbreviation for this date
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const dayAbbrev = dayNames[date.getDay()];

    // Get the correct time for this specific day
    const displayTime = getTimeForDay(cls, dayAbbrev) || cls.time;
    const timesVary = classTimesVary(cls);

    // Get slot states for this class on this date
    const sessionChanges = data.sessionChanges || [];
    const slotStates = getClassSessionStaff(cls, sessionChanges, dateStr);

    // Check if any slot needs a sub
    const slots = slotsForClass(cls);
    const needsSub = slots.some(slot => slotStates[slot]?.status === SlotStatus.NEEDS_SUB);

    return (
      <div
        key={`${cls.id}-${dateStr}`}
        className={`${styles.gridCard} ${cls.is_review_day ? styles.reviewDay : ""} ${needsSub ? styles.needsSubCard : ""}`}
        style={{ "--card-accent": cls.is_review_day ? "var(--teal)" : cardColor }}
      >
        <div className={styles.gridCardHeader}>
          <span className={styles.gridCardTime}>{displayTime}</span>
          <span
            className={styles.programBadge}
            style={{ background: cardColor }}
          >
            {program}
          </span>
          {timesVary && (
            <span className={styles.timesVaryBadge} title="Times vary by day">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </span>
          )}
        </div>
        <div className={styles.gridCardSchool}>{cls.school?.name}</div>
        <div className={styles.gridCardDistrict}>
          <span className={styles.districtDot} style={{ background: cls.district?.color }} />
          <span>{cls.district?.name}</span>
        </div>
        {cls.is_review_day && (
          <span className={styles.reviewPill}>Review Day</span>
        )}
        <div className={styles.gridCardSlots}>
          {slots.map(slot =>
            renderSlotWithState(cls, slot, dateStr, slotStates[slot])
          )}
        </div>
      </div>
    );
  };

  // Check if a date is in the past
  const isPastDate = (date) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const compareDate = new Date(date);
    compareDate.setHours(0, 0, 0, 0);
    return compareDate < today;
  };

  // Jump to this week
  const goToThisWeek = () => {
    setWeekStart(getWeekStart(new Date()));
  };

  // Render Week View - horizontal day grid with dynamic Saturday
  const renderWeekView = () => {
    return (
      <div className={styles.weekView}>
        {/* Week Summary Strip */}
        <WeekSummary
          classCount={weekSummary.classCount}
          instructorCount={weekSummary.instructorCount}
          absences={weekSummary.absences}
          needsSubCount={weekSummary.needsSubCount}
          onNeedsSubClick={() => {
            // Scroll to first needs-sub card
            const firstNeedsSub = document.querySelector(`.${styles.needsSubCard}`);
            if (firstNeedsSub) {
              firstNeedsSub.scrollIntoView({ behavior: "smooth", block: "center" });
            }
          }}
          teamEvents={teamEvents}
          onTeamEventClick={(event) => setTeamEventDetailOpen(event)}
        />

        {/* Day grid (5 or 6 columns) */}
        <div className={styles.weekGrid} style={{ "--day-count": daysToShow.length }}>
          {daysToShow.map((day, index) => {
            const date = getDateForDay(weekStart, index);
            const dateStr = formatDateKey(date);
            const dayClasses = getClassesForDay(day, date);
            const isTodayCol = isToday(date);
            const isPast = isPastDate(date);
            const dayHolidays = getHolidaysForDate(date);

            // Count needs-sub for this day
            const sessionChanges = data.sessionChanges || [];
            const dayNeedsSub = countNeedsSub(sessionChanges, dateStr, dateStr);

            // Get team events for this day
            const dayTeamEvents = teamEvents.filter((e) => e.event_date === dateStr);
            const hasClasses = dayClasses.length > 0 || dayTeamEvents.length > 0;

            return (
              <div
                key={day}
                className={`${styles.weekColumn} ${hasClasses ? styles.hasClasses : ""} ${dayHolidays.length > 0 ? styles.hasHoliday : ""} ${isPast ? styles.pastDay : ""}`}
              >
                <div className={styles.weekColumnHeader}>
                  <span className={styles.weekColumnDay}>{day.toUpperCase()}</span>
                  <span className={styles.weekColumnDate}>{date.getDate()}</span>
                  <div className={styles.headerPills}>
                    {isTodayCol && <span className={styles.todayPill}>Today</span>}
                    {dayNeedsSub > 0 && (
                      <span className={styles.needsSubPill}>Needs a sub</span>
                    )}
                  </div>
                </div>
                <div className={styles.weekColumnContent}>
                  {/* Show team events */}
                  {dayTeamEvents.map((event) => {
                    const typeColor = TEAM_EVENT_COLORS[event.type] || TEAM_EVENT_COLORS.meeting;
                    // Show public RSVP counts if available, otherwise show in-app RSVP counts
                    const hasPublicRsvp = event.public_rsvp && event.publicRsvpCounts;
                    const yesCount = event.people?.filter((p) => p.rsvp === "yes").length || 0;
                    const pendingCount = event.people?.filter((p) => !p.rsvp).length || 0;
                    return (
                      <button
                        key={event.id}
                        className={`${styles.teamEventCard} ${event.status === "cancelled" ? styles.cancelled : ""}`}
                        style={{ "--event-color": typeColor }}
                        onClick={() => setTeamEventDetailOpen(event)}
                      >
                        <div className={styles.teamEventHeader}>
                          <span className={styles.teamEventType}>{event.type}</span>
                          <span className={styles.teamEventTime}>
                            {event.start_time?.slice(0, 5)}
                          </span>
                        </div>
                        <div className={styles.teamEventTitle}>{event.title}</div>
                        <div className={styles.teamEventRsvp}>
                          {hasPublicRsvp ? (
                            <>
                              {event.publicRsvpCounts.coming} coming{event.publicRsvpCounts.total > event.publicRsvpCounts.coming && ` · ${event.publicRsvpCounts.total} people`}
                            </>
                          ) : (
                            <>
                              {yesCount} coming{pendingCount > 0 && ` · ${pendingCount} pending`}
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                  {/* Show holidays */}
                  {dayHolidays.length > 0 && (
                    <div className={styles.holidayBanner}>
                      {dayHolidays.map((h) => {
                        // Find school and district for display
                        let school = null;
                        let district = null;
                        if (h.school_id) {
                          for (const d of (data.districts || [])) {
                            const s = d.schools?.find((s) => s.id === h.school_id);
                            if (s) {
                              school = s;
                              district = d;
                              break;
                            }
                          }
                        } else if (h.district_id) {
                          district = (data.districts || []).find((d) => d.id === h.district_id);
                        }
                        return (
                          <div key={h.id} className={styles.holidayTag}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                              <line x1="16" y1="2" x2="16" y2="6" />
                              <line x1="8" y1="2" x2="8" y2="6" />
                              <line x1="3" y1="10" x2="21" y2="10" />
                            </svg>
                            <span className={styles.holidayTagName}>{h.name}</span>
                            {school ? (
                              <span className={styles.holidayTagDistrict}>
                                <span className={styles.districtDot} style={{ background: district?.color || "#888" }} />
                                {school.name}
                              </span>
                            ) : district ? (
                              <span className={styles.holidayTagDistrict}>
                                <span className={styles.districtDot} style={{ background: district.color }} />
                                {district.name}
                              </span>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {dayClasses.length === 0 && dayHolidays.length === 0 ? (
                    <div className={styles.emptyPlaceholder}>
                      <p>No classes</p>
                    </div>
                  ) : (
                    dayClasses.map((cls) => renderGridClassCard(cls, date))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Render Month View
  const renderMonthView = () => {
    const daysInMonth = getDaysInMonth(selectedYear, selectedMonth);
    const firstDay = getFirstDayOfMonth(selectedYear, selectedMonth);
    const weeks = [];
    let currentWeek = [];

    for (let i = 0; i < firstDay; i++) {
      currentWeek.push(null);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      currentWeek.push(day);
      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
    }

    while (currentWeek.length > 0 && currentWeek.length < 7) {
      currentWeek.push(null);
    }
    if (currentWeek.length > 0) {
      weeks.push(currentWeek);
    }

    // Get today for highlighting
    const today = new Date();
    const isTodayInMonth = today.getMonth() === selectedMonth && today.getFullYear() === selectedYear;
    const todayDate = today.getDate();

    // Get selected day's classes and holidays for detail panel
    const selectedClasses = selectedMonthDay
      ? getClassesForDate(selectedYear, selectedMonth, selectedMonthDay)
      : [];
    const selectedDayHolidays = selectedMonthDay
      ? getHolidaysForDate(new Date(selectedYear, selectedMonth, selectedMonthDay))
      : [];

    return (
      <div className={styles.monthView}>
        <div className={styles.monthNav}>
          <button
            className={styles.monthNavBtn}
            onClick={() => {
              if (selectedMonth === 0) {
                setSelectedMonth(11);
                setSelectedYear(selectedYear - 1);
              } else {
                setSelectedMonth(selectedMonth - 1);
              }
              setSelectedMonthDay(null);
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <h2 className={styles.monthTitle}>
            {MONTHS[selectedMonth]} {selectedYear}
          </h2>
          <button
            className={styles.monthNavBtn}
            onClick={() => {
              if (selectedMonth === 11) {
                setSelectedMonth(0);
                setSelectedYear(selectedYear + 1);
              } else {
                setSelectedMonth(selectedMonth + 1);
              }
              setSelectedMonthDay(null);
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>

        <div className={styles.monthContent}>
          {/* Calendar Grid */}
          <div className={styles.monthCalendarSide}>
            <div className={styles.calendarGrid}>
              <div className={styles.calendarHeader}>
                {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                  <div key={i} className={styles.calendarHeaderCell}>
                    {d}
                  </div>
                ))}
              </div>

              {weeks.map((week, weekIndex) => (
                <div key={weekIndex} className={styles.calendarWeek}>
                  {week.map((day, dayIndex) => {
                    if (!day) {
                      return <div key={dayIndex} className={styles.calendarCellEmpty} />;
                    }

                    const cellDate = new Date(selectedYear, selectedMonth, day);
                    const classes = getClassesForDate(selectedYear, selectedMonth, day);
                    const dayHolidays = getHolidaysForDate(cellDate);
                    const isSelected = selectedMonthDay === day;
                    const isTodayCell = isTodayInMonth && todayDate === day;

                    // Get unique programs for this day
                    const uniquePrograms = new Set();
                    classes.forEach((cls) => {
                      uniquePrograms.add(cls.program || "wellness");
                    });

                    // Determine day state (priority: holiday > multiple > single > empty)
                    let dayState = "empty";
                    if (dayHolidays.length > 0) {
                      dayState = "holiday";
                    } else if (uniquePrograms.size >= 2) {
                      dayState = "multiple";
                    } else if (uniquePrograms.size === 1) {
                      // Use "soccer" class for any sports program (soccer, softball, etc.)
                      const prog = [...uniquePrograms][0];
                      dayState = isSportsProgram(prog) ? "soccer" : "wellness";
                    }

                    // Get program colors for dots
                    const programDots = [];
                    const seenPrograms = new Set();
                    classes.forEach((cls) => {
                      const prog = cls.program || "wellness";
                      if (!seenPrograms.has(prog)) {
                        seenPrograms.add(prog);
                        programDots.push(programColor(prog));
                      }
                    });

                    return (
                      <div
                        key={dayIndex}
                        className={`${styles.calendarCell} ${styles[`dayState_${dayState}`]} ${isSelected ? styles.selected : ""} ${isTodayCell ? styles.today : ""}`}
                        onClick={() => setSelectedMonthDay(day)}
                      >
                        <span className={`${styles.dayNumber} ${dayState !== "empty" ? styles.dayNumberActive : ""}`}>{day}</span>
                        {(programDots.length > 0 || dayHolidays.length > 0) && (
                          <div className={styles.cellIndicators}>
                            {programDots.map((color, i) => (
                              <span
                                key={`prog-${i}`}
                                className={styles.programDot}
                                style={{ background: color }}
                              />
                            ))}
                            {dayHolidays.length > 0 && (
                              <span className={styles.holidayMarker} />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Legend */}
            <div className={styles.monthLegend}>
              <div className={styles.legendItem}>
                <span className={styles.legendSwatch} style={{ background: "rgba(62,143,160,0.5)" }} />
                <span>Wellness day</span>
              </div>
              <div className={styles.legendItem}>
                <span className={styles.legendSwatch} style={{ background: "rgba(31,63,145,0.5)" }} />
                <span>Soccer day</span>
              </div>
              <div className={styles.legendItem}>
                <span className={styles.legendSwatch} style={{ background: "rgba(180,91,199,0.5)" }} />
                <span>Multiple programs</span>
              </div>
              <div className={styles.legendItem}>
                <span className={styles.legendSwatch} style={{ background: "rgba(216,174,75,0.5)" }} />
                <span>Holiday</span>
              </div>
            </div>
          </div>

          {/* Detail Panel */}
          <div className={styles.monthDetailPanel}>
            {selectedMonthDay ? (
              <>
                <div className={styles.detailPanelHeader}>
                  <h3>
                    {MONTHS[selectedMonth]} {selectedMonthDay}, {selectedYear}
                  </h3>
                </div>
                <div className={styles.detailPanelContent}>
                  {/* Holidays */}
                  {selectedDayHolidays.length > 0 && (
                    <div className={styles.detailHolidays}>
                      {selectedDayHolidays.map((h) => {
                        const district = h.district_id
                          ? (data.districts || []).find((d) => d.id === h.district_id)
                          : null;
                        return (
                          <div key={h.id} className={styles.detailHolidayItem}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                              <line x1="16" y1="2" x2="16" y2="6" />
                              <line x1="8" y1="2" x2="8" y2="6" />
                              <line x1="3" y1="10" x2="21" y2="10" />
                            </svg>
                            <span className={styles.detailHolidayName}>{h.name}</span>
                            {district && (
                              <span className={styles.detailHolidayDistrict}>
                                <span className={styles.districtDot} style={{ background: district.color }} />
                                {district.name}
                              </span>
                            )}
                            {!district && (
                              <span className={styles.detailHolidayGlobal}>All districts</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Classes */}
                  {selectedClasses.length > 0 ? (
                    <div className={styles.detailClasses}>
                      {selectedClasses.map((cls) => {
                        // Get the day abbreviation for the selected day
                        const selectedDate = new Date(selectedYear, selectedMonth, selectedMonthDay);
                        const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
                        const dayAbbrev = dayNames[selectedDate.getDay()];
                        const displayTime = getTimeForDay(cls, dayAbbrev) || cls.time;
                        const timesVary = classTimesVary(cls);

                        return (
                          <div key={cls.id} className={styles.detailClassCard}>
                            <div className={styles.detailClassHeader}>
                              <span
                                className={styles.detailProgramBadge}
                                style={{ background: programColor(cls.program) }}
                              >
                                {cls.program || "wellness"}
                              </span>
                              <span className={styles.detailClassTime}>
                                {displayTime}
                                {timesVary && (
                                  <span className={styles.timesVaryIcon} title="Times vary by day">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="12" height="12">
                                      <circle cx="12" cy="12" r="10" />
                                      <polyline points="12 6 12 12 16 14" />
                                    </svg>
                                  </span>
                                )}
                              </span>
                            </div>
                            <div className={styles.detailClassSchool}>{cls.school?.name}</div>
                            <div className={styles.detailClassDistrict}>
                              <span className={styles.districtDot} style={{ background: cls.district?.color }} />
                              <span>{cls.district?.name}</span>
                            </div>
                            {cls.assignments && cls.assignments.length > 0 && (
                              <div className={styles.detailClassInstructors}>
                                {cls.assignments.map((a) => (
                                  <span key={a.id} className={styles.detailInstructorChip}>
                                    {a.profile?.full_name}
                                  </span>
                                ))}
                              </div>
                            )}
                            {(!cls.assignments || cls.assignments.length === 0) && (
                              <div className={styles.detailNoInstructors}>No instructors assigned</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : selectedDayHolidays.length === 0 ? (
                    <div className={styles.detailEmpty}>
                      <p>No classes scheduled</p>
                    </div>
                  ) : null}
                </div>
              </>
            ) : (
              <div className={styles.detailPanelEmpty}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <p>Select a day to view details</p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Render instructor picker popover (desktop) or use bottom sheet (mobile)
  const renderPickerPopover = () => {
    if (!pickerOpen) return null;

    // On mobile, we use BottomSheet instead
    if (isMobile) return null;

    const { anchorRect } = pickerOpen;
    const popoverStyle = {
      position: "fixed",
      top: anchorRect.bottom + 8,
      left: anchorRect.left,
      minWidth: Math.max(280, anchorRect.width),
    };

    // Adjust if popover would go off-screen
    if (anchorRect.left + 280 > window.innerWidth) {
      popoverStyle.left = window.innerWidth - 290;
    }
    if (anchorRect.bottom + 300 > window.innerHeight) {
      popoverStyle.top = anchorRect.top - 308;
    }

    return (
      <div className={styles.pickerPopover} style={popoverStyle} ref={popoverRef}>
        <div className={styles.pickerSearch}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            placeholder="Search instructors..."
            value={pickerSearch}
            onChange={(e) => setPickerSearch(e.target.value)}
            autoFocus
          />
        </div>
        <div className={styles.pickerList}>
          {filteredInstructors.length === 0 ? (
            <div className={styles.pickerEmpty}>No available instructors</div>
          ) : (
            filteredInstructors.map((instructor) => {
              const district = getInstructorDistrict(instructor);
              return (
                <button
                  key={instructor.id}
                  className={styles.pickerRow}
                  onClick={() => handleAssign(instructor)}
                  disabled={loading}
                >
                  <div
                    className={styles.pickerAvatar}
                    style={{ background: instructor.color || "#3E8FA0" }}
                  >
                    {instructor.full_name?.charAt(0) || "?"}
                  </div>
                  <span className={styles.pickerName}>{instructor.full_name}</span>
                  {district && (
                    <span className={styles.pickerDistrict}>{district.name}</span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <h1>Schedule Board</h1>
          {view === "week" && (
            <div className={styles.weekNav}>
              <button className={styles.weekNavBtn} onClick={goToPrevWeek}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>
              <span className={styles.weekNavLabel}>{formatWeekRange(weekStart, hasSaturdayThisWeek)}</span>
              <button className={styles.weekNavBtn} onClick={goToNextWeek}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
              <button className={styles.thisWeekBtn} onClick={goToThisWeek}>
                This week
              </button>
            </div>
          )}
        </div>
        <div className={styles.headerRight}>
          <div className={styles.viewToggle}>
            {["week", "month"].map((v) => (
              <button
                key={v}
                className={`${styles.viewBtn} ${view === v ? styles.active : ""}`}
                onClick={() => setView(v)}
              >
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
          <button
            className={styles.markOutBtn}
            onClick={() => handleOpenMarkOutModal("several_days")}
          >
            Mark someone out
          </button>
          <button
            className={styles.markOutBtn}
            onClick={() => setTeamEventModalOpen(true)}
          >
            + Team event
          </button>
          <button className={styles.addClassBtn} onClick={() => setAddClassOpen(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Add Class
          </button>
        </div>
      </div>

      {/* Main content based on view */}
      {view === "week" && renderWeekView()}
      {view === "month" && renderMonthView()}

      {/* Desktop popover for click-to-assign */}
      {renderPickerPopover()}

      {/* Mobile bottom sheet for click-to-assign */}
      <BottomSheet
        open={isMobile && pickerOpen !== null}
        onClose={closePicker}
        title="Select Instructor"
      >
        <div className={styles.mobilePickerContent}>
          <div className={styles.mobilePickerSearch}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              placeholder="Search instructors..."
              value={pickerSearch}
              onChange={(e) => setPickerSearch(e.target.value)}
            />
          </div>
          <div className={styles.mobilePickerList}>
            {filteredInstructors.length === 0 ? (
              <div className={styles.pickerEmpty}>No available instructors</div>
            ) : (
              filteredInstructors.map((instructor) => {
                const district = getInstructorDistrict(instructor);
                return (
                  <button
                    key={instructor.id}
                    className={styles.mobilePickerRow}
                    onClick={() => handleAssign(instructor)}
                    disabled={loading}
                  >
                    <div
                      className={styles.pickerAvatar}
                      style={{ background: instructor.color || "#3E8FA0" }}
                    >
                      {instructor.full_name?.charAt(0) || "?"}
                    </div>
                    <div className={styles.mobilePickerInfo}>
                      <span className={styles.mobilePickerName}>{instructor.full_name}</span>
                      {district && (
                        <span className={styles.mobilePickerDistrict}>{district.name}</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </BottomSheet>

      {/* Add Class modal */}
      <ClassFormModal
        open={addClassOpen}
        onClose={() => setAddClassOpen(false)}
        mode="add"
        districts={data.districts || []}
        holidays={data.holidays || []}
        programOffDays={data.programOffDays || []}
        instructors={data.instructors || []}
        onSave={refreshData}
      />

      {/* Slot Menu popover */}
      <SlotMenu
        open={slotMenuOpen !== null}
        anchorRect={slotMenuOpen?.anchorRect}
        cls={slotMenuOpen?.cls}
        slotType={slotMenuOpen?.slotType}
        slotState={slotMenuOpen?.slotState}
        date={slotMenuOpen?.date}
        isMobile={isMobile}
        instructors={data.instructors || []}
        onClose={closeSlotMenu}
        onMarkOut={(cls, slotType, date, instructor) => handleMarkOut(cls, slotType, date, instructor)}
        onRefresh={refreshData}
      />

      {/* Mark Out modal */}
      <MarkOutModal
        open={markOutOpen}
        mode={markOutMode}
        instructor={markOutInstructor}
        cls={markOutClass}
        date={markOutDate}
        slotType={markOutSlotType}
        data={data}
        onClose={handleCloseMarkOutModal}
        onSave={async () => {
          await refreshData();
          handleCloseMarkOutModal();
        }}
      />

      {/* Team Event Create/Edit Modal */}
      <TeamEventModal
        open={teamEventModalOpen || editingTeamEvent !== null}
        onClose={() => {
          setTeamEventModalOpen(false);
          setEditingTeamEvent(null);
        }}
        event={editingTeamEvent}
        instructors={data.instructors}
        onSave={async () => {
          // Refetch team events
          const startDate = formatDateKey(weekStart);
          const end = new Date(weekStart);
          end.setDate(end.getDate() + 6);
          const endDate = formatDateKey(end);
          try {
            const res = await fetch(`/api/admin/team-events?start=${startDate}&end=${endDate}`);
            if (res.ok) {
              const events = await res.json();
              setTeamEvents(events);
            }
          } catch (err) {
            console.error("Failed to refresh team events:", err);
          }
        }}
      />

      {/* Team Event Detail Modal */}
      <TeamEventDetail
        open={teamEventDetailOpen !== null}
        onClose={() => setTeamEventDetailOpen(null)}
        event={teamEventDetailOpen}
        onEdit={(event) => {
          setTeamEventDetailOpen(null);
          setEditingTeamEvent(event);
        }}
        onMarkAttendance={(event) => {
          setTeamEventDetailOpen(null);
          setAttendanceModalOpen(event);
        }}
        onRefresh={async () => {
          const startDate = formatDateKey(weekStart);
          const end = new Date(weekStart);
          end.setDate(end.getDate() + 6);
          const endDate = formatDateKey(end);
          try {
            const res = await fetch(`/api/admin/team-events?start=${startDate}&end=${endDate}`);
            if (res.ok) {
              const events = await res.json();
              setTeamEvents(events);
            }
          } catch (err) {
            console.error("Failed to refresh team events:", err);
          }
        }}
      />

      {/* Attendance Modal */}
      <AttendanceModal
        open={attendanceModalOpen !== null}
        onClose={() => setAttendanceModalOpen(null)}
        event={attendanceModalOpen}
        onSave={async () => {
          const startDate = formatDateKey(weekStart);
          const end = new Date(weekStart);
          end.setDate(end.getDate() + 6);
          const endDate = formatDateKey(end);
          try {
            const res = await fetch(`/api/admin/team-events?start=${startDate}&end=${endDate}`);
            if (res.ok) {
              const events = await res.json();
              setTeamEvents(events);
            }
          } catch (err) {
            console.error("Failed to refresh team events:", err);
          }
        }}
      />

      {/* Live Change Confirmation Modal */}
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
              <button className={styles.cancelBtn} onClick={() => setPendingLiveChange(null)}>
                Cancel
              </button>
              <button className={styles.confirmBtn} onClick={handleConfirmLiveChange} disabled={loading}>
                {loading ? "Saving..." : "Yes, make this change"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
