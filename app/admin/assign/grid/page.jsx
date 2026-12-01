import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import { getAllAvailability } from "@/lib/availability/queries";
import { getScheduleData } from "@/lib/schedule/queries";
import AvailabilityGridClient from "./AvailabilityGridClient";

export const metadata = {
  title: "Availability Grid | Admin | Shape Your Destiny",
};

export default async function AvailabilityGridPage() {
  const supabase = await createClient();

  // Check admin role
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/instructor-login");
  }

  const adminClient = createAdminClient();
  const { data: profile } = await adminClient
    .from("profiles")
    .select("role")
    .or(`user_id.eq.${user.id},id.eq.${user.id}`)
    .maybeSingle();

  if (!profile || profile.role !== "admin") {
    redirect("/instructor/dashboard");
  }

  // Fetch all data
  const [availabilityData, scheduleData] = await Promise.all([
    getAllAvailability(),
    getScheduleData(),
  ]);

  // Get all instructors from schedule data
  const instructors = scheduleData.instructors || [];

  // Build availability map
  const availabilityMap = {};
  for (const record of availabilityData) {
    availabilityMap[record.profile_id] = record;
  }

  // Build assignment counts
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

  return (
    <AvailabilityGridClient
      instructors={instructors}
      availabilityMap={availabilityMap}
      assignmentCounts={assignmentCounts}
    />
  );
}
