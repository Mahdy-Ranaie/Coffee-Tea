import type { ZodError } from "zod";
import type { FieldErrors } from "@/types/api";

/** Groups schema issue codes by field path for transport and form feedback. */
export function validationFields(error: ZodError): FieldErrors {
  const fields = new Map<string, string[]>();
  for (const issue of error.issues) {
    const name = issue.path.join(".") || "request";
    const messages = fields.get(name) ?? [];
    messages.push(issue.message);
    fields.set(name, messages);
  }
  return Object.fromEntries(fields);
}
