import { createClient } from "@/lib/supabase/server";
import { sendSubAssignedEmail } from "@/lib/email";
import { NextResponse } from "next/server";

export async function POST(request) {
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

  try {
    const { sub, absentInstructor, sessions } = await request.json();

    if (!sub?.email) {
      return NextResponse.json({ error: "Sub email required" }, { status: 400 });
    }

    if (!sessions || sessions.length === 0) {
      return NextResponse.json({ error: "Sessions required" }, { status: 400 });
    }

    const result = await sendSubAssignedEmail({
      sub,
      absentInstructor,
      sessions,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("Failed to send sub assigned email:", err);
    return NextResponse.json(
      { error: err.message || "Failed to send email" },
      { status: 500 }
    );
  }
}
