import { getInstructorsList } from "@/lib/instructors/queries";
import { getAllAvailability } from "@/lib/availability/queries";
import { getScheduleData } from "@/lib/schedule/queries";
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

  const [instructors, districtsResult, availabilityData, scheduleData] = await Promise.all([
    getInstructorsList(),
    supabase.from("districts").select("id, name, color").order("name"),
    getAllAvailability(),
    getScheduleData(),
  ]);

  const districts = districtsResult?.data || [];

  // Build availability map
  const availabilityMap = {};
  for (const record of availabilityData) {
    availabilityMap[record.profile_id] = record;
  }

  // Build assignment counts (classes per week)
  const assignmentCounts = {};
  for (const district of scheduleData.districts || []) {
    for (const school of district.schools || []) {
      for (const cls of school.classes || []) {
        for (const assignment of cls.assignments || []) {
          const profileId = assignment.profile?.id;
          if (profileId) {
            const days = cls.days?.length || 1;
            assignmentCounts[profileId] = (assignmentCounts[profileId] || 0) + days;
          }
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

      {instructors.length > 0 ? (
        <InstructorsList
          instructors={instructors}
          districts={districts}
          availabilityMap={availabilityMap}
          assignmentCounts={assignmentCounts}
          initialView={view}
        />
      ) : (
        <div className={styles.emptyCard}>
          <p>No instructors yet. Send an invite to get started.</p>
          <a href="/admin/dashboard" className={styles.link}>
            Go to Invite Codes
          </a>
        </div>
      )}
    </div>
  );
}
