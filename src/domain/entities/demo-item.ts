// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export const demoCategories = ["coffee", "tea"] as const;
export const demoStatuses = ["available", "unavailable"] as const;

/** Available catalog categories used by demo grid filters. */
export type DemoCategory = (typeof demoCategories)[number];
/** Activity state exposed for demo catalog filtering. */
export type DemoStatus = (typeof demoStatuses)[number];

/** Read-only demo catalog record used to exercise the shared grid and label editor. */
export type DemoItem = Readonly<{
  id: number;
  code: string;
  name: string;
  category: DemoCategory;
  status: DemoStatus;
  createdOn: string;
}>;
