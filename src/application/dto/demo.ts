import type { DemoCategory, DemoStatus } from "@/domain/entities/demo-item";
import type { GridRequest } from "@/types/data-grid";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export const demoSample = { id: 1, code: "PF-001" } as const;
export const demoSortFields = ["id", "code", "name", "createdOn"] as const;
export const demoDefaultSort = demoSortFields[0];

export type DemoSort = (typeof demoSortFields)[number];
export type DemoFilters = { category: DemoCategory; status: DemoStatus };
export type DemoQuery = GridRequest<DemoSort, DemoFilters>;

export type DemoLabelUpdate = { label: string };
