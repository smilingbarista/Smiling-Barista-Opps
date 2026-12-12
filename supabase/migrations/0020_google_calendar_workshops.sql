alter table events
  add column google_calendar_event_id text unique,
  add column wix_event_id text unique,
  add column is_workshop boolean not null default false;