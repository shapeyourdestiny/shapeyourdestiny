import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Redirecting... | Admin | Shape Your Destiny",
};

export default function AdminDashboardPage() {
  redirect("/admin/instructors?view=invites");
}
