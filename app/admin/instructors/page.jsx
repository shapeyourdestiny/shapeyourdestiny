import { getInstructorsList, getInviteHistory } from "@/lib/instructors/queries";
import { getAllAvailability } from "@/lib/availability/queries";
import { getScheduleData } from "@/lib/schedule/queries";
import { getDraftsAction } from "@/lib/schedule/actions";
import { getClassProgress } from "@/lib/schedule/sessions";
import { createClient } from "@/lib/supabase/server";
import styles from "./page.module.css";
import InstructorsList from "./InstructorsList";

/**
 * Format a date as YYYY-MM-DD in America/Los_Angeles timezone
 */
function formatDateLA(date) {
  const la = new Date(date.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const y = la.getFullYear();
  const m = String(la.getMonth() + 1).padStart(2, "0");
  const d = String(la.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Instructors | Admin | Shape Your Destiny",
};

export default async function AdminInstructorsPage({ searchParams }) {
  const supabase = await createClient();
  const params = await searchParams;

  const [instructors, districtsResult, availabilityData, scheduleData, inviteData, draftsResult] = await Promise.all([
    getInstructorsList(),
    supabase.from("districts").select("id, name, color").order("name"),
    getAllAvailability(),
    getScheduleData(),
    getInviteHistory(),
    getDraftsAction(),
  ]);

  const districts = districtsResult?.data || [];
  const { invites: inviteHistory, counts: inviteCounts } = inviteData;
  const drafts = draftsResult?.drafts || [];

  // Build availability map
  const availabilityMap = {};
  for (const record of availabilityData) {
    availabilityMap[record.profile_id] = record;
  }

  // Build flattened classes and classes needing instructors
  // Filter out classes that have ended (computed server-side for accuracy)
  const allClasses = [];
  const classesNeedingInstructors = [];
  const today = formatDateLA(new Date());

  // Build assignment counts (classes per week) - only for active classes
  const assignmentCounts = {};

  for (const district of scheduleData.districts || []) {
    for (const school of district.schools || []) {
      for (const cls of school.classes || []) {
        // Compute accurate end date using the same logic as Programs page
        let computedEndDate = cls.end_date || null;
        let isEnded = false;

        if (cls.start_date && cls.days?.length > 0) {
          try {
            const classData = {
              startDate: cls.start_date,
              days: cls.days,
              time: cls.time,
              dayTimes: cls.day_times,
              targetSessions: cls.target_sessions,
              program: cls.program || "wellness",
              districtId: district.id,
              schoolId: school.id,
            };
            const progress = await getClassProgress(classData);

            // Use stored end_date if available, otherwise use computed
            if (!cls.end_date && progress.endDate) {
              computedEndDate = progress.endDate;
            }

            // Check if class has ended
            if (computedEndDate && computedEndDate < today) {
              isEnded = true;
            }
          } catch (e) {
            // If computation fails, use heuristics
            console.error("Error computing progress for class:", cls.id, e);
          }
        }

        // Skip ended classes - they shouldn't appear in scheduling board
        if (isEnded) {
          continue;
        }

        // Build flattened class with context and computed end date
        const flatClass = {
          ...cls,
          districtId: district.id,
          districtName: district.name,
          schoolName: school.name,
          computedEndDate, // Include computed end date for client-side filtering
        };
        allClasses.push(flatClass);

        // Count assignments (only for active classes)
        for (const assignment of cls.assignments || []) {
          const profileId = assignment.profile?.id;
          if (profileId) {
            const days = cls.days?.length || 1;
            assignmentCounts[profileId] = (assignmentCounts[profileId] || 0) + days;
          }
        }

        // Check if needs instructor
        const hasInstructor1 = cls.assignments?.some(
          (a) => a.slotType === "instructor_1" && a.profile?.id
        );

        if (!hasInstructor1) {
          classesNeedingInstructors.push({
            ...flatClass,
            slotType: "instructor_1",
          });
        }
      }
    }
  }

  // Get view from URL params
  const view = params?.view || "list";

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1>Instructors</h1>
        <p>Every instructor across every district.</p>
      </div>

      <InstructorsList
        instructors={instructors}
        districts={districts}
        availabilityMap={availabilityMap}
        assignmentCounts={assignmentCounts}
        initialView={view}
        inviteHistory={inviteHistory}
        inviteCounts={inviteCounts}
        classesNeedingInstructors={classesNeedingInstructors}
        allClasses={allClasses}
        drafts={drafts}
      />
    </div>
  );
}
