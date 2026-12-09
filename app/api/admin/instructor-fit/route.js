import { createClient } from "@/lib/supabase/server";
import { fitsClass } from "@/lib/availability/match";
import { checkConflicts } from "@/lib/availability/conflicts";
import { calculateWeeklyLoad } from "@/lib/availability/load";

/**
 * POST /api/admin/instructor-fit
 *
 * Get instructors ranked by fit for a class.
 * Returns two groups: "recommended" (fits) and "others" (everyone else).
 *
 * Body: {
 *   classId?: string,        // For existing class
 *   days?: string[],         // For new class: ["Mon", "Wed"]
 *   time?: string,           // "3:00 PM"
 *   endTime?: string,        // "4:00 PM"
 *   dayTimes?: object,       // Per-day times
 *   schoolId?: string,       // To check district match
 *   startDate?: string,      // YYYY-MM-DD
 *   endDate?: string,        // YYYY-MM-DD
 * }
 */
export async function POST(request) {
  try {
    const supabase = await createClient();
    const body = await request.json();

    // Check auth
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Build class object for checking
    let classRow;
    let schoolId = body.schoolId;
    let districtId = null;

    if (body.classId) {
      // Fetch existing class
      const { data: cls, error: classError } = await supabase
        .from("classes")
        .select(`
          id, days, time, end_time, day_times, start_date, end_date, school_id,
          schools:school_id ( id, name, district_id )
        `)
        .eq("id", body.classId)
        .single();

      if (classError) {
        return Response.json({ error: "Class not found" }, { status: 404 });
      }

      classRow = cls;
      schoolId = cls.school_id;
      districtId = cls.schools?.district_id;
    } else {
      // Build from request body
      classRow = {
        days: body.days || [],
        time: body.time,
        end_time: body.endTime,
        day_times: body.dayTimes,
        start_date: body.startDate,
        end_date: body.endDate,
      };
    }

    // Get district for school if not already set
    if (schoolId && !districtId) {
      const { data: school } = await supabase
        .from("schools")
        .select("district_id")
        .eq("id", schoolId)
        .single();
      districtId = school?.district_id;
    }

    // Fetch all instructors
    const { data: instructors, error: instructorsError } = await supabase
      .from("profiles")
      .select("id, full_name, email, color, role")
      .in("role", ["instructor", "admin"])
      .order("full_name");

    if (instructorsError) {
      return Response.json({ error: instructorsError.message }, { status: 500 });
    }

    // Fetch all availability records
    const { data: availabilityRecords } = await supabase
      .from("instructor_availability")
      .select("*");

    const availabilityByProfile = {};
    for (const record of availabilityRecords || []) {
      availabilityByProfile[record.profile_id] = record;
    }

    // Fetch instructor-district relationships
    const { data: instructorDistricts } = await supabase
      .from("instructor_districts")
      .select("profile_id, district_id");

    const districtsByProfile = {};
    for (const id of instructorDistricts || []) {
      if (!districtsByProfile[id.profile_id]) {
        districtsByProfile[id.profile_id] = [];
      }
      districtsByProfile[id.profile_id].push(id.district_id);
    }

    // Fetch all class assignments to calculate workload and check conflicts
    const { data: allAssignments } = await supabase
      .from("class_assignments")
      .select(`
        id, profile_id, slot_type, class_id,
        classes:class_id (
          id, days, time, end_time, day_times, start_date, end_date,
          schools:school_id ( name )
        )
      `);

    // Group assignments by instructor
    const assignmentsByProfile = {};
    for (const a of allAssignments || []) {
      if (!assignmentsByProfile[a.profile_id]) {
        assignmentsByProfile[a.profile_id] = [];
      }
      if (a.classes) {
        assignmentsByProfile[a.profile_id].push({
          classId: a.class_id,
          days: a.classes.days,
          time: a.classes.time,
          end_time: a.classes.end_time,
          day_times: a.classes.day_times,
          start_date: a.classes.start_date,
          end_date: a.classes.end_date,
          schoolName: a.classes.schools?.name,
          slotType: a.slot_type,
        });
      }
    }

    // Build result with fit info for each instructor
    const recommended = [];
    const others = [];

    for (const instructor of instructors) {
      const availability = availabilityByProfile[instructor.id] || null;
      const assignments = assignmentsByProfile[instructor.id] || [];
      const currentLoad = calculateWeeklyLoad(assignments);
      const maxLoad = availability?.max_classes_per_week;

      // Check fit
      const fitResult = fitsClass(availability, classRow);

      // Check conflicts (exclude current class if editing)
      const conflictResult = checkConflicts(
        instructor.id,
        classRow,
        assignments.filter(a => a.classId !== body.classId)
      );

      // Check if already assigned to this class
      const isAssigned = body.classId && assignments.some(a => a.classId === body.classId);

      // Check if in same district
      const instructorDistricts = districtsByProfile[instructor.id] || [];
      const inDistrict = districtId && instructorDistricts.includes(districtId);

      // Check if at max load
      const atMax = maxLoad && currentLoad >= maxLoad;

      // Determine status and reason
      let status = "available";
      let reason = "";
      let pill = "Fits";
      let pillColor = "green";

      if (!availability) {
        status = "unknown";
        reason = "Hours not set";
        pill = "Unknown";
        pillColor = "gray";
      } else if (conflictResult.hasConflict) {
        status = "conflict";
        const conflictClass = conflictResult.conflicts[0];
        reason = `Teaching ${conflictClass.schoolName} ${conflictClass.time}`;
        pill = "Conflict";
        pillColor = "red";
      } else if (atMax) {
        status = "at_max";
        reason = `At max (${currentLoad} of ${maxLoad})`;
        pill = "At max";
        pillColor = "amber";
      } else if (fitResult.status === "none") {
        status = "outside_hours";
        reason = fitResult.message || "Outside their hours";
        pill = "Outside hours";
        pillColor = "amber";
      } else if (fitResult.status === "partial") {
        status = "partial";
        reason = `Fits ${fitResult.fitDays?.join(", ") || "some days"}`;
        pill = "Partly";
        pillColor = "amber";
      } else if (fitResult.status === "fits") {
        status = "fits";
        if (inDistrict) {
          reason = "In district";
        } else if (currentLoad > 0) {
          reason = `${currentLoad}${maxLoad ? ` of ${maxLoad}` : ""} this week`;
        } else {
          reason = "Available";
        }
        pill = "Fits";
        pillColor = "green";
      }

      const result = {
        id: instructor.id,
        name: instructor.full_name,
        color: instructor.color,
        status,
        reason,
        pill,
        pillColor,
        currentLoad,
        maxLoad,
        inDistrict,
        isAssigned,
        hasConflict: conflictResult.hasConflict,
        conflicts: conflictResult.conflicts,
      };

      // Categorize: recommended if fits and no conflicts and not at max
      if (status === "fits" && !isAssigned) {
        recommended.push(result);
      } else if (!isAssigned) {
        others.push(result);
      }
    }

    // Sort recommended: in-district first, then by load
    recommended.sort((a, b) => {
      if (a.inDistrict !== b.inDistrict) return a.inDistrict ? -1 : 1;
      return a.currentLoad - b.currentLoad;
    });

    // Sort others: partial first, then by name
    const otherOrder = { partial: 0, outside_hours: 1, at_max: 2, conflict: 3, unknown: 4 };
    others.sort((a, b) => {
      const orderA = otherOrder[a.status] ?? 5;
      const orderB = otherOrder[b.status] ?? 5;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });

    return Response.json({
      recommended: recommended.slice(0, 5), // Top 5
      others,
    });
  } catch (error) {
    console.error("Error in instructor-fit:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}
