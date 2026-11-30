"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/** Enables client-only form interactions after the document has hydrated. */
export function useFormReady() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
