export type EventRow = {
  id: string;
  title: string;
  event_date: string;
  departure_time: string | null;
  transport_duration: string | null;
  arrival_time: string | null;
  service_start: string | null;
  service_end: string | null;
  departure_end_time: string | null;
  end_time: string | null;
  address: string | null;
  description: string | null;
  guest_count: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  setup: string | null;
  menu: string | null;
  pastry: string | null;
  breakfast: string | null;
  personalization_items: string | null;
  personalization_extra: string | null;
  logistics_flow: string | null;
  status: string;
  created_at: string;
  created_by: string | null;
  updated_at: string | null;
  updated_by: string | null;
  briefing_printed_at: string | null;
  briefing_printed_by: string | null;
  barista_names: string[];
  barista_confirmed: boolean;
  barista_tentative_other_job: boolean;
  pending: boolean;
  is_workshop: boolean;
  google_calendar_event_id: string | null;
  wix_event_id: string | null;
  personalization_checklist: PersonalizationChecklist;
};

export type PersonalizationChecklist = Record<
  "zeil" | "bekers" | "menu",
  { selected: boolean; done: boolean; note: string }
>;

export type EventDateRow = {
  id: string;
  event_id: string;
  event_date: string;
  service_start: string | null;
  service_end: string | null;
};

export type EventBriefingPrintedRow = EventRow & {
  briefing_printed_by_profile: { full_name: string } | null;
};

export type EventDetailRow = EventBriefingPrintedRow & {
  created_by_profile: { full_name: string } | null;
  updated_by_profile: { full_name: string } | null;
};

export type AssignmentRow = {
  event_id: string;
  profile_id: string;
  profiles: { full_name: string } | null;
};

export type AvailabilityRow = {
  id: string;
  profile_id: string;
  date: string;
  status: "beschikbaar" | "niet_beschikbaar";
  note: string | null;
};

export type ChecklistTemplateRow = {
  id: string;
  code: string;
};

export type ChecklistTemplateItemRow = {
  id: string;
  template_id: string;
  section: string | null;
  label: string;
  sort_order: number;
  active: boolean;
  extra: string | null;
};

export type EventChecklistRow = {
  id: string;
  event_id: string;
  template_id: string;
  name: string | null;
  status: "open" | "ingediend";
  submitted_by: string | null;
  submitted_at: string | null;
  checklist_templates: ChecklistTemplateRow | null;
  profiles: { full_name: string } | null;
};

export type EventImageRow = {
  id: string;
  event_id: string;
  path: string;
  created_at: string;
};

export type EventUsageReportRow = {
  event_id: string;
  coffee_kg: number | null;
  coffee_hoppers: number | null;
  milk_liters: number | null;
  popular_non_coffee_drinks: string | null;
  submitted_by: string | null;
  submitted_at: string | null;
  profiles: { full_name: string } | null;
};

export type InventoryItemRow = {
  id: string;
  name: string;
  category: string | null;
  quantity: number;
  unit: string | null;
  created_at: string;
};

// Live weergave van een checklist-item: berekend uit de actieve
// template-items, met de afvinkstatus en extra-notitie (indien aanwezig)
// erover gelegd.
export type ChecklistItemView = {
  templateItemId: string;
  section: string | null;
  label: string;
  sortOrder: number;
  templateExtra: string | null;
  checked: boolean;
  note: string;
};
