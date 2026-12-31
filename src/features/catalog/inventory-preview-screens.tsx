"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { catalogManagementApi } from "./catalog-management-api";
import { getMessages } from "@/lib/messages";
import { resolveLocalizedTitle } from "@/lib/localized-title";
import type { SupplierRow } from "@/application/dto/supplier-management";
import type { CatalogManagementResult } from "@/application/dto/catalog-management";
import type {
  InventoryAllocationRow,
  InventoryBatchRow,
  InventoryMovementRow,
  InventoryStockRow,
  SupplierPreviewRow,
} from "@/application/dto/inventory-preview";
import { inventoryMovementKinds } from "@/application/validation/inventory-preview";
import { Button, buttonStyles } from "@/components/ui/button";
import { CatalogGrid, wireCatalogGrid } from "./catalog-preview-grid";
import { InventoryOperations, PreviewLookup, SupplierOperations } from "./catalog-preview-forms";
import {
  InventoryPreviewEditor,
  SupplierPreviewEditor,
  type InventoryEditorMode,
} from "./inventory-preview-forms";
import { useCatalogFixtures, useCatalogPreview } from "./catalog-preview-provider";

function resultPage<T>(result: CatalogManagementResult<T>) {
  if (!result.ok) throw new Error(result.code);
  return result.data;
}
function selected<T extends string>(choices: readonly T[], value?: string) {
  return choices.find((choice) => choice === value);
}
const inventoryRoute = "/staff/catalog/inventory";
const links = {
  stock: inventoryRoute,
  batches: inventoryRoute + "/batches",
  allocations: inventoryRoute + "/allocations",
  movements: inventoryRoute + "/movements",
} as const;
type InventoryPage = keyof typeof links;

