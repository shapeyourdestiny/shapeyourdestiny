import { createClient } from "@/lib/supabase/server";
import {
  getNextSessionDetailed,
  getThisWeekSessions,
  getInstructorClasses,
} from "@/lib/schedule/instructor-queries";
import { getMyPendingReviews } from "@/lib/instructor/session-reviews";
import { getMyAvailability } from "@/lib/availability/queries";
import styles from "./page.module.css";
import InstructorSchedule from "./InstructorSchedule";

export const metadata = {
  title: "My Schedule | Shape Your Destiny",
  description: "View your teaching schedule for Shape Your Destiny wellness program.",
};

export default async function InstructorDashboardPage() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className={styles.page}>
        <h1 className={styles.pageTitle}>My Schedule</h1>
        <div className={styles.error}>
          Please log in to view your schedule.
        </div>
      </div>
    );
  }

  // Try to look up profile by user_id first (for pre-created profiles)
  // Fall back to id lookup (for profiles created before the migration)
  let profile = null;
  let profileError = null;

  // First try user_id lookup
  const { data: profileByUserId, error: userIdError } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("user_id", user.id)
    .single();

  if (profileByUserId) {
    profile = profileByUserId;
  } else {
    // Fall back to id lookup (legacy: id = auth.uid())
    const { data: profileById, error: idError } = await supabase
      .from("profiles")
      .select("id, full_name")
      .eq("id", user.id)
      .single();

    profile = profileById;
    profileError = idError;
  }

  if (!profile) {
    console.error("Error fetching profile:", profileError || userIdError);
    return (
      <div className={styles.page}>
        <h1 className={styles.pageTitle}>My Schedule</h1>
        <div className={styles.error}>
          Unable to load your profile. Please try refreshing the page.
        </div>
      </div>
    );
  }

  // Fetch schedule data using the profile ID
  let nextSession, instructorClasses, calendarFeed, pendingReviews, availability;
  try {
    [nextSession, instructorClasses, { data: calendarFeed }, pendingReviews, availability] = await Promise.all([
      getNextSession(profile.id),
      getInstructorClasses(profile.id),
      supabase
        .from("calendar_feeds")
        .select("enabled")
        .eq("profile_id", profile.id)
        .single(),
      getMyPendingReviews(),
      getMyAvailability(),
    ]);
  } catch (e) {
    console.error("Error fetching dashboard data:", e);
    nextSession = null;
    instructorClasses = [];
    calendarFeed = null;
    pendingReviews = [];
    availability = null;
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.pageTitle}>My Schedule</h1>

      <InstructorSchedule
        nextSession={nextSession}
        classes={instructorClasses}
        calendarEnabled={calendarFeed?.enabled ?? false}
        pendingReviews={pendingReviews || []}
        availability={availability}
      />
    </div>
  );
}
