// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: SUPPLIER-UI-001 - Replace this temporary adapter with the approved /api/v1 supplier operation after API, authorization and persistence approval.
// TODO: INV-UI-001 - Replace this temporary adapter with the approved /api/v1 inventory operation after API, authorization and persistence approval.
import { z } from "zod";
import type {
  CatalogLookupOption,
  CatalogManagementAdapter,
  CatalogManagementResult,
} from "@/application/dto/catalog-management";
import type {
  InventoryBatchRow,
  InventoryMovementRow,
  InventoryPreviewAdapter,
  InventoryPreviewCommand,
  InventoryStockRow,
  SupplierPreviewRow,
} from "@/application/dto/inventory-preview";
import { gridQueryFields } from "@/application/validation/grid-query";
import { validationFields } from "@/application/validation/errors";
import {
  inventoryPreviewCommands as commands,
  inventoryPreviewQueries as queries,
} from "@/application/validation/inventory-preview";
import { quantityScale, roundAmount, scaledDecimal } from "@/domain/services/order-arithmetic";
import { normalizeTitleSearch, resolveLocalizedTitle } from "@/lib/localized-title";
import type { Locale } from "@/lib/preferences";

type Batch = Omit<InventoryBatchRow, "supplier" | "variant" | "sku">;
type Posting = Omit<InventoryMovementRow, "variant" | "sku" | "batchNumber" | "seller">;
type Leg = Pick<Posting, "batchId" | "sellerId" | "direction"> & { amount: bigint };
type Result = CatalogManagementResult<{ id: number }>;

/** Approved fixture projections. The journal is the source of all preview balances. */
export type InventoryPreviewFixtures = {
  suppliers: SupplierPreviewRow[];
  sellers: CatalogLookupOption[];
  batches: Omit<InventoryBatchRow, "supplier" | "variant" | "sku">[];
  postings: Omit<InventoryMovementRow, "variant" | "sku" | "batchNumber" | "seller">[];
};

const lookupQuery = z.strictObject(gridQueryFields);
const maxCost = 9223372036854775807n;
const maxQuantity = 9999999999999999n;
const stableId = (rows: readonly { id: number }[]) => Math.max(0, ...rows.map(({ id }) => id)) + 1;
const success = <T>(data: T): CatalogManagementResult<T> => ({ ok: true, data });

function failure(
  code: "invalid" | "missing" | "conflict" | "blocked",
  field: string,
  reason: string = code,
) {
  return { ok: false as const, code, fields: { [field]: [reason] } };
}
function validated<S extends z.ZodType, T>(
  schema: S,
  handle: (input: z.output<S>) => CatalogManagementResult<T>,
) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input);
    return parsed.success
      ? handle(parsed.data)
      : {
          ok: false as const,
          code: "invalid" as const,
          fields: validationFields(parsed.error),
        };
  };
}
function decimal(value: bigint) {
  const fraction = String(value % quantityScale)
    .padStart(3, "0")
    .replace(/0+$/, "");
  return String(value / quantityScale) + (fraction ? "." + fraction : "");
}
function matches(search: string, ...values: string[]) {
  const term = normalizeTitleSearch(search);
  return !term || values.some((value) => normalizeTitleSearch(value).includes(term));
}

