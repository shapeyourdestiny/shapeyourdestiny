import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getInstructorDetail } from "@/lib/instructors/queries";
import { getInstructorScheduleForAdmin } from "@/lib/schedule/instructor-queries";
import { getInstructorFile } from "@/lib/instructor-notes/queries";
import { getAttendance } from "@/lib/instructors/attendance";
import { getClassNotesForInstructor } from "@/lib/instructor/class-notes";
import { getSessionReviewsForInstructor } from "@/lib/instructor/session-reviews";
import { getAvailability, getAvailabilityHistory } from "@/lib/availability/queries";
import InstructorDetail from "./InstructorDetail";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const instructor = await getInstructorDetail(id);

  if (!instructor) {
    return { title: "Instructor Not Found | Admin" };
  }

  return {
    title: `${instructor.full_name} | Instructors | Admin`,
  };
}

export default async function InstructorDetailPage({ params }) {
  const { id } = await params;
  const supabase = await createClient();

  const [instructor, districtsResult] = await Promise.all([
    getInstructorDetail(id),
    supabase.from("districts").select("id, name, color").order("name"),
  ]);

  if (!instructor) {
    redirect("/admin/instructors");
  }

  const districts = districtsResult?.data || [];

  // Fetch notes data
  let notesData = null;
  try {
    notesData = await getInstructorFile(id, true);
  } catch (err) {
    console.error("Error fetching instructor file:", err);
    // Notes data may not exist if tables haven't been created yet
    notesData = {
      notes: [],
      attendance: [],
      summary: {
        pay: { currentRate: null, effectiveDate: null, previousRate: null },
        attendance: { total: 0, byReason: {}, withoutSub: 0 },
        reviews: { nextReviewDate: null, lastReviewDate: null, averageRating: null, isOverdue: false },
        latestDisciplinary: null,
        openFollowUpCount: 0,
        openFollowUps: [],
        expiringTraining: [],
      },
    };
  }

  // Fetch attendance data
  let attendanceData = null;
  try {
    attendanceData = await getAttendance(id);
  } catch (err) {
    console.error("Error fetching attendance data:", err);
    // Attendance data may not exist if tables haven't been created yet
    attendanceData = {
      daysOut: [],
      stats: {
        totalDaysOut: 0,
        classesScheduled: 0,
        oneInN: null,
        withWeekNotice: 0,
        totalWithNotice: 0,
        sameDayByReason: [],
        classesWithoutSub: 0,
        timesSubbed: 0,
      },
      monthByMonth: Array(12).fill(null),
      byReason: {},
      coveredForOthers: [],
      requests: [],
    };
  }

  // Fetch calendar sync status (without token for privacy)
  let calendarSyncStatus = null;
  try {
    const { data: calendarFeed } = await supabase
      .from("calendar_feeds")
      .select("enabled, calendar_app")
      .eq("profile_id", id)
      .single();
    calendarSyncStatus = calendarFeed;
  } catch {
    // Table may not exist yet
  }

  // Fetch pay rate (legacy)
  let payRate = null;
  try {
    const { data: payRateData } = await supabase
      .from("instructor_pay_rates")
      .select("rate_per_class")
      .eq("profile_id", id)
      .single();
    payRate = payRateData?.rate_per_class ?? null;
  } catch {
    // Table may not exist yet
  }

  // Fetch program rates (new per-program rates)
  let programRates = [];
  try {
    const { data: ratesData } = await supabase
      .from("instructor_program_rates")
      .select("id, program, rate, unit, effective_date")
      .eq("profile_id", id)
      .order("effective_date", { ascending: false });
    programRates = ratesData || [];
  } catch {
    // Table may not exist yet
  }

  // Fetch class notes (instructor feedback on their classes)
  let classNotes = [];
  try {
    classNotes = await getClassNotesForInstructor(id);
  } catch (err) {
    console.error("Error fetching class notes:", err);
    // Table may not exist yet
  }

  // Fetch session reviews
  let sessionReviews = [];
  try {
    sessionReviews = await getSessionReviewsForInstructor(id);
  } catch (err) {
    console.error("Error fetching session reviews:", err);
    // Table may not exist yet
  }

  // Fetch availability
  let availability = null;
  try {
    availability = await getAvailability(id);
  } catch (err) {
    console.error("Error fetching availability:", err);
    // Table may not exist yet
  }

  // Fetch availability history
  let availabilityHistory = [];
  try {
    availabilityHistory = await getAvailabilityHistory(id, 5);
  } catch (err) {
    console.error("Error fetching availability history:", err);
    // Table may not exist yet
  }

  // Fetch current class assignments
  let currentClasses = [];
  try {
    const { data: assignments } = await supabase
      .from("class_assignments")
      .select(`
        id,
        slot_type,
        weekday,
        classes:class_id (
          id,
          days,
          time,
          end_time,
          day_times,
          program,
          schools:school_id (
            id,
            name
          )
        )
      `)
      .eq("profile_id", id);
    currentClasses = (assignments || [])
      .filter((a) => a.classes)
      .map((a) => {
        // Use only assigned weekday if set, otherwise all class days
        const assignedDays = a.weekday ? [a.weekday] : a.classes.days;
        return {
          id: a.classes.id,
          days: assignedDays,
          time: a.classes.time,
          endTime: a.classes.end_time,
          dayTimes: a.classes.day_times,
          program: a.classes.program,
          schoolName: a.classes.schools?.name,
          slotType: a.slot_type,
          weekday: a.weekday || null,
        };
      });
  } catch (err) {
    console.error("Error fetching current classes:", err);
  }

  // Fetch schedule data for Schedule tab
  let scheduleData = null;
  try {
    scheduleData = await getInstructorScheduleForAdmin(id);
  } catch (err) {
    console.error("Error fetching schedule data:", err);
    scheduleData = {
      weeklyPattern: {},
      schedulePeriods: [],
      periodBreaks: [],
      sessions: [],
      conflicts: [],
      classHistory: null,
    };
  }

  // Fetch invite details if person doesn't have an account
  let inviteDetails = null;
  if (!instructor.hasAccount) {
    try {
      const adminClient = createAdminClient();
      const { data: invite } = await adminClient
        .from("invite_codes")
        .select("id, code, sent_to, sent_at, expires_at, used_by, canceled_at")
        .eq("profile_id", id)
        .is("used_by", null)
        .is("canceled_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (invite) {
        const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
        inviteDetails = {
          ...invite,
          registerUrl: `${baseUrl}/instructor-login/register?code=${encodeURIComponent(invite.code)}`,
        };
      }
    } catch (err) {
      console.error("Error fetching invite details:", err);
    }
  }

  return (
    <Suspense fallback={null}>
      <InstructorDetail
        instructor={instructor}
        districts={districts}
        notesData={notesData}
        attendanceData={attendanceData}
        calendarSyncStatus={calendarSyncStatus}
        payRate={payRate}
        programRates={programRates}
        classNotes={classNotes}
        sessionReviews={sessionReviews}
        availability={availability}
        availabilityHistory={availabilityHistory}
        currentClasses={currentClasses}
        inviteDetails={inviteDetails}
        scheduleData={scheduleData}
      />
    </Suspense>
  );
}