/** Supplier management with a single grid and confirmed lifecycle changes. */
export function SuppliersPreview() {
  const { fixtures, labels, locale, supplierWrites = [] } = useCatalogPreview();
  const [editor, setEditor] = useState<
    | SupplierPreviewRow
    | "create"
    | { liveId: number; transition?: "archiveSupplier" | "restoreSupplier"; opening: number }
  >();
  const opening = useRef(0);
  const liveEditor = editor && editor !== "create" && "liveId" in editor ? editor : undefined;
  const detail = useQuery({
    queryKey: ["catalog-management-detail", "suppliers", liveEditor?.liveId, liveEditor?.opening],
    enabled: !!liveEditor,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: ({ signal }) => {
      if (!liveEditor) throw Error("Missing selected Supplier");
      return catalogManagementApi.supplierDetail(liveEditor.liveId, signal);
    },
  });
  const row = liveEditor
    ? detail.data?.ok
      ? detail.data.data
      : undefined
    : editor && editor !== "create" && "revision" in editor
      ? editor
      : undefined;
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">{labels.suppliers}</h1>
      {(fixtures || supplierWrites.includes("createSupplier")) && (
        <Button variant="positive" onClick={() => setEditor("create")}>
          {labels.create}
        </Button>
      )}
      <SupplierOperations>
        {(submit) => (
          <>
            {liveEditor && !row && (
              <div role="status" className="space-y-2">
                <p>
                  {detail.isPending
                    ? getMessages(locale).grid.loading
                    : detail.data?.ok === false && detail.data.code === "missing"
                      ? labels.missing
                      : labels.failed}
                </p>
                <Button variant="neutral" onClick={() => setEditor(undefined)}>
                  {labels.cancel}
                </Button>
              </div>
            )}
            {editor &&
              (editor === "create" || row) &&
              (liveEditor?.transition && row && "expectedState" in row ? (
                <div className="space-y-2">
                  <p>
                    <bdi>
                      {row.code} - {row.name}
                    </bdi>
                  </p>
                  <p>
                    {liveEditor.transition === "archiveSupplier"
                      ? labels.supplierArchiveImpact
                      : labels.supplierRestoreImpact}
                  </p>
                  <Button
                    variant={liveEditor.transition === "archiveSupplier" ? "remove" : "recover"}
                    onClick={() => {
                      const operation = liveEditor.transition!;
                      submit(
                        operation,
                        { id: row.id, expectedState: row.expectedState },
                        {
                          label: operation === "archiveSupplier" ? labels.archive : labels.restore,
                          detail:
                            row.code +
                            " - " +
                            row.name +
                            " · " +
                            (operation === "archiveSupplier"
                              ? labels.supplierArchiveImpact
                              : labels.supplierRestoreImpact),
                          variant: operation === "archiveSupplier" ? "remove" : "recover",
                          affected: ["suppliers"],
                          after: () => setEditor(undefined),
                        },
                      );
                    }}
                  >
                    {liveEditor.transition === "archiveSupplier" ? labels.archive : labels.restore}
                  </Button>
                  <Button variant="neutral" onClick={() => setEditor(undefined)}>
                    {labels.cancel}
                  </Button>
                </div>
              ) : (
                <SupplierPreviewEditor
                  key={editor === "create" ? editor : row?.id}
                  row={row}
                  submit={submit}
                  close={() => setEditor(undefined)}
                />
              ))}
            <CatalogGrid<SupplierPreviewRow | SupplierRow>
              view="suppliers"
              initialSort="name"
              filters={[
                {
                  field: "active",
                  label: labels.active,
                  options: [
                    { value: "true", label: labels.enabled },
                    { value: "false", label: labels.disabled },
                  ],
                },
              ]}
              rowActionSubject={(row) => row.code}
              columns={[
                {
                  key: "code",
                  header: labels.code,
                  sortBy: "code",
                  cell: (row) => <bdi>{row.code}</bdi>,
                },
                {
                  key: "name",
                  header: labels.name,
                  sortBy: "name",
                  cell: (row) => (
                    <bdi>
                      {"titleFa" in row ? resolveLocalizedTitle(locale, row, row.name) : row.name}
                    </bdi>
                  ),
                },
                {
                  key: "contact",
                  header: labels.contactName,
                  cell: (row) => <bdi>{row.contactName ?? "—"}</bdi>,
                },
                {
                  key: "phone",
                  header: labels.phone,
                  cell: (row) => <bdi>{row.phone ?? "—"}</bdi>,
                },
                {
                  key: "email",
                  header: labels.email,
                  cell: (row) => <bdi>{row.email ?? "—"}</bdi>,
                },
                {
                  key: "active",
                  header: labels.active,
                  sortBy: "active",
                  cell: (row) => (row.active ? labels.enabled : labels.disabled),
                },
              ]}
              rowActions={(row) => {
                const operation = row.active ? "archiveSupplier" : "restoreSupplier";
                return [
                  ...(fixtures || supplierWrites.includes("editSupplier")
                    ? [
                        {
                          id: "edit",
                          label: labels.edit,
                          variant: "update" as const,
                          onSelect: () =>
                            setEditor(
                              "revision" in row && fixtures
                                ? row
                                : { liveId: row.id, opening: ++opening.current },
                            ),
                        },
                      ]
                    : []),
                  ...(fixtures || supplierWrites.includes(operation)
                    ? [
                        {
                          id: "active",
                          label: row.active ? labels.archive : labels.restore,
                          variant: row.active ? ("remove" as const) : ("recover" as const),
                          onSelect: () => {
                            if ("revision" in row && fixtures)
                              submit(
                                operation,
                                { id: row.id, expectedRevision: row.revision },
                                {
                                  label: row.active ? labels.archive : labels.restore,
                                  detail: row.name + " - " + labels.preview,
                                  variant: row.active ? "remove" : "recover",
                                  affected: ["suppliers", "batches"],
                                },
                              );
                            else
                              setEditor({
                                liveId: row.id,
                                transition: operation,
                                opening: ++opening.current,
                              });
                          },
                        },
                      ]
                    : []),
                ];
              }}
              fetchPage={async (q, signal) => {
                const query = {
                  ...wireCatalogGrid(q),
                  sortBy: selected(["name", "code", "active", "id"] as const, q.sortBy),
                  active: selected(["true", "false"] as const, q.filters.active),
                };
                const result = fixtures
                  ? await fixtures.inventory.list("suppliers", query, signal)
                  : await catalogManagementApi.suppliers(query, signal);
                if (!result.ok) throw Error(result.code);
                return result.data;
              }}
            />
          </>
        )}
      </SupplierOperations>
    </section>
  );
}

