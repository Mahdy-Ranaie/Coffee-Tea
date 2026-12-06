import { normalizeBusinessText } from "@/lib/business-text.mjs";

/** Escapes SQL Server LIKE metacharacters for literal grid search. */
export function gridContains(text: string) {
  return "%" + normalizeBusinessText(text.normalize("NFC")).replace(/[~%_\[]/g, "~$&") + "%";
}
