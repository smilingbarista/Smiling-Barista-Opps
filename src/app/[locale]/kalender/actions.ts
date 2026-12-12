"use server";

import { revalidatePath, updateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { veloprepChecklistName } from "@/lib/checklist-label";
import {
  getGoogleCalendarWorkshops,
  hasGoogleCalendarCredentials,
  syncEventsToGoogleCalendar,
} from "@/lib/google-calendar";
import {
  getWorkshopSessions,
  WIX_WORKSHOPS_TAG,
} from "@/lib/wix";

// Ververst de gecachte workshopdata uit Wix. Wordt aangeroepen door de
// "Workshops nu inlezen"-knop; verder leest de app Wix maar 1x per week.
export async function refreshWorkshops() {
  const profile = await getCurrentProfile();
  if (!profile) throw new Error("Not authenticated");

  updateTag(WIX_WORKSHOPS_TAG);
}

export type GoogleCalendarSyncFailure =
  | "not_configured"
  | "authentication"
  | "invalid_private_key"
  | "permission"
  | "api_disabled"
  | "quota_exceeded"
  | "calendar_not_found"
  | "database"
  | "google_api";

export async function syncGoogleCalendar(): Promise<
  | { synced: number; error?: never; status?: never }
  | {
      synced?: never;
      error: GoogleCalendarSyncFailure;
      status?: number;
      googleReason?: string;
    }
> {
  const profile = await getCurrentProfile();
  if (profile?.role !== "admin") {
    throw new Error("Only admins can sync the Google Calendar");
  }

  if (!hasGoogleCalendarCredentials()) {
    return { error: "not_configured" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .select(
      "id, title, event_date, service_start, service_end, address, description, barista_names, pending, event_dates(id, event_date, service_start, service_end)",
    )
    .neq("status", "gearchiveerd");

  if (error) return { error: "database" };

  try {
    const synced = await syncEventsToGoogleCalendar(data ?? []);
    return { synced };
  } catch (syncError) {
    const message =
      syncError instanceof Error ? syncError.message : "";
    if (message.includes("authentication failed")) {
      return { error: "authentication" };
    }
    if (message.includes("private key is invalid")) {
      return { error: "invalid_private_key" };
    }
    const googleReason = message.match(/reason=([A-Za-z0-9_]+)/)?.[1];
    if (
      googleReason === "accessNotConfigured" ||
      googleReason === "SERVICE_DISABLED"
    ) {
      return { error: "api_disabled", googleReason };
    }
    if (
      googleReason === "quotaExceeded" ||
      googleReason === "rateLimitExceeded" ||
      googleReason === "userRateLimitExceeded"
    ) {
      return { error: "quota_exceeded", googleReason };
    }
    if (message.includes("(403")) {
      return { error: "permission", googleReason };
    }
    if (message.includes("(404)")) return { error: "calendar_not_found" };
    const status = message.match(/\((\d{3})\)/)?.[1];
    return {
      error: "google_api",
      status: status ? Number(status) : undefined,
      googleReason,
    };
  }
}

export async function importWorkshops(): Promise<{
  imported: number;
  googleConfigured: boolean;
}> {
  const profile = await getCurrentProfile();
  if (profile?.role !== "admin") {
    throw new Error("Only admins can import workshops");
  }

  const googleConfigured = hasGoogleCalendarCredentials();
  const [googleWorkshops, wixWorkshops] = await Promise.all([
    googleConfigured ? getGoogleCalendarWorkshops() : [],
    getWorkshopSessions(),
  ]);
  const workshops = [
    ...googleWorkshops.map((workshop) => ({
      sourceId: workshop.googleEventId,
      sourceColumn: "google_calendar_event_id" as const,
      title: workshop.title,
      eventDate: workshop.eventDate,
      serviceStart: workshop.serviceStart,
      serviceEnd: workshop.serviceEnd,
      address: workshop.address,
      description: workshop.description,
    })),
    ...wixWorkshops.map((workshop) => ({
      sourceId: workshop.id,
      sourceColumn: "wix_event_id" as const,
      title: workshop.title,
      eventDate: workshop.date,
      serviceStart: workshop.startTime || null,
      serviceEnd: workshop.endTime || null,
      address: workshop.locationAddress ?? workshop.locationName,
      description: workshop.instructors.length
        ? `Instructeurs: ${workshop.instructors.join(", ")}`
        : null,
    })),
  ];
  const supabase = await createClient();
  let imported = 0;

  for (const workshop of workshops) {
    const { data: existing, error: lookupError } = await supabase
      .from("events")
      .select("id, status")
      .eq(workshop.sourceColumn, workshop.sourceId)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (existing?.status === "gearchiveerd") continue;

    const eventFields = {
      title: workshop.title,
      event_date: workshop.eventDate,
      service_start: workshop.serviceStart,
      service_end: workshop.serviceEnd,
      address: workshop.address,
      description: workshop.description,
      is_workshop: true,
      [workshop.sourceColumn]: workshop.sourceId,
    };

    if (existing) {
      const { error } = await supabase
        .from("events")
        .update({
          ...eventFields,
          updated_at: new Date().toISOString(),
          updated_by: profile.id,
        })
        .eq("id", existing.id);
      if (error) throw error;
    } else {
      const { data: created, error } = await supabase
        .from("events")
        .insert({
          ...eventFields,
          status: "gepland",
          pending: false,
          barista_names: [],
          barista_confirmed: false,
          barista_tentative_other_job: false,
          created_by: profile.id,
          google_calendar_event_id:
            workshop.sourceColumn === "google_calendar_event_id"
              ? workshop.sourceId
              : null,
          wix_event_id:
            workshop.sourceColumn === "wix_event_id"
              ? workshop.sourceId
              : null,
        })
        .select("id")
        .single();
      if (error) throw error;

      const { data: checklistTemplate } = await supabase
        .from("checklist_templates")
        .select("id")
        .eq("code", "teambuilding_latte_art")
        .maybeSingle();
      if (checklistTemplate) {
        const { error: checklistError } = await supabase
          .from("event_checklists")
          .insert({ event_id: created.id, template_id: checklistTemplate.id });
        if (checklistError) throw checklistError;
      }
    }
    imported += 1;
  }

  revalidatePath("/kalender");
  revalidatePath("/dashboard");
  return { imported, googleConfigured };
}

export async function createEvent(formData: FormData) {
  const profile = await getCurrentProfile();
  if (profile?.role !== "admin") {
    throw new Error("Only admins can create events");
  }

  const supabase = await createClient();
  const title = String(formData.get("title") ?? "").trim();
  const eventDates = formData
    .getAll("event_date")
    .map((value) => String(value).trim())
    .filter(Boolean);
  const serviceStarts = formData.getAll("service_start").map((value) => String(value) || null);
  const serviceEnds = formData.getAll("service_end").map((value) => String(value) || null);
  const eventDate = eventDates[0] ?? "";
  const barista = String(formData.get("barista") ?? "").trim();
  const confirmed = formData.get("confirmed") === "on";
  if (!title || eventDates.length === 0) {
    throw new Error("Titel en datum zijn verplicht");
  }

  const { data, error } = await supabase
    .from("events")
    .insert({
      title,
      event_date: eventDate,
      service_start: serviceStarts[0],
      service_end: serviceEnds[0],
      address: String(formData.get("address") ?? "") || null,
      barista_names: barista ? [barista] : [],
      pending: !confirmed,
      created_by: profile.id,
    })
    .select("id")
    .single();

  if (error) throw error;

  const { error: datesError } = await supabase.from("event_dates").insert(
    eventDates.map((date, index) => ({
      event_id: data.id,
      event_date: date,
      service_start: serviceStarts[index] ?? null,
      service_end: serviceEnds[index] ?? null,
    })),
  );
  if (datesError) throw datesError;

  const isTeambuilding = /\b(?:teambuildings?|workshops?)\b/i.test(title);
  const autoTemplateCode = isTeambuilding
    ? "teambuilding_latte_art"
    : "veloprep_uitrusting";

  const { data: autoTemplate } = await supabase
    .from("checklist_templates")
    .select("id")
    .eq("code", autoTemplateCode)
    .maybeSingle();

  if (autoTemplate) {
    await supabase.from("event_checklists").insert({
      event_id: data.id,
      template_id: autoTemplate.id,
      name: isTeambuilding ? null : veloprepChecklistName(title, eventDate),
    });
  }

  revalidatePath("/kalender");
  revalidatePath("/dashboard");
  return data.id as string;
}

export async function rescheduleEvent(
  eventId: string,
  newDate: string,
  occurrenceId?: string,
) {
  const profile = await getCurrentProfile();
  if (profile?.role !== "admin") {
    throw new Error("Only admins can reschedule events");
  }

  const supabase = await createClient();
  const { error } = occurrenceId
    ? await supabase
        .from("event_dates")
        .update({ event_date: newDate })
        .eq("id", occurrenceId)
        .eq("event_id", eventId)
    : await supabase
        .from("events")
        .update({ event_date: newDate })
        .eq("id", eventId);
  if (error) throw error;

  revalidatePath("/kalender");
  revalidatePath(`/events/${eventId}`);
}

export async function setAvailability(formData: FormData) {
  const profile = await getCurrentProfile();
  if (!profile) throw new Error("Not authenticated");

  const supabase = await createClient();
  const date = String(formData.get("date") ?? "");
  const status = String(formData.get("status") ?? "");
  const note = String(formData.get("note") ?? "") || null;

  if (!date || (status !== "beschikbaar" && status !== "niet_beschikbaar")) {
    throw new Error("Ongeldige invoer");
  }

  const { error } = await supabase
    .from("availability")
    .upsert(
      { profile_id: profile.id, date, status, note },
      { onConflict: "profile_id,date" },
    );

  if (error) throw error;

  revalidatePath("/kalender");
}