/** Opens a distinct inventory view while preserving the shared fixture journal across routes. */
export function InventoryPreview({ page }: { page: InventoryPage }) {
  const { labels } = useCatalogPreview();
  const [variant, setVariant] = useState("");
  const [editor, setEditor] = useState<InventoryEditorMode>();
  const enableEditor = page === "stock" || page === "batches";
  const operations: InventoryEditorMode[] =
    page === "stock" ? ["opening", "adjustment"] : ["opening"];
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">{labels[page]}</h1>
      <nav aria-label={labels.stock} className="flex flex-wrap gap-2">
        {Object.entries(links).map(([view, href]) => {
          const key = view as InventoryPage;
          return (
            <Link
              key={view}
              href={href}
              aria-current={page === key ? "page" : undefined}
              className={buttonStyles(page === key ? "update" : "neutral")}
            >
              {labels[key]}
            </Link>
          );
        })}
      </nav>
      <PreviewLookup
        kind="variants"
        name="variantFilter"
        label={labels.variants}
        value={variant}
        onChange={setVariant}
      />
      {enableEditor && (
        <div className="flex flex-wrap gap-2">
          {operations.map((op) => (
            <Button
              key={op}
              variant={op === "opening" ? "positive" : "update"}
              onClick={() => setEditor(op)}
            >
              {labels[op]}
            </Button>
          ))}
        </div>
      )}
      {enableEditor && (
        <InventoryOperations>
          {(submit) =>
            editor && (
              <InventoryPreviewEditor
                key={editor}
                mode={editor}
                submit={submit}
                close={() => setEditor(undefined)}
              />
            )
          }
        </InventoryOperations>
      )}
      {page === "stock" && <StockGrid key={variant} variant={variant} />}
      {page === "batches" && <BatchGrid key={variant} variant={variant} />}
      {page === "allocations" && <AllocationGrid key={variant} variant={variant} />}
      {page === "movements" && <MovementGrid key={variant} variant={variant} />}
    </section>
  );
}

/** Displays variant identity without allowing bidirectional text to reorder the SKU. */
function VariantCell({ row }: { row: { variant: string; sku: string } }) {
  return (
    <>
      <bdi>{row.variant}</bdi> <bdi dir="ltr">({row.sku})</bdi>
    </>
  );
}

/** Shows the business date in the interface locale using the explicitly labeled UTC basis. */
function StockDate({ value, withTime = false }: { value: string | null; withTime?: boolean }) {
  const { locale } = useCatalogPreview();
  if (!value) return "—";
  return (
    <time dateTime={value}>
      {new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        ...(withTime ? { timeStyle: "short" as const } : {}),
        timeZone: "UTC",
      }).format(new Date(value))}
    </time>
  );
}

/** Stock inspection exposes the quantity and FIFO eligibility for each position. */
function StockGrid({ variant }: { variant: string }) {
  const { inventory, labels } = useCatalogFixtures();
  return (
    <CatalogGrid<InventoryStockRow>
      view="stock"
      selected={variant}
      initialSort="variant"
      filters={[
        {
          field: "location",
          label: labels.location,
          options: [
            { value: "central", label: labels.central },
            { value: "seller", label: labels.seller },
          ],
        },
      ]}
      columns={[
        {
          key: "variant",
          header: labels.variants,
          sortBy: "variant",
          cell: (row) => <VariantCell row={row} />,
        },
        { key: "batch", header: labels.batchNumber, cell: (row) => <bdi>{row.batchNumber}</bdi> },
        {
          key: "location",
          header: labels.location,
          cell: (row) => <bdi>{row.seller ?? labels.central}</bdi>,
        },
        {
          key: "remaining",
          header: labels.remaining,
          sortBy: "remaining",
          cell: (row) => (
            <>
              <bdi>{row.remaining}</bdi> <bdi>{row.baseUnit}</bdi>
            </>
          ),
        },
        {
          key: "received",
          header: labels.receivedOn,
          sortBy: "received",
          cell: (row) => <StockDate value={row.receivedAt} />,
        },
        {
          key: "expiry",
          header: labels.expiresOn,
          cell: (row) => <StockDate value={row.expiresAt} />,
        },
        {
          key: "available",
          header: labels.active,
          cell: (row) =>
            row.eligible && row.remaining !== "0" ? labels.eligibleStock : labels.ineligibleStock,
        },
      ]}
      fetchPage={async (q, signal) =>
        resultPage(
          await inventory.list(
            "stock",
            {
              ...wireCatalogGrid(q),
              variantId: variant || undefined,
              sortBy: selected(["variant", "received", "remaining", "id"] as const, q.sortBy),
              location: selected(["central", "seller"] as const, q.filters.location),
            },
            signal,
          ),
        )
      }
    />
  );
}

/** Shows immutable batch provenance, time and original unit cost. */
function BatchGrid({ variant }: { variant: string }) {
  const { inventory, locale, labels } = useCatalogFixtures();
  const format = new Intl.NumberFormat(locale);
  return (
    <CatalogGrid<InventoryBatchRow>
      view="batches"
      selected={variant}
      initialSort="received"
      filters={[]}
      columns={[
        { key: "batch", header: labels.batchNumber, cell: (row) => <bdi>{row.batchNumber}</bdi> },
        {
          key: "variant",
          header: labels.variants,
          sortBy: "variant",
          cell: (row) => <VariantCell row={row} />,
        },
        {
          key: "supplier",
          header: labels.suppliers,
          cell: (row) => <bdi>{row.supplier || "—"}</bdi>,
        },
        {
          key: "received",
          header: labels.receivedOn,
          sortBy: "received",
          cell: (row) => <StockDate value={row.receivedAt} />,
        },
        {
          key: "expiry",
          header: labels.expiresOn,
          cell: (row) => <StockDate value={row.expiresAt} />,
        },
        {
          key: "cost",
          header: labels.cost,
          cell: (row) => <bdi>{format.format(BigInt(row.costPerBaseUnit))}</bdi>,
        },
      ]}
      fetchPage={async (q, signal) =>
        resultPage(
          await inventory.list(
            "batches",
            {
              ...wireCatalogGrid(q),
              variantId: variant || undefined,
              sortBy: selected(["variant", "received", "id"] as const, q.sortBy),
            },
            signal,
          ),
        )
      }
    />
  );
}

