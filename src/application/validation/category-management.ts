import { z } from "zod";
import { catalogManagementCommands } from "./catalog-management";

const expectedState = z
  .string()
  .regex(/^[A-Fa-f0-9]{64}$/)
  .transform((value) => value.toUpperCase());

/** Legacy live commands. Title writes require the separately deployed title-aware contract. */
export const categoryWriteSchemas = {
  createCategory: catalogManagementCommands.createCategory.omit({ titleFa: true, titleEn: true }),
  editCategory: catalogManagementCommands.editCategory
    .omit({ expectedRevision: true, titleFa: true, titleEn: true })
    .extend({ expectedState }),
  moveCategory: catalogManagementCommands.moveCategory
    .omit({ expectedRevision: true })
    .extend({ expectedState }),
};

/** Independent write authority for each confirmed category command. */
export const categoryWriteActions = {
  createCategory: "catalog.categories.create",
  editCategory: "catalog.categories.update",
  moveCategory: "catalog.categories.move",
} as const;

/** Validated category command discriminator. */
export type CategoryWriteOperation = keyof typeof categoryWriteSchemas;
/** Browser input before server validation and normalization. */
export type CategoryWriteInput<K extends CategoryWriteOperation> = z.input<
  (typeof categoryWriteSchemas)[K]
>;
/** Server-normalized command parameters. */
export type CategoryWriteData<K extends CategoryWriteOperation> = z.output<
  (typeof categoryWriteSchemas)[K]
>;
