"use client";

import { Button } from "@/components/ui/button";
import { getMessages } from "@/lib/messages";
import { locales, resolvePreference } from "@/lib/preferences";
import { useFormReady } from "@/lib/use-form-ready";

/** Offers retry without disclosing order data or the underlying exception. */
export default function HistoryError({ retry }: { retry: () => void }) {
  const ready = useFormReady();
  const locale = resolvePreference(locales, ready ? document.documentElement.lang : undefined);
  const { grid } = getMessages(locale);
  return (
    <div className="space-y-3">
      <p role="alert">{grid.error}</p>
      <Button onClick={retry}>{grid.refresh}</Button>
    </div>
  );
}
