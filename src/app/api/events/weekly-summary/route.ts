import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendUpcomingEventsSummary } from "@/lib/event-summary-email";

export async function GET(request: Request) {
  const auth = request.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const result = await sendUpcomingEventsSummary(createAdminClient());
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error(
      "Weekly event summary mail failed",
      error instanceof Error ? error.message : "Unknown error",
    );
    return NextResponse.json(
      { ok: false, error: "Could not send weekly event summary" },
      { status: 500 },
    );
  }
}