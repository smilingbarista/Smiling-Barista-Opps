"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { importWorkshops } from "@/app/[locale]/kalender/actions";

export function ImportGoogleWorkshopsButton() {
  const t = useTranslations("calendar");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<"success" | "config" | "error" | null>(null);
  const [importedCount, setImportedCount] = useState(0);

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setResult(null);
            try {
              const response = await importWorkshops();
              setImportedCount(response.imported);
              setResult(response.googleConfigured ? "success" : "config");
              router.refresh();
            } catch {
              setResult("error");
            }
          })
        }
        className="no-print rounded border border-black/20 px-3 py-1.5 text-sm disabled:opacity-50"
      >
        {pending ? t("importingGoogleWorkshops") : t("importGoogleWorkshops")}
      </button>
      {(result === "success" || result === "config") && (
        <span role="status" className="text-sm text-green-700">
          {t("googleWorkshopsImported", { count: importedCount })}
        </span>
      )}
      {result === "config" && (
        <span role="alert" className="text-sm text-amber-700">
          {t("googleCalendarNotConfigured")}
        </span>
      )}
      {result === "error" && (
        <span role="alert" className="text-sm text-red-700">
          {t("googleWorkshopsImportFailed")}
        </span>
      )}
    </div>
  );
}