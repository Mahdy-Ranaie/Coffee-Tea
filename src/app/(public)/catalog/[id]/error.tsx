"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { getMessages } from "@/lib/messages";
import { locales, resolvePreference } from "@/lib/preferences";

const subscribe = () => () => undefined;

/** Allows a fresh request while keeping server error details private. */
export default function ProductError({ retry }: { retry: () => void }) {
  const locale = useSyncExternalStore(
    subscribe,
    () => resolvePreference(locales, document.documentElement.lang),
    () => locales[0],
  );
  const { grid } = getMessages(locale);
  return (
    <div className="space-y-3">
      <p role="alert">{grid.error}</p>
      <Button onClick={retry}>{grid.refresh}</Button>
    </div>
  );
}
