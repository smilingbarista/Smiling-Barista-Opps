"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { syncGoogleCalendar } from "@/app/[locale]/kalender/actions";

export function SyncGoogleCalendarButton() {
  const t = useTranslations("calendar");
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<"success" | "error" | null>(null);
  const [syncedCount, setSyncedCount] = useState(0);

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setResult(null);
            try {
              const response = await syncGoogleCalendar();
              setSyncedCount(response.synced);
              setResult("success");
            } catch {
              setResult("error");
            }
          })
        }
        className="no-print rounded border border-black/20 px-3 py-1.5 text-sm disabled:opacity-50"
      >
        {pending ? t("syncingGoogleCalendar") : t("syncGoogleCalendar")}
      </button>
      {result === "success" && (
        <span role="status" className="text-sm text-green-700">
          {t("googleCalendarSynced", { count: syncedCount })}
        </span>
      )}
      {result === "error" && (
        <span role="alert" className="text-sm text-red-700">
          {t("googleCalendarSyncFailed")}
        </span>
      )}
    </div>
  );
}