/** Renders seller allocation balances derived from the same posting journal as central stock. */
function AllocationGrid({ variant }: { variant: string }) {
  const { inventory, labels } = useCatalogFixtures();
  return (
    <CatalogGrid<InventoryAllocationRow>
      view="allocations"
      selected={variant}
      initialSort="seller"
      filters={[]}
      columns={[
        {
          key: "seller",
          header: labels.seller,
          sortBy: "seller",
          cell: (row) => <bdi>{row.seller}</bdi>,
        },
        {
          key: "variant",
          header: labels.variants,
          sortBy: "variant",
          cell: (row) => <VariantCell row={row} />,
        },
        { key: "batch", header: labels.batchNumber, cell: (row) => <bdi>{row.batchNumber}</bdi> },
        {
          key: "remaining",
          header: labels.remaining,
          sortBy: "remaining",
          cell: (row) => (
            <>
              <bdi>{row.remaining}</bdi> <bdi>{row.baseUnit}</bdi>
            </>
          ),
        },
        {
          key: "expiry",
          header: labels.expiresOn,
          cell: (row) => <StockDate value={row.expiresAt} />,
        },
        {
          key: "eligible",
          header: labels.active,
          cell: (row) =>
            row.eligible && row.remaining !== "0" ? labels.eligibleStock : labels.ineligibleStock,
        },
      ]}
      fetchPage={async (q, signal) =>
        resultPage(
          await inventory.list(
            "allocations",
            {
              ...wireCatalogGrid(q),
              variantId: variant || undefined,
              sortBy: selected(["seller", "variant", "remaining", "id"] as const, q.sortBy),
            },
            signal,
          ),
        )
      }
    />
  );
}

/** Shows immutable paired postings with transaction IDs, reasons, timestamps and costs. */
function MovementGrid({ variant }: { variant: string }) {
  const { inventory, locale, labels } = useCatalogFixtures();
  const format = new Intl.NumberFormat(locale);
  return (
    <CatalogGrid<InventoryMovementRow>
      view="movements"
      selected={variant}
      initialSort="occurred"
      filters={[
        {
          field: "kind",
          label: labels.kind,
          options: inventoryMovementKinds.map((value) => ({ value, label: labels[value] })),
        },
      ]}
      columns={[
        { key: "transaction", header: labels.transaction, cell: (row) => row.transactionId },
        { key: "kind", header: labels.kind, cell: (row) => labels[row.kind] },
        {
          key: "variant",
          header: labels.variants,
          sortBy: "variant",
          cell: (row) => <VariantCell row={row} />,
        },
        { key: "batch", header: labels.batchNumber, cell: (row) => <bdi>{row.batchNumber}</bdi> },
        {
          key: "location",
          header: labels.location,
          cell: (row) => <bdi>{row.seller ?? labels.central}</bdi>,
        },
        {
          key: "quantity",
          header: labels.quantity,
          sortBy: "quantity",
          cell: (row) => (
            <>
              <bdi>{row.quantity}</bdi> {row.direction === "in" ? labels.inbound : labels.outbound}
            </>
          ),
        },
        {
          key: "cost",
          header: labels.movementCost,
          cell: (row) => <bdi>{format.format(BigInt(row.cost))}</bdi>,
        },
        { key: "reason", header: labels.reason, cell: (row) => <bdi>{row.reason}</bdi> },
        {
          key: "occurred",
          header: labels.occurredAt,
          sortBy: "occurred",
          cell: (row) => <StockDate value={row.occurredAt} withTime />,
        },
      ]}
      fetchPage={async (q, signal) =>
        resultPage(
          await inventory.list(
            "movements",
            {
              ...wireCatalogGrid(q),
              variantId: variant || undefined,
              sortBy: selected(["occurred", "variant", "quantity", "id"] as const, q.sortBy),
              kind: selected(inventoryMovementKinds, q.filters.kind),
            },
            signal,
          ),
        )
      }
    />
  );
}
