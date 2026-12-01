"use client";

import { useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import styles from "./page.module.css";
import InstructorPicker from "@/components/InstructorPicker";
import { fitsClass } from "@/lib/availability/match";
import { checkConflicts } from "@/lib/availability/conflicts";
import { calculateWeeklyLoad } from "@/lib/availability/load";
import { assignInstructorAction } from "@/lib/schedule/actions";
import {
  sendAvailabilityReminderAction,
  sendBulkAvailabilityReminderAction,
} from "@/lib/availability/actions";

export default function AssignPageClient({ scheduleData, availabilityMap }) {
  const router = useRouter();
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [filter, setFilter] = useState("needs"); // 'needs' or 'all'
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  // Flatten classes from schedule data
  const allClasses = useMemo(() => {
    const classes = [];
    for (const district of scheduleData.districts || []) {
      for (const school of district.schools || []) {
        for (const cls of school.classes || []) {
          classes.push({
            ...cls,
            schools: school,
            districtName: district.name,
          });
        }
      }
    }
    return classes;
  }, [scheduleData]);

  // Build assignment map by instructor
  const assignmentsByInstructor = useMemo(() => {
    const map = {};
    for (const cls of allClasses) {
      for (const assignment of cls.assignments || []) {
        const profileId = assignment.profile?.id;
        if (!profileId) continue;

        if (!map[profileId]) {
          map[profileId] = [];
        }
        map[profileId].push({
          classId: cls.id,
          days: cls.days,
          time: cls.time,
          end_time: cls.end_time,
          day_times: cls.day_times,
          schoolName: cls.schools?.name,
          slotType: assignment.slotType,
        });
      }
    }
    return map;
  }, [allClasses]);

  // Filter classes
  const filteredClasses = useMemo(() => {
    let result = allClasses;

    // Apply needs filter
    if (filter === "needs") {
      result = result.filter((cls) => {
        const instructor1 = cls.assignments?.find((a) => a.slotType === "instructor_1");
        return !instructor1; // Needs at least instructor 1
      });
    }

    // Apply search
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (cls) =>
          cls.schools?.name?.toLowerCase().includes(query) ||
          cls.districtName?.toLowerCase().includes(query)
      );
    }

    return result;
  }, [allClasses, filter, searchQuery]);

  // Get selected class
  const selectedClass = useMemo(() => {
    if (!selectedClassId) return null;
    return allClasses.find((c) => c.id === selectedClassId);
  }, [selectedClassId, allClasses]);

  // Build instructors with fit info for selected class
  const instructorsWithFit = useMemo(() => {
    if (!selectedClass) return [];

    return (scheduleData.instructors || []).map((instructor) => {
      const availability = availabilityMap[instructor.id] || null;
      const assignments = assignmentsByInstructor[instructor.id] || [];
      const currentLoad = calculateWeeklyLoad(assignments);

      // Check fit
      const fitResult = fitsClass(availability, selectedClass);

      // Check conflicts
      const conflictResult = checkConflicts(instructor.id, selectedClass, assignments);

      // Check if already assigned to this class
      const isAssigned = selectedClass.assignments?.some(
        (a) => a.profile?.id === instructor.id
      );

      return {
        ...instructor,
        availability,
        assignments,
        currentLoad,
        maxClassesPerWeek: availability?.max_classes_per_week,
        fitStatus: fitResult.status,
        fitDays: fitResult.fitDays,
        missDays: fitResult.missDays,
        fitMessage: fitResult.message,
        hasConflict: conflictResult.hasConflict,
        conflicts: conflictResult.conflicts,
        isAssigned,
      };
    });
  }, [selectedClass, scheduleData.instructors, availabilityMap, assignmentsByInstructor]);

  const showToast = useCallback((message) => {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const handleAssign = async (profileId, slotType) => {
    if (!selectedClassId) return;

    setLoading(true);
    try {
      await assignInstructorAction(selectedClassId, profileId, slotType);
      showToast("Coach assigned");
      router.refresh();
    } catch (err) {
      console.error("Failed to assign:", err);
      showToast("Failed to assign coach");
    } finally {
      setLoading(false);
    }
  };

  const handleRemind = async (profileId) => {
    setLoading(true);
    try {
      const result = await sendAvailabilityReminderAction(profileId);
      if (result.rateLimited) {
        showToast("Reminder already sent recently");
      } else if (result.success) {
        showToast("Reminder sent");
      } else {
        showToast(result.error || "Failed to send reminder");
      }
    } catch (err) {
      console.error("Failed to send reminder:", err);
      showToast("Failed to send reminder");
    } finally {
      setLoading(false);
    }
  };

  const handleBulkRemind = async () => {
    if (!confirm("Send a reminder to all instructors to update their availability?")) {
      return;
    }

    setLoading(true);
    try {
      const result = await sendBulkAvailabilityReminderAction();
      if (result.success) {
        showToast(`Reminder sent to ${result.sent} instructors`);
      } else {
        showToast(result.error || "Failed to send reminders");
      }
    } catch (err) {
      console.error("Failed to send bulk reminder:", err);
      showToast("Failed to send reminders");
    } finally {
      setLoading(false);
    }
  };

  const getSlotTypeForClass = (cls) => {
    const hasInstructor1 = cls.assignments?.some((a) => a.slotType === "instructor_1");
    return hasInstructor1 ? "instructor_2" : "instructor_1";
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <h1 className={styles.title}>Assign Coaches</h1>
          <div className={styles.tabs}>
            <button
              className={`${styles.tab} ${filter === "needs" ? styles.active : ""}`}
              onClick={() => setFilter("needs")}
            >
              Needs coaches
            </button>
            <button
              className={`${styles.tab} ${filter === "all" ? styles.active : ""}`}
              onClick={() => setFilter("all")}
            >
              All classes
            </button>
          </div>
        </div>

        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.bulkRemindBtn}
            onClick={handleBulkRemind}
            disabled={loading}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 17H2a3 3 0 003-3V9a7 7 0 0114 0v5a3 3 0 003 3zm-8.27 4a2 2 0 01-3.46 0" />
            </svg>
            Ask everyone to update
          </button>
        </div>
      </div>

      <div className={styles.content}>
        {/* Classes List */}
        <div className={styles.classesPanel}>
          <div className={styles.classesPanelHeader}>
            <input
              type="text"
              placeholder="Search schools..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={styles.searchInput}
            />
          </div>

          <div className={styles.classesList}>
            {filteredClasses.length === 0 ? (
              <div className={styles.emptyClasses}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M9 11l3 3L22 4" />
                  <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" />
                </svg>
                <p>{filter === "needs" ? "All classes have coaches" : "No classes found"}</p>
                <span>
                  {filter === "needs" ? "Switch to 'All classes' to view" : "Try a different search"}
                </span>
              </div>
            ) : (
              filteredClasses.map((cls) => {
                const instructor1 = cls.assignments?.find((a) => a.slotType === "instructor_1");
                const instructor2 = cls.assignments?.find((a) => a.slotType === "instructor_2");

                return (
                  <button
                    key={cls.id}
                    type="button"
                    className={`${styles.classItem} ${
                      selectedClassId === cls.id ? styles.selected : ""
                    }`}
                    onClick={() => setSelectedClassId(cls.id)}
                  >
                    <div className={styles.classItemHeader}>
                      <span className={styles.classSchool}>{cls.schools?.name}</span>
                      <span
                        className={styles.classProgram}
                        data-program={cls.program}
                      >
                        {cls.program === "soccer" ? "Soccer" : "Wellness"}
                      </span>
                    </div>
                    <div className={styles.classTime}>
                      {cls.days?.join("/")} {cls.time}
                    </div>
                    <div className={styles.classAssignments}>
                      {instructor1 ? (
                        <span className={styles.assignmentPill}>
                          <span
                            className={styles.assignmentDot}
                            style={{ background: instructor1.profile?.color || "#1F3F91" }}
                          />
                          {instructor1.profile?.full_name?.split(" ")[0]}
                        </span>
                      ) : (
                        <span className={`${styles.assignmentPill} ${styles.empty}`}>
                          + Coach 1
                        </span>
                      )}
                      {instructor2 ? (
                        <span className={styles.assignmentPill}>
                          <span
                            className={styles.assignmentDot}
                            style={{ background: instructor2.profile?.color || "#1F3F91" }}
                          />
                          {instructor2.profile?.full_name?.split(" ")[0]}
                        </span>
                      ) : instructor1 ? (
                        <span className={`${styles.assignmentPill} ${styles.empty}`}>
                          + Coach 2
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Instructor Picker */}
        <div className={styles.pickerPanel}>
          {selectedClass ? (
            <div className={styles.pickerContainer}>
              <InstructorPicker
                instructors={instructorsWithFit}
                classRow={selectedClass}
                onAssign={handleAssign}
                onRemind={handleRemind}
                onClose={() => setSelectedClassId(null)}
                slotType={getSlotTypeForClass(selectedClass)}
                loading={loading}
              />
            </div>
          ) : (
            <div className={styles.pickerPlaceholder}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 00-3-3.87" />
                <path d="M16 3.13a4 4 0 010 7.75" />
              </svg>
              <p>Select a class to assign coaches</p>
            </div>
          )}
        </div>
      </div>

      {/* Toast */}
      {toast && <div className={styles.toast}>{toast}</div>}
    </div>
  );
}
