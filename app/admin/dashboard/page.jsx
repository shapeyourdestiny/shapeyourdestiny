import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getGreeting,
  getWeekSessions,
  getNextClassStartDate,
  getUncoveredAbsences,
  getOpenIncidents,
  getInstructorsNeedingPayRate,
  getInstructorsNotSignedIn,
  getClassesNeedingInstructors,
  getUnsentDrafts,
  getNewApplications,
  getUnansweredMessages,
  getAdminList,
  getTeamTodos,
} from "@/lib/admin/dashboard-queries";
import DashboardClient from "./DashboardClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Home | Admin | Shape Your Destiny",
};

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getTodayLA() {
  const now = new Date();
  const laDate = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  return formatDate(laDate);
}

export default async function AdminDashboardPage() {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  // Get current admin
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await adminClient
    .from("profiles")
    .select("id, full_name, role")
    .or(`user_id.eq.${user.id},id.eq.${user.id}`)
    .maybeSingle();

  const firstName = profile?.full_name?.split(" ")[0] || "Admin";
  const adminId = profile?.id;

  // Get today's date formatted
  const today = getTodayLA();
  const todayDate = new Date(today + "T12:00:00");
  const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const dateLabel = `${weekdays[todayDate.getDay()]}, ${months[todayDate.getMonth()]} ${todayDate.getDate()}`;

  // Fetch all data in parallel
  const [
    weekData,
    nextStartDate,
    uncoveredAbsences,
    openIncidents,
    instructorsNeedingRate,
    instructorsNotSignedIn,
    classesNeedingInstructors,
    unsentDrafts,
    newApplications,
    unansweredMessages,
    adminList,
    teamTodos,
  ] = await Promise.all([
    getWeekSessions(today).catch(() => ({ days: [], breakLabel: null })),
    getNextClassStartDate().catch(() => null),
    getUncoveredAbsences().catch(() => []),
    getOpenIncidents().catch(() => []),
    getInstructorsNeedingPayRate().catch(() => ({ count: 0, names: [] })),
    getInstructorsNotSignedIn().catch(() => []),
    getClassesNeedingInstructors().catch(() => []),
    getUnsentDrafts().catch(() => ({ count: 0, touchesUpcoming: false })),
    getNewApplications().catch(() => ({ count: 0, programs: [] })),
    getUnansweredMessages().catch(() => ({ count: 0, names: [] })),
    getAdminList().catch(() => []),
    getTeamTodos().catch(() => []),
  ]);

  // Build app reminders
  const appReminders = {
    urgent: [],
    beforeDate: [],
    whenYouCan: [],
  };

  // Urgent: No sub in next 7 days
  uncoveredAbsences.forEach((absence) => {
    appReminders.urgent.push({
      type: "no_sub",
      title: `No sub ${absence.dateLabel}`,
      meta: `${absence.schoolName} · ${absence.time}`,
      action: "Find sub",
      href: `/admin/schedule?date=${absence.date}`,
    });
  });

  // Urgent: Incident reports
  if (openIncidents.length > 0) {
    const title = openIncidents.length === 1 ? "Incident report" : `${openIncidents.length} incident reports`;
    const first = openIncidents[0];
    appReminders.urgent.push({
      type: "incident",
      title,
      meta: `${first.schoolName} · ${first.dateLabel}`,
      action: "Review",
      href: "/admin/incident-reports",
    });
  }

  // Before date: Pay rates
  if (instructorsNeedingRate.count > 0) {
    appReminders.beforeDate.push({
      type: "pay_rate",
      title: `${instructorsNeedingRate.count} ${instructorsNeedingRate.count === 1 ? "coach needs" : "coaches need"} a pay rate`,
      meta: instructorsNeedingRate.names.join(", "),
      action: "Set",
      href: "/admin/instructors?filter=needsAttention",
    });
  }

  // Before date: Haven't signed in
  instructorsNotSignedIn.forEach((inst) => {
    appReminders.beforeDate.push({
      type: "not_signed_in",
      title: `${inst.firstName} hasn't signed in`,
      meta: `Invite sent ${inst.sentLabel}`,
      action: "Resend",
      href: `/admin/instructors/${inst.profileId}#invite`,
    });
  });

  // Before date: Classes need coach
  classesNeedingInstructors.forEach((cls) => {
    appReminders.beforeDate.push({
      type: "needs_coach",
      title: "Class needs a coach",
      meta: `${cls.schoolName} · ${cls.days}`,
      action: "Fix",
      href: "/admin/programs",
    });
  });

  // Drafts (before date if touches upcoming, else when you can)
  if (unsentDrafts.count > 0) {
    const group = unsentDrafts.touchesUpcoming ? "beforeDate" : "whenYouCan";
    appReminders[group].push({
      type: "drafts",
      title: "Unsent schedule changes",
      meta: `${unsentDrafts.count} ${unsentDrafts.count === 1 ? "draft" : "drafts"}`,
      action: "Review",
      href: "/admin/instructors?view=schedule",
    });
  }

  // When you can: New applications
  if (newApplications.count > 0) {
    appReminders.whenYouCan.push({
      type: "applications",
      title: `${newApplications.count} new ${newApplications.count === 1 ? "application" : "applications"}`,
      meta: newApplications.programs.join(", ") || "Various programs",
      action: "Open",
      href: "/admin/applications",
    });
  }

  // When you can: Unanswered messages
  if (unansweredMessages.count > 0) {
    appReminders.whenYouCan.push({
      type: "messages",
      title: `${unansweredMessages.count} unanswered ${unansweredMessages.count === 1 ? "message" : "messages"}`,
      meta: unansweredMessages.names.join(", ") || "From instructors",
      action: "Open",
      href: "/admin/inbox",
    });
  }

  return (
    <DashboardClient
      greeting={getGreeting()}
      firstName={firstName}
      dateLabel={dateLabel}
      nextStartDate={nextStartDate}
      weekData={weekData}
      appReminders={appReminders}
      adminList={adminList}
      currentAdminId={adminId}
      teamTodos={teamTodos}
    />
  );
}
