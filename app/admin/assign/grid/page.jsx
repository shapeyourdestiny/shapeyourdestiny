import { redirect } from "next/navigation";

export default function AvailabilityGridRedirect() {
  redirect("/admin/instructors?view=availability");
}
