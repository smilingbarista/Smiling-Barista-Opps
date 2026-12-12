import { createSign } from "node:crypto";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events";
const TIME_ZONE = "Europe/Brussels";
const DEFAULT_CALENDAR_ID =
  "3d12bf847e0dd9ab6695ced6d1ec665438c4fa20866cac41bbcae1a8cd584331@group.calendar.google.com";

export type GoogleWorkshop = {
  googleEventId: string;
  title: string;
  eventDate: string;
  serviceStart: string | null;
  serviceEnd: string | null;
  address: string | null;
  description: string | null;
};

export function hasGoogleCalendarCredentials(): boolean {
  return Boolean(
    process.env.GOOGLE_CALENDAR_SERVICE_ACCOUNT_EMAIL &&
      process.env.GOOGLE_CALENDAR_SERVICE_ACCOUNT_PRIVATE_KEY,
  );
}

type SyncEvent = {
  id: string;
  title: string;
  event_date: string;
  service_start: string | null;
  service_end: string | null;
  address: string | null;
  description: string | null;
  barista_names: string[] | null;
  pending: boolean;
  event_dates?: {
    id: string;
    event_date: string;
    service_start: string | null;
    service_end: string | null;
  }[] | null;
};

type CalendarEvent = {
  id?: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: { date?: string; dateTime?: string; timeZone?: string };
  end?: { date?: string; dateTime?: string; timeZone?: string };
  extendedProperties?: { private?: Record<string, string> };
};

type CalendarEventList = {
  items?: CalendarEvent[];
  nextPageToken?: string;
};

function encodeBase64Url(value: string): string {
  return Buffer.from(value).toString("base64url");
}

function normalizePrivateKey(value: string): string {
  let privateKey = value.trim();
  if (
    (privateKey.startsWith('"') && privateKey.endsWith('"')) ||
    (privateKey.startsWith("'") && privateKey.endsWith("'"))
  ) {
    privateKey = privateKey.slice(1, -1);
  }
  return privateKey.replace(/\\n/g, "\n");
}

function workshopTitle(title: string): boolean {
  return /\b(?:workshops?|cursussen?|courses?|latte art|barista|slow brew|cocktail)\b/i.test(
    title,
  );
}

