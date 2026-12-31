import { z } from "zod";
import { catalogManagementCommands } from "./catalog-management";

const expectedState = z
  .string()
  .regex(/^[A-Fa-f0-9]{64}$/)
  .transform((value) => value.toUpperCase());

/** Legacy Unit mutations use the current SQL fields and an exact server-issued state token. */
export const unitWriteSchemas = {
  createUnit: catalogManagementCommands.createUnit.omit({ titleFa: true, titleEn: true }),
  editUnit: catalogManagementCommands.editUnit
    .omit({ expectedRevision: true, titleFa: true, titleEn: true })
    .extend({ expectedState }),
  removeUnit: catalogManagementCommands.removeUnit
    .omit({ expectedRevision: true })
    .extend({ expectedState }),
};

/** Independently authorized staff operations. */
export const unitWriteActions = {
  createUnit: "catalog.units.create",
  editUnit: "catalog.units.update",
  removeUnit: "catalog.units.remove",
} as const;

/** Validated Unit mutation discriminator. */
export type UnitWriteOperation = keyof typeof unitWriteSchemas;
/** Browser input before server validation. */
export type UnitWriteInput<K extends UnitWriteOperation> = z.input<(typeof unitWriteSchemas)[K]>;
