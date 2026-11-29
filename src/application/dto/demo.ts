import type { DemoCategory, DemoStatus } from "@/domain/entities/demo-item";
import type { GridRequest } from "@/types/data-grid";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export const demoSample = { id: 1, code: "PF-001" } as const;
export const demoSortFields = ["id", "code", "name", "createdOn"] as const;
export const demoDefaultSort = demoSortFields[0];

/** Allowed catalog sort fields exposed by the demo grid. */
export type DemoSort = (typeof demoSortFields)[number];
/** Optional category and status filters allowed on demo rows. */
export type DemoFilters = { category: DemoCategory; status: DemoStatus };
/** Validated demo list request with bounded grid pagination. */
export type DemoQuery = GridRequest<DemoSort, DemoFilters>;

/** Validated replacement text for the editable sample label. */
export type DemoLabelUpdate = { label: string };
