"use client";

import type { ReactNode } from "react";
import { useTranslations, useLocale } from "next-intl";
import { updateEvent, updateEventMeta } from "@/app/[locale]/events/[id]/actions";
import { AutosizeTextarea } from "@/components/autosize-textarea";
import type { EventDetailRow, PersonalizationChecklist } from "@/lib/types";

function Field({
  label,
  name,
  defaultValue,
  readOnly,
  type = "text",
}: {
  label: string;
  name: string;
  defaultValue: string | null;
  readOnly: boolean;
  type?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input
        type={type}
        name={name}
        defaultValue={defaultValue ?? ""}
        readOnly={readOnly}
        className={`rounded border px-2 py-1 ${
          readOnly ? "border-transparent bg-black/5" : "border-black/20"
        }`}
      />
    </label>
  );
}

function TextareaField({
  label,
  name,
  defaultValue,
  readOnly,
}: {
  label: string;
  name: string;
  defaultValue: string | null;
  readOnly: boolean;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <AutosizeTextarea
        name={name}
        defaultValue={defaultValue ?? ""}
        readOnly={readOnly}
        className={`rounded border px-2 py-1 ${
          readOnly ? "border-transparent bg-black/5" : "border-black/20"
        }`}
      />
    </label>
  );
}

export function EventDetailsForm({
  event,
  readOnly,
  children,
}: {
  event: EventDetailRow;
  readOnly: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations("event");
  const common = useTranslations("common");
  const locale = useLocale();
  const personalizationItems: {
    key: keyof PersonalizationChecklist;
    label: string;
  }[] = [
    { key: "zeil", label: t("personalizationSail") },
    { key: "bekers", label: t("personalizationCups") },
    { key: "menu", label: t("personalizationMenu") },
  ];

  return (
    <>
      <form
        action={(formData) => updateEventMeta(event.id, formData)}
        className="flex flex-col gap-6"
      >
        {!readOnly && (
          <button
            type="submit"
            className="self-start rounded bg-brand px-4 py-2 text-brand-foreground"
          >
            {common("save")}
          </button>
        )}

        <Field label={t("date")} name="event_date" type="date" defaultValue={event.event_date} readOnly={readOnly} />

        {!readOnly && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="confirmed"
              defaultChecked={!event.pending}
            />
            {t("confirmed")}
          </label>
        )}
      </form>

      {children}

      <form
        action={(formData) => updateEvent(event.id, formData)}
        className="flex flex-col gap-6"
      >
      <fieldset className="flex flex-col gap-3">
        <legend className="font-medium">{t("timingSection")}</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label={t("departureTime")} name="departure_time" type="time" defaultValue={event.departure_time} readOnly={readOnly} />
          <Field label={t("transportDuration")} name="transport_duration" defaultValue={event.transport_duration} readOnly={readOnly} />
          <Field label={t("arrival")} name="arrival_time" type="time" defaultValue={event.arrival_time} readOnly={readOnly} />
          <Field label={t("serviceStart")} name="service_start" type="time" defaultValue={event.service_start} readOnly={readOnly} />
          <Field label={t("serviceEnd")} name="service_end" type="time" defaultValue={event.service_end} readOnly={readOnly} />
          <Field label={t("departureEnd")} name="departure_end_time" type="time" defaultValue={event.departure_end_time} readOnly={readOnly} />
          <Field label={t("endTime")} name="end_time" type="time" defaultValue={event.end_time} readOnly={readOnly} />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="font-medium">{t("eventSection")}</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t("address")} name="address" defaultValue={event.address} readOnly={readOnly} />
          <Field label={t("descriptionDetails")} name="description" defaultValue={event.description} readOnly={readOnly} />
          <Field label={t("guestCount")} name="guest_count" defaultValue={event.guest_count} readOnly={readOnly} />
          <div className="flex flex-col gap-2">
            <Field label={t("contactPerson")} name="contact_name" defaultValue={event.contact_name} readOnly={readOnly} />
            <p
              style={{
                fontFamily: "var(--font-jellee)",
                fontSize: "20px",
                fontWeight: 700,
              }}
            >
              Bel deze persoon bij aankomst als je haar of hem niet meteen ziet
            </p>
          </div>
          <Field label={t("contactPhone")} name="contact_phone" defaultValue={event.contact_phone} readOnly={readOnly} />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="font-medium">{t("offerSection")}</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t("setup")} name="setup" defaultValue={event.setup} readOnly={readOnly} />
          <Field label={t("menu")} name="menu" defaultValue={event.menu} readOnly={readOnly} />
          <Field label={t("pastry")} name="pastry" defaultValue={event.pastry} readOnly={readOnly} />
          <Field label={t("breakfast")} name="breakfast" defaultValue={event.breakfast} readOnly={readOnly} />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="font-medium">{t("personalizationSection")}</legend>
        <div className="grid grid-cols-[minmax(4rem,1fr)_3.5rem_minmax(5rem,2fr)] items-center gap-x-2 gap-y-2 sm:gap-x-3">
          <span className="text-xs font-medium text-black/50">{t("personalizationNeeded")}</span>
          <span className="text-xs font-medium text-black/50">{t("personalizationDone")}</span>
          <span className="text-xs font-medium text-black/50">{t("personalizationNote")}</span>
          {personalizationItems.map(({ key, label }) => {
            const item = event.personalization_checklist?.[key] ?? {
              selected: false,
              done: false,
              note: "",
            };
            return (
              <div key={key} className="col-span-3 grid grid-cols-subgrid items-center gap-x-3 border-t border-black/10 py-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name={`personalization_${key}_selected`}
                    defaultChecked={item.selected}
                    disabled={readOnly}
                  />
                  {label}
                </label>
                <label className="flex items-center justify-center">
                  <input
                    type="checkbox"
                    name={`personalization_${key}_done`}
                    aria-label={`${label}: ${t("personalizationDone")}`}
                    defaultChecked={item.done}
                    disabled={readOnly}
                  />
                </label>
                <input
                  type="text"
                  name={`personalization_${key}_note`}
                  aria-label={`${label}: ${t("personalizationNote")}`}
                  defaultValue={item.note}
                  readOnly={readOnly}
                  className={`min-w-0 rounded border px-2 py-1 text-sm ${
                    readOnly ? "border-transparent bg-black/5" : "border-black/20"
                  }`}
                />
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextareaField label={t("extra")} name="personalization_extra" defaultValue={event.personalization_extra} readOnly={readOnly} />
        </div>
        <TextareaField label={t("logisticsFlow")} name="logistics_flow" defaultValue={event.logistics_flow} readOnly={readOnly} />
      </fieldset>

      {!readOnly && (
        <button
          type="submit"
          className="self-start rounded bg-brand px-4 py-2 text-brand-foreground"
        >
          {common("save")}
        </button>
      )}

      <div className="flex flex-col gap-0.5 text-xs text-black/40">
        <span>
          {t("createdBy", {
            name: event.created_by_profile?.full_name ?? "",
            date: new Date(event.created_at).toLocaleString(locale),
          })}
        </span>
        {event.updated_at && (
          <span>
            {t("updatedBy", {
              name: event.updated_by_profile?.full_name ?? "",
              date: new Date(event.updated_at).toLocaleString(locale),
            })}
          </span>
        )}
      </div>
      </form>
    </>
  );
}
