// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export const demoCategories = ["coffee", "tea"] as const;
export const demoStatuses = ["available", "unavailable"] as const;

export type DemoCategory = (typeof demoCategories)[number];
export type DemoStatus = (typeof demoStatuses)[number];

export type DemoItem = Readonly<{
  id: number;
  code: string;
  name: string;
  category: DemoCategory;
  status: DemoStatus;
  createdOn: string;
}>;
