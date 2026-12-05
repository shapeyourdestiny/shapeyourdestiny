import { getInstructorsList, getInviteHistory } from "@/lib/instructors/queries";
import { getAllAvailability } from "@/lib/availability/queries";
import { getScheduleData } from "@/lib/schedule/queries";
import { getDraftsAction } from "@/lib/schedule/actions";
import { createClient } from "@/lib/supabase/server";
import styles from "./page.module.css";
import InstructorsList from "./InstructorsList";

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
  const allClasses = [];
  const classesNeedingInstructors = [];

  // Build assignment counts (classes per week)
  const assignmentCounts = {};

  for (const district of scheduleData.districts || []) {
    for (const school of district.schools || []) {
      for (const cls of school.classes || []) {
        // Build flattened class with context
        const flatClass = {
          ...cls,
          districtId: district.id,
          districtName: district.name,
          schoolName: school.name,
        };
        allClasses.push(flatClass);

        // Count assignments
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
