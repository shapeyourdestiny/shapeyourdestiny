import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import { getScheduleData } from "@/lib/schedule/queries";
import { getAllAvailability } from "@/lib/availability/queries";
import AssignPageClient from "./AssignPageClient";

export const metadata = {
  title: "Assign Coaches | Admin | Shape Your Destiny",
};

export default async function AdminAssignPage() {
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

  // Fetch schedule data and availability
  const [scheduleData, availabilityData] = await Promise.all([
    getScheduleData(),
    getAllAvailability(),
  ]);

  // Create availability map by profile_id
  const availabilityMap = {};
  for (const record of availabilityData) {
    availabilityMap[record.profile_id] = record;
  }

  return (
    <AssignPageClient
      scheduleData={scheduleData}
      availabilityMap={availabilityMap}
    />
  );
}
