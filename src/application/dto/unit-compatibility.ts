import type { z } from "zod";
import type { unitCompatibilityQuery } from "../validation/unit-compatibility";

/** Owner-approved directed pair projection. Factors belong to individual Variant conversions. */
export type UnitCompatibilityRow = {
  baseUnitId: number;
  baseCode: string;
  baseLabel: string;
  sellingUnitId: number;
  sellingCode: string;
  sellingLabel: string;
};

/** Validated and bounded compatibility collection request. */
export type UnitCompatibilityReadQuery = z.output<typeof unitCompatibilityQuery>;
/** Browser-safe query parameters for the read-only compatibility endpoint. */
export type UnitCompatibilityQuery = z.input<typeof unitCompatibilityQuery>;
