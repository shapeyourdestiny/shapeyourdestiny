import { redirect } from "next/navigation";

export default function AdminAssignPage() {
  redirect("/admin/instructors?view=availability");
}
