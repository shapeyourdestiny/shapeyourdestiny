import { redirect } from "next/navigation";
import { getMyProfile } from "@/lib/instructors/self-service";
import { getMyAvailability } from "@/lib/availability/queries";
import AvailabilityClient from "./AvailabilityClient";

export const metadata = {
  title: "Availability | Shape Your Destiny",
  description: "Set your weekly teaching availability.",
};

export default async function InstructorAvailabilityPage() {
  const profile = await getMyProfile();

  if (!profile) {
    redirect("/instructor-login");
  }

  let availability = null;
  try {
    availability = await getMyAvailability();
  } catch (err) {
    console.error("Error fetching availability:", err);
    // Continue with null availability - the UI will show "not set" state
  }

  return (
    <AvailabilityClient
      initialAvailability={availability}
    />
  );
}
