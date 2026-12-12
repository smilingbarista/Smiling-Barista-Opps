import type { SupabaseClient } from "@supabase/supabase-js";

const TIME_ZONE = "Europe/Brussels";
const RECIPIENTS = [
  "matthieu_pelhate@hotmail.com",
  "smilingbarista@spreadingsmiles.be",
];

type EventSummarySource = {
  id: string;
  title: string;
  event_date: string;
  service_start: string | null;
  service_end: string | null;
  address: string | null;
  is_workshop: boolean;
  barista_names: string[] | null;
  barista_confirmed: boolean;
  barista_tentative_other_job: boolean;
  event_dates?: {
    id: string;
    event_date: string;
    service_start: string | null;
    service_end: string | null;
  }[] | null;
};

type ScheduledOccurrence = {
  id: string;
  title: string;
  date: string;
  serviceStart: string | null;
  serviceEnd: string | null;
  address: string | null;
  isWorkshop: boolean;
  baristas: string[];
  baristaConfirmed: boolean;
  baristaTentativeOtherJob: boolean;
  needsBaristaContact: boolean;
};

function dateInBrussels(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat("nl-BE", {
    timeZone: TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00Z`));
}

function formatTime(start: string | null, end: string | null): string {
  if (start && end) return `${start.slice(0, 5)}–${end.slice(0, 5)}`;
  if (start) return start.slice(0, 5);
  return "Hele dag";
}

function baristaLabel(event: ScheduledOccurrence): string {
  if (event.isWorkshop) return "Niet van toepassing (workshop)";
  if (event.baristas.length === 0) return "Nog geen barista ingepland";
  const names = event.baristas.join(", ");
  if (event.baristaConfirmed) return `${names} (bevestigd)`;
  if (event.baristaTentativeOtherJob) {
    return `${names} (gevraagd, mogelijk ook elders)`;
  }
  return `${names} (gevraagd, nog niet bevestigd)`;
}

function buildHtml(
  occurrences: ScheduledOccurrence[],
  fromDate: string,
  throughDate: string,
): string {
  const rows = occurrences
    .map((event) => {
      const warning = event.needsBaristaContact
        ? '<p style="margin:8px 0 0;color:#b91c1c;font-weight:700">Opgepast, barista deze week vastleggen.</p>'
        : "";
      return `<tr>
        <td style="padding:12px;border-bottom:1px solid #ddd;white-space:nowrap">${escapeHtml(formatDate(event.date))}<br>${escapeHtml(formatTime(event.serviceStart, event.serviceEnd))}</td>
        <td style="padding:12px;border-bottom:1px solid #ddd"><strong>${escapeHtml(event.title)}</strong>${event.address ? `<br>${escapeHtml(event.address)}` : ""}${warning}</td>
        <td style="padding:12px;border-bottom:1px solid #ddd">${escapeHtml(baristaLabel(event))}</td>
      </tr>`;
    })
    .join("");
  const content = rows
    ? `<table style="border-collapse:collapse;width:100%;text-align:left"><thead><tr><th style="padding:10px;border-bottom:2px solid #222">Datum</th><th style="padding:10px;border-bottom:2px solid #222">Event</th><th style="padding:10px;border-bottom:2px solid #222">Barista</th></tr></thead><tbody>${rows}</tbody></table>`
    : "<p>Er staan geen events ingepland in deze periode.</p>";

  return `<div style="font-family:Arial,sans-serif;color:#222;max-width:900px"><h1 style="font-size:22px">Eventplanning komende 8 weken</h1><p>${escapeHtml(formatDate(fromDate))} tot en met ${escapeHtml(formatDate(throughDate))}</p>${content}</div>`;
}

function base64Url(value: string): string {
  return Buffer.from(value).toString("base64url");
}

async function getGmailAccessToken(): Promise<string> {
  const clientId = process.env.GMAIL_CLIENT_ID;
  const clientSecret = process.env.GMAIL_CLIENT_SECRET;
  const refreshToken = process.env.GMAIL_SEND_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Gmail send credentials are not configured");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok) throw new Error("Gmail send token refresh failed");
  const result = (await response.json()) as { access_token?: string };
  if (!result.access_token) throw new Error("Gmail returned no access token");
  return result.access_token;
}

async function sendEmail(subject: string, html: string): Promise<void> {
  const accessToken = await getGmailAccessToken();
  const rawMessage = [
    `To: ${RECIPIENTS.join(", ")}`,
    `Subject: =?UTF-8?B?${Buffer.from(subject).toString("base64")}?=`,
    "MIME-Version: 1.0",
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(html).toString("base64"),
  ].join("\r\n");

  const response = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: base64Url(rawMessage) }),
    },
  );
  if (!response.ok) throw new Error(`Gmail send failed (${response.status})`);
}

export async function sendUpcomingEventsSummary(
  supabase: SupabaseClient,
): Promise<{ eventCount: number; warningCount: number }> {
  const today = dateInBrussels(new Date());
  const throughDate = addDays(today, 56);
  const baristaDeadline = addDays(today, 42);
  const { data, error } = await supabase
    .from("events")
    .select(
      "id, title, event_date, service_start, service_end, address, is_workshop, barista_names, barista_confirmed, barista_tentative_other_job, event_dates(id, event_date, service_start, service_end)",
    )
    .neq("status", "gearchiveerd");

  if (error) throw new Error("Could not load upcoming events");

  const occurrences: ScheduledOccurrence[] = [];
  for (const rawEvent of (data ?? []) as EventSummarySource[]) {
    if (rawEvent.is_workshop) continue;

    const dates = rawEvent.event_dates?.length
      ? rawEvent.event_dates
      : [
          {
            id: rawEvent.id,
            event_date: rawEvent.event_date,
            service_start: rawEvent.service_start,
            service_end: rawEvent.service_end,
          },
        ];
    for (const date of dates) {
      if (date.event_date < today || date.event_date > throughDate) continue;
      occurrences.push({
        id: `${rawEvent.id}:${date.id}`,
        title: rawEvent.title,
        date: date.event_date,
        serviceStart: date.service_start,
        serviceEnd: date.service_end,
        address: rawEvent.address,
        isWorkshop: rawEvent.is_workshop,
        baristas: (rawEvent.barista_names ?? []).map((name) => name.trim()).filter(Boolean),
        baristaConfirmed: rawEvent.barista_confirmed,
        baristaTentativeOtherJob: rawEvent.barista_tentative_other_job,
        needsBaristaContact:
          !rawEvent.is_workshop &&
          date.event_date <= baristaDeadline &&
          !rawEvent.barista_confirmed,
      });
    }
  }
  occurrences.sort((left, right) =>
    left.date.localeCompare(right.date) || left.title.localeCompare(right.title),
  );

  const subject = `Eventplanning ${today} t/m ${throughDate}`;
  await sendEmail(subject, buildHtml(occurrences, today, throughDate));

  return {
    eventCount: occurrences.length,
    warningCount: occurrences.filter((event) => event.needsBaristaContact).length,
  };
}