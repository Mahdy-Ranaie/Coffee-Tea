"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import { DemoLabelForm } from "@/features/demo/demo-label-form";
import {
  demoDefaultSort,
  type DemoFilters,
  type DemoQuery,
  type DemoSort,
} from "@/application/dto/demo";
import { demoCategories, demoStatuses, type DemoItem } from "@/domain/entities/demo-item";
import { gridSearchParams } from "@/lib/data-grid-url";
import { createJalaliDateFormatter } from "@/lib/dates";
import type { getMessages } from "@/lib/messages";
import type { Locale } from "@/lib/preferences";
import type { ApiResult } from "@/types/api";
import { gridPageSizes, type GridPage } from "@/types/data-grid";

const queryKey = ["demo", "items"] as const;

const initialRequest: DemoQuery = {
  page: 1,
  pageSize: gridPageSizes[0],
  search: "",
  filters: {},
  sortBy: demoDefaultSort,
  sortOrder: "asc",
};

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
async function fetchPage(request: DemoQuery, signal: AbortSignal) {
  const response = await fetch("/api/v1/demo/items?" + gridSearchParams(request), { signal });
  if (!response.ok) throw new Error("Unable to read demo grid.");
  const payload: ApiResult<GridPage<DemoItem>> = await response.json();
  if (!payload.ok) throw new Error(payload.error.code);
  return payload.data;
}

type Props = {
  labels: Pick<
    ReturnType<typeof getMessages>,
    "grid" | "demo" | "columns" | "categories" | "statuses" | "edit"
  >;
  locale: Locale;
  timeZone: string;
  initialLabel: string;
};

export function DemoExperience({ labels, locale, timeZone, initialLabel }: Props) {
  const [client] = useState(() => new QueryClient());
  const dateFormatter = createJalaliDateFormatter(locale, timeZone);

  return (
    <QueryClientProvider client={client}>
      <ServerDataGrid<DemoItem, DemoSort, DemoFilters>
        label={labels.demo}
        labels={labels.grid}
        locale={locale}
        queryKey={queryKey}
        initialRequest={initialRequest}
        fetchPage={fetchPage}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "code",
            header: labels.columns.code,
            sortBy: "code",
            cell: (row) => <bdi>{row.code}</bdi>,
          },
          {
            key: "name",
            header: labels.columns.name,
            sortBy: "name",
            cell: (row) => <bdi>{row.name}</bdi>,
          },
          {
            key: "category",
            header: labels.columns.category,
            cell: (row) => labels.categories[row.category],
          },
          {
            key: "status",
            header: labels.columns.status,
            cell: (row) => labels.statuses[row.status],
          },
          {
            key: "createdOn",
            header: labels.columns.createdOn,
            sortBy: "createdOn",
            cell: (row) => (
              <time dateTime={row.createdOn}>{dateFormatter.format(new Date(row.createdOn))}</time>
            ),
          },
        ]}
        filters={[
          {
            field: "category",
            label: labels.columns.category,
            options: demoCategories.map((value) => ({ value, label: labels.categories[value] })),
          },
          {
            field: "status",
            label: labels.columns.status,
            options: demoStatuses.map((value) => ({ value, label: labels.statuses[value] })),
          },
        ]}
      />
      <DemoLabelForm labels={labels.edit} initialLabel={initialLabel} gridKey={queryKey} />
    </QueryClientProvider>
  );
}
