import { createClient } from "@/lib/supabase/server";
import { sendAssignmentUpdateEmail } from "@/lib/email";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/test-assignment-email
 * Send a test assignment email to verify formatting.
 * Body: { email: string, instructorName?: string, classIds?: string[] }
 */
export async function POST(request) {
  try {
    const supabase = await createClient();

    // Check admin role
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (!profile || profile.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { email, instructorName, classIds } = body;

    if (!email) {
      return NextResponse.json({ error: "Email required" }, { status: 400 });
    }

    let classes = [];
    let foundInstructor = null;

    // If instructorName provided, find their draft assignments
    if (instructorName) {
      // Find the instructor's profile
      const { data: instructorProfile } = await supabase
        .from("profiles")
        .select("id, full_name")
        .ilike("full_name", `%${instructorName}%`)
        .limit(1)
        .maybeSingle();

      if (instructorProfile) {
        foundInstructor = instructorProfile;
        // Find their draft assignments (include weekday for per-day filtering)
        const { data: drafts } = await supabase
          .from("assignment_drafts")
          .select("class_id, weekday")
          .eq("profile_id", instructorProfile.id)
          .eq("action", "assign");

        if (drafts?.length > 0) {
          const draftClassIds = [...new Set(drafts.map(d => d.class_id))];

          const { data: draftClasses } = await supabase
            .from("classes")
            .select(`
              id,
              days,
              time,
              end_time,
              day_times,
              program,
              start_date,
              end_date,
              school:school_id (
                name,
                address
              )
            `)
            .in("id", draftClassIds);

          // Merge class data with draft weekday info
          classes = (draftClasses || []).map(cls => {
            const draft = drafts.find(d => d.class_id === cls.id);
            return {
              ...cls,
              assignedWeekday: draft?.weekday || null,
            };
          });
        }
      }
    }

    // If no classes found via instructor, try classIds or fallback
    if (classes.length === 0) {
      let classQuery = supabase
        .from("classes")
        .select(`
          id,
          days,
          time,
          end_time,
          day_times,
          program,
          start_date,
          end_date,
          school:school_id (
            name,
            address
          )
        `)
        .is("archived_at", null)
        .limit(3);

      if (classIds?.length > 0) {
        classQuery = classQuery.in("id", classIds);
      }

      const { data: fallbackClasses } = await classQuery;
      classes = fallbackClasses || [];
    }

    if (!classes || classes.length === 0) {
      return NextResponse.json({ error: "No classes found" }, { status: 404 });
    }

    // Build test data - filter days by assigned weekday
    const added = classes.map((cls) => {
      // If assigned to specific weekday, only show that day
      let days, time, endTime, dayTimes;
      if (cls.assignedWeekday) {
        days = cls.assignedWeekday;
        const dayData = cls.day_times?.[cls.assignedWeekday] || {};
        time = dayData.time || cls.time || "3:00pm";
        endTime = dayData.end_time || cls.end_time || "";
        dayTimes = null; // No varying times for single day
      } else {
        days = cls.days?.join(", ") || "Mon, Wed";
        time = cls.time || "3:00pm";
        endTime = cls.end_time || "";
        dayTimes = cls.day_times || null;
      }
      return {
        school: cls.school?.name || "Test School",
        address: cls.school?.address || "",
        program: cls.program || "Wellness",
        days,
        time,
        endTime,
        dayTimes,
        startDate: cls.start_date || "",
        endDate: cls.end_date || "",
      };
    });

    // Send test email
    const firstName = foundInstructor?.full_name?.split(" ")[0] || "there";
    const result = await sendAssignmentUpdateEmail({
      to: email,
      firstName,
      added,
      removed: [],
    });

    return NextResponse.json({
      success: true,
      message: `Test email sent to ${email}`,
      emailId: result.id,
      classesIncluded: classes.map((c) => ({
        school: c.school?.name,
        days: c.days,
        time: c.time,
        dayTimes: c.day_times,
      })),
    });
  } catch (error) {
    console.error("Error sending test email:", error);
    return NextResponse.json(
      { error: error.message || "Failed to send test email" },
      { status: 500 }
    );
  }
}
