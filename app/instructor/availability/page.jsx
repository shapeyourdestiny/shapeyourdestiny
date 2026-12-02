import { redirect } from "next/navigation";
import { getMyProfile } from "@/lib/instructors/self-service";
import { getMyAvailability, getClassesThatFitAvailability } from "@/lib/availability/queries";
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

  // Get classes that fit the instructor's availability
  let fittingClasses = [];
  if (availability && Object.keys(availability.blocks || {}).length > 0) {
    try {
      fittingClasses = await getClassesThatFitAvailability(profile.id);
    } catch (err) {
      console.error("Error fetching fitting classes:", err);
    }
  }

  return (
    <AvailabilityClient
      initialAvailability={availability}
      fittingClasses={fittingClasses}
    />
  );
}
