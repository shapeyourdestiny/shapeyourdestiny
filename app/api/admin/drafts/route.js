import { createClient } from "@/lib/supabase/server";
import { getDraftsAction } from "@/lib/schedule/actions";
import { NextResponse } from "next/server";

// Disable caching to ensure fresh data
export const dynamic = "force-dynamic";

export async function GET() {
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

    const result = await getDraftsAction();
    return NextResponse.json(result);
  } catch (err) {
    console.error("Error fetching drafts:", err);
    return NextResponse.json({ error: err.message, drafts: [] }, { status: 500 });
  }
}
