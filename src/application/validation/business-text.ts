import { z } from "zod";
import { normalizeBusinessText } from "@/lib/business-text.mjs";

/** Performs shared normalization before applying the field's own validation rules. */
export const businessText = z.string().transform(normalizeBusinessText);