/** Creates an isolated preview journal. Posting is synchronous and commits only complete transactions. */
export function createInventoryPreview(
  fixtures: InventoryPreviewFixtures,
  catalog: Pick<CatalogManagementAdapter, "variant" | "unit">,
  locale: Locale,
  actorId: number,
  clock = () => new Date().toISOString(),
): InventoryPreviewAdapter {
  const { suppliers, sellers, batches, postings } = structuredClone(fixtures);
  let version = 0;
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  const batchById = (id: number) => batches.find((batch) => batch.id === id);
  const sellerById = (id: number | null) => sellers.find((seller) => seller.id === id);
  const variant = (id: number) => {
    const result = catalog.variant(id);
    return result.ok ? result.data : undefined;
  };
  const variantText = (id: number) => {
    const row = variant(id);
    return {
      variant: row ? resolveLocalizedTitle(locale, row, row.name) : "",
      sku: row?.sku ?? "",
      baseUnit: row?.baseUnitLabel ?? "",
    };
  };
  const eligible = (batch: Batch, at: string) =>
    batch.receivedAt <= at && (batch.expiresAt === null || batch.expiresAt > at);
  const positions = () => {
    const byPosition = new Map<string, { first: Posting; balance: bigint; version: number }>();
    for (const entry of postings) {
      const key = entry.batchId + ":" + entry.sellerId;
      const current = byPosition.get(key) ?? { first: entry, balance: 0n, version: 0 };
      current.balance += scaledDecimal(entry.quantity, 3) * (entry.direction === "in" ? 1n : -1n);
      current.version++;
      byPosition.set(key, current);
    }
    return [...byPosition.values()];
  };
  const stock = (at: string) =>
    positions().flatMap(({ first, balance, version: allocationVersion }) => {
      const batch = batchById(first.batchId);
      if (!batch) return [];
      const row: InventoryStockRow = {
        id: first.id,
        batchId: batch.id,
        variantId: batch.variantId,
        sellerId: first.sellerId,
        ...variantText(batch.variantId),
        batchNumber: batch.batchNumber,
        seller: sellerById(first.sellerId)?.label ?? null,
        remaining: decimal(balance),
        receivedAt: batch.receivedAt,
        expiresAt: batch.expiresAt,
        eligible: eligible(batch, at),
      };
      return [{ row, allocationId: first.allocationId, allocationVersion }];
    });
  function grid<Row extends { id: number }>(
    rows: Row[],
    q: { page: number; pageSize: number; sortOrder: "asc" | "desc" },
    sortValue: (row: Row) => string | number | bigint,
  ) {
    rows.sort((a, b) => {
      const first = sortValue(a);
      const second = sortValue(b);
      const order =
        typeof first === "string" || typeof second === "string"
          ? collator.compare(String(first), String(second))
          : Number(first > second) - Number(first < second);
      return (q.sortOrder === "desc" ? -order : order) || a.id - b.id;
    });
    const { page, pageSize } = q;
    return success({
      items: rows.slice((page - 1) * pageSize, page * pageSize),
      total: rows.length,
      page,
      pageSize,
      totalPages: Math.ceil(rows.length / pageSize),
    });
  }
  const readers = {
    suppliers: validated(queries.suppliers, (q) =>
      grid(
        suppliers
          .filter(
            (s) =>
              (q.active === undefined || s.active === (q.active === "true")) &&
              matches(q.search, s.code, s.name, s.contactName ?? "", s.phone ?? "", s.email ?? ""),
          )
          .map((row) => ({ ...row })),
        q,
        (row) => (q.sortBy === "active" ? Number(row.active) : row[q.sortBy]),
      ),
    ),
    stock: validated(queries.stock, (q) =>
      grid(
        stock(clock())
          .map(({ row }) => row)
          .filter(
            (row) =>
              (q.variantId === undefined || row.variantId === q.variantId) &&
              (q.location === undefined ||
                (q.location === "central") === (row.sellerId === null)) &&
              matches(q.search, row.variant, row.sku, row.batchNumber, row.seller ?? ""),
          ),
        q,
        (row) =>
          q.sortBy === "remaining"
            ? scaledDecimal(row.remaining, 3)
            : q.sortBy === "received"
              ? row.receivedAt
              : row[q.sortBy],
      ),
    ),
    batches: validated(queries.batches, (q) => {
      const rows = batches
        .filter((row) => q.variantId === undefined || row.variantId === q.variantId)
        .map((row): InventoryBatchRow => ({
          ...row,
          ...variantText(row.variantId),
          supplier: suppliers.find(({ id }) => id === row.supplierId)?.name ?? "",
        }))
        .filter((row) => matches(q.search, row.batchNumber, row.sku, row.variant, row.supplier));
      return grid(rows, q, (row) => (q.sortBy === "received" ? row.receivedAt : row[q.sortBy]));
    }),
    allocations: validated(queries.allocations, (q) => {
      const rows = stock(clock())
        .flatMap(({ row, allocationId, allocationVersion }) =>
          row.sellerId === null || allocationId === null || row.seller === null
            ? []
            : [
                {
                  ...row,
                  id: allocationId,
                  sellerId: row.sellerId,
                  seller: row.seller,
                  version: String(allocationVersion),
                },
              ],
        )
        .filter(
          (row) =>
            (q.variantId === undefined || row.variantId === q.variantId) &&
            matches(q.search, row.variant, row.sku, row.batchNumber, row.seller),
        );
      return grid(rows, q, (row) =>
        q.sortBy === "remaining" ? scaledDecimal(row.remaining, 3) : row[q.sortBy],
      );
    }),
    movements: validated(queries.movements, (q) => {
      const rows = postings
        .filter(
          (row) =>
            (q.kind === undefined || row.kind === q.kind) &&
            (q.variantId === undefined || row.variantId === q.variantId),
        )
        .map((row): InventoryMovementRow => ({
          ...row,
          ...variantText(row.variantId),
          batchNumber: batchById(row.batchId)?.batchNumber ?? "",
          seller: sellerById(row.sellerId)?.label ?? null,
        }))
        .filter((row) =>
          matches(
            q.search,
            row.variant,
            row.sku,
            row.batchNumber,
            row.seller ?? "",
            row.reason,
            row.kind,
            String(row.transactionId),
          ),
        );
      return grid(rows, q, (row) =>
        q.sortBy === "quantity"
          ? scaledDecimal(row.quantity, 3)
          : q.sortBy === "occurred"
            ? row.occurredAt
            : row[q.sortBy],
      );
    }),
  };

  function checkQuantity(variantId: number, amount: bigint) {
    const data = variant(variantId);
    const unit = data && catalog.unit(data.baseUnitId);
    return !!unit && unit.ok && amount % 10n ** BigInt(3 - unit.data.maxDecimals) === 0n;
  }
  function commit(
    legs: Leg[],
    kind: InventoryMovementRow["kind"],
    reason: string,
    at: string,
    opening?: Batch,
  ): Result {
    const transactionId = Math.max(0, ...postings.map((row) => row.transactionId)) + 1;
    const firstId = stableId(postings);
    const staged: Posting[] = [];
    for (const leg of legs) {
      const batch = opening?.id === leg.batchId ? opening : batchById(leg.batchId);
      if (!batch) return failure("missing", "batchId");
      const prior = [...postings, ...staged].filter(
        (row) => row.batchId === leg.batchId && row.sellerId === leg.sellerId,
      );
      const balance = prior.reduce(
        (qty, row) => qty + (row.direction === "in" ? 1n : -1n) * scaledDecimal(row.quantity, 3),
        0n,
      );
      const resulting = balance + (leg.direction === "in" ? leg.amount : -leg.amount);
      if (resulting < 0n) return failure("blocked", "quantity", "inventory_insufficient");
      const cost = roundAmount(leg.amount * BigInt(batch.costPerBaseUnit), quantityScale);
      if (resulting > maxQuantity || cost > maxCost)
        return failure("invalid", "quantity", "inventory_overflow");
      staged.push({
        id: firstId + staged.length,
        transactionId,
        actorId,
        batchId: batch.id,
        variantId: batch.variantId,
        sellerId: leg.sellerId,
        allocationId: prior[0]?.allocationId ?? null,
        direction: leg.direction,
        quantity: decimal(leg.amount),
        unitCost: batch.costPerBaseUnit,
        cost: String(cost),
        kind,
        orderId: null,
        reason,
        occurredAt: at,
      });
    }
    if (opening) batches.push(opening);
    postings.push(...staged);
    version++;
    return success({ id: transactionId });
  }
  const handlers: Record<InventoryPreviewCommand, (input: unknown) => Result> = {
    createSupplier: validated(commands.createSupplier, (q) => {
      if (suppliers.some(({ code }) => code === q.code))
        return failure("conflict", "code", "supplier_duplicate");
      const id = stableId(suppliers);
      suppliers.push({ ...q, id, revision: 0, email: q.email ?? null, active: true });
      return success({ id });
    }),
    editSupplier: validated(commands.editSupplier, (q) => {
      const row = suppliers.find(({ id }) => id === q.id);
      if (!row) return failure("missing", "id");
      if (row.revision !== q.expectedRevision) return failure("conflict", "expectedRevision");
      Object.assign(row, {
        name: q.name,
        contactName: q.contactName,
        phone: q.phone,
        email: q.email === undefined ? row.email : q.email,
        revision: row.revision + 1,
      });
      return success({ id: row.id });
    }),
    setSupplierActive: validated(commands.setSupplierActive, (q) => {
      const row = suppliers.find(({ id }) => id === q.id);
      if (!row) return failure("missing", "id");
      if (row.revision !== q.expectedRevision) return failure("conflict", "expectedRevision");
      row.active = q.active;
      row.revision++;
      return success({ id: row.id });
    }),
    openingStock: validated(commands.openingStock, (q) => {
      if (q.expectedRevision !== version) return failure("conflict", "expectedRevision");
      if (!variant(q.variantId)?.active) return failure("missing", "variantId");
      if (!checkQuantity(q.variantId, q.quantity))
        return failure("invalid", "quantity", "inventory_unit_precision");
      if (q.supplierId !== null && !suppliers.some((row) => row.id === q.supplierId && row.active))
        return failure("missing", "supplierId");
      if (batches.some((row) => row.variantId === q.variantId && row.batchNumber === q.batchNumber))
        return failure("conflict", "batchNumber", "inventory_duplicate_batch");
      const now = clock();
      const batch = {
        id: stableId(batches),
        batchNumber: q.batchNumber,
        variantId: q.variantId,
        supplierId: q.supplierId,
        receivedAt: q.receivedOn + "T00:00:00.000Z",
        expiresAt: q.expiresOn ? q.expiresOn + "T00:00:00.000Z" : null,
        costPerBaseUnit: String(q.cost),
      };
      if (batch.receivedAt > now) return failure("invalid", "receivedOn", "inventory_dates");
      return commit(
        [{ batchId: batch.id, sellerId: null, direction: "in", amount: q.quantity }],
        "opening",
        q.reason,
        now,
        batch,
      );
    }),
    adjustStock: validated(commands.adjustStock, (q) => {
      if (q.expectedRevision !== version) return failure("conflict", "expectedRevision");
      const batch = batchById(q.batchId);
      if (!batch) return failure("missing", "batchId");
      if (q.sellerId !== null && !sellerById(q.sellerId)) return failure("missing", "sellerId");
      if (!checkQuantity(batch.variantId, q.quantity))
        return failure("invalid", "quantity", "inventory_unit_precision");
      const now = clock();
      if (q.adjustment === "expiry" && (batch.expiresAt === null || batch.expiresAt > now))
        return failure("invalid", "adjustment", "inventory_not_expired");
      if (q.adjustment === "increase" && !eligible(batch, now))
        return failure("blocked", "batchId", "inventory_batch_ineligible");
      // Positive adjustments apply only to an existing position.
      if (!postings.some((row) => row.batchId === q.batchId && row.sellerId === q.sellerId))
        return failure("missing", "sellerId");
      return commit(
        [
          {
            batchId: q.batchId,
            sellerId: q.sellerId,
            direction: q.adjustment === "increase" ? "in" : "out",
            amount: q.quantity,
          },
        ],
        q.adjustment,
        q.reason,
        now,
      );
    }),
  };

  return {
    list: (async (view, input, signal) => {
      signal?.throwIfAborted();
      return readers[view](input);
    }) as InventoryPreviewAdapter["list"],
    async lookup(kind, search, page = 1, signal) {
      signal?.throwIfAborted();
      const rows: CatalogLookupOption[] =
        kind === "sellers"
          ? sellers
          : kind === "suppliers"
            ? suppliers
                .filter(({ active }) => active)
                .map(({ id, code, name }) => ({
                  id,
                  code,
                  label: name,
                  titleFa: null,
                  titleEn: null,
                }))
            : batches.map(({ id, batchNumber, variantId }) => ({
                id,
                code: batchNumber,
                label: batchNumber + " — " + variantText(variantId).variant,
                titleFa: null,
                titleEn: null,
              }));
      return validated(lookupQuery, (q) =>
        grid(
          rows
            .filter((row) => matches(q.search, row.label, row.code ?? ""))
            .map((row) => ({ ...row })),
          q,
          ({ label }) => label,
        ),
      )({ search, page: String(page), pageSize: "25" });
    },
    revision: () => version,
    execute: (op, input) =>
      Object.hasOwn(handlers, op) ? handlers[op](input) : failure("invalid", "operation"),
  };
}