function localDateTime(value: string, timeZone: string): string {
  const date = new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

function toGoogleWorkshop(event: CalendarEvent): GoogleWorkshop | null {
  const title = event.summary?.trim();
  if (!event.id || !title || !workshopTitle(title) || !event.start) return null;

  const timeZone = event.start.timeZone ?? TIME_ZONE;
  const start = event.start.dateTime
    ? localDateTime(event.start.dateTime, timeZone)
    : event.start.date
      ? `${event.start.date}T00:00`
      : null;
  if (!start) return null;

  const end = event.end?.dateTime
    ? localDateTime(event.end.dateTime, timeZone)
    : null;

  return {
    googleEventId: event.id,
    title,
    eventDate: start.slice(0, 10),
    serviceStart: event.start.dateTime ? start.slice(11, 16) : null,
    serviceEnd: end?.slice(11, 16) ?? null,
    address: event.location?.trim() || null,
    description: event.description?.trim() || null,
  };
}

async function getAccessToken(): Promise<string> {
  const serviceAccountEmail = process.env.GOOGLE_CALENDAR_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_CALENDAR_SERVICE_ACCOUNT_PRIVATE_KEY;

  if (!serviceAccountEmail || !privateKey) {
    throw new Error("Google Calendar export is not configured");
  }

  const now = Math.floor(Date.now() / 1000);
  const unsignedToken = [
    encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" })),
    encodeBase64Url(
      JSON.stringify({
        iss: serviceAccountEmail,
        scope: CALENDAR_SCOPE,
        aud: TOKEN_URL,
        iat: now,
        exp: now + 3600,
      }),
    ),
  ].join(".");
  let signature: string;
  try {
    signature = createSign("RSA-SHA256")
      .update(unsignedToken)
      .sign(normalizePrivateKey(privateKey), "base64url");
  } catch {
    throw new Error("Google Calendar private key is invalid");
  }

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsignedToken}.${signature}`,
    }),
  });

  if (!response.ok) throw new Error("Google Calendar authentication failed");
  const result = (await response.json()) as { access_token?: string };
  if (!result.access_token) throw new Error("Google returned no access token");
  return result.access_token;
}

async function calendarRequest<T>(
  accessToken: string,
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T | null> {
  const response = await fetch(`${CALENDAR_API}${path}`, {
    method: options.method ?? "GET",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as
      | { error?: { errors?: { reason?: string }[]; status?: string } }
      | null;
    const reason =
      errorBody?.error?.errors?.[0]?.reason ?? errorBody?.error?.status;
    throw new Error(
      `Google Calendar request failed (${response.status}${
        reason && /^[A-Za-z0-9_]+$/.test(reason) ? `; reason=${reason}` : ""
      })`,
    );
  }
  if (response.status === 204) return null;
  return (await response.json()) as T;
}

function nextDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

function toGoogleEvent(
  event: SyncEvent,
  date: { id: string; event_date: string; service_start: string | null; service_end: string | null },
) {
  const hasServiceTimes = date.service_start && date.service_end;
  const hasDidiAsBarista = event.barista_names?.some((name) =>
    /\bdidi\b/i.test(name.trim()),
  );
  const didiTitleSuffix =
    hasDidiAsBarista && !/\bdidi\b/i.test(event.title) ? " — Didi" : "";
  const details = [
    event.description,
    event.barista_names?.length
      ? `Barista: ${event.barista_names.join(", ")}`
      : null,
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    summary: `${event.pending ? "?? " : ""}${event.title}${didiTitleSuffix}`,
    ...(event.address ? { location: event.address } : {}),
    ...(details ? { description: details } : {}),
    start: hasServiceTimes
      ? {
          dateTime: `${date.event_date}T${date.service_start!.slice(0, 5)}:00`,
          timeZone: TIME_ZONE,
        }
      : { date: date.event_date },
    end: hasServiceTimes
      ? {
          dateTime: `${date.event_date}T${date.service_end!.slice(0, 5)}:00`,
          timeZone: TIME_ZONE,
        }
      : { date: nextDate(date.event_date) },
    extendedProperties: {
      private: {
        veloprepSource: "veloprep",
        veloprepKey: `${event.id}:${date.id}`,
      },
    },
  };
}

export async function syncEventsToGoogleCalendar(
  events: SyncEvent[],
): Promise<number> {
  const calendarId =
    process.env.GOOGLE_CALENDAR_ID?.trim() || DEFAULT_CALENDAR_ID;
  const accessToken = await getAccessToken();
  const encodedCalendarId = encodeURIComponent(calendarId);
  const calendarPath = `/calendars/${encodedCalendarId}/events`;
  const currentEvents = new Map<string, { event: SyncEvent; date: NonNullable<SyncEvent["event_dates"]>[number] }>();

  for (const event of events) {
    const dates = event.event_dates?.length
      ? event.event_dates
      : [
          {
            id: event.id,
            event_date: event.event_date,
            service_start: event.service_start,
            service_end: event.service_end,
          },
        ];
    for (const date of dates) {
      currentEvents.set(`${event.id}:${date.id}`, { event, date });
    }
  }

  const existingEvents = new Map<string, string>();
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      maxResults: "2500",
      privateExtendedProperty: "veloprepSource=veloprep",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const page = await calendarRequest<CalendarEventList>(
      accessToken,
      `${calendarPath}?${params}`,
    );
    for (const item of page?.items ?? []) {
      const key = item.extendedProperties?.private?.veloprepKey;
      if (key && item.id) existingEvents.set(key, item.id);
    }
    pageToken = page?.nextPageToken;
  } while (pageToken);

  const pendingWrites = [...currentEvents.entries()];
  for (let index = 0; index < pendingWrites.length; index += 5) {
    await Promise.all(
      pendingWrites.slice(index, index + 5).map(async ([key, value]) => {
        const googleEventId = existingEvents.get(key);
        const event = toGoogleEvent(value.event, value.date);
        const query = "?sendUpdates=none";
        if (googleEventId) {
          await calendarRequest(
            accessToken,
            `${calendarPath}/${encodeURIComponent(googleEventId)}${query}`,
            { method: "PATCH", body: event },
          );
        } else {
          await calendarRequest(accessToken, `${calendarPath}${query}`, {
            method: "POST",
            body: event,
          });
        }
      }),
    );
  }

  const staleIds = [...existingEvents.entries()]
    .filter(([key]) => !currentEvents.has(key))
    .map(([, id]) => id);
  for (let index = 0; index < staleIds.length; index += 5) {
    await Promise.all(
      staleIds.slice(index, index + 5).map((id) =>
        calendarRequest(
          accessToken,
          `${calendarPath}/${encodeURIComponent(id)}?sendUpdates=none`,
          { method: "DELETE" },
        ),
      ),
    );
  }

  return currentEvents.size;
}

export async function getGoogleCalendarWorkshops(): Promise<GoogleWorkshop[]> {
  const accessToken = await getAccessToken();
  const calendarPath = `/calendars/${encodeURIComponent(
    process.env.GOOGLE_CALENDAR_ID?.trim() || DEFAULT_CALENDAR_ID,
  )}/events`;
  const params = new URLSearchParams({
    maxResults: "2500",
    orderBy: "startTime",
    singleEvents: "true",
    showDeleted: "false",
    timeMin: new Date().toISOString(),
  });

  const workshops: GoogleWorkshop[] = [];
  let pageToken: string | undefined;
  do {
    if (pageToken) params.set("pageToken", pageToken);
    const page = await calendarRequest<CalendarEventList>(
      accessToken,
      `${calendarPath}?${params}`,
    );
    for (const event of page?.items ?? []) {
      if (event.extendedProperties?.private?.veloprepSource === "veloprep") {
        continue;
      }
      const workshop = toGoogleWorkshop(event);
      if (workshop) workshops.push(workshop);
    }
    pageToken = page?.nextPageToken;
  } while (pageToken);

  return workshops;
}