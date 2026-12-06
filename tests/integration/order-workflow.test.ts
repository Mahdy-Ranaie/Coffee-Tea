import { AccountType } from "@/domain/entities/account";
import { orderStatuses } from "@/domain/entities/order";
import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import type {
  OrderActor,
  OrderCommandName,
  OrderDraftInput,
  OrderQuery,
} from "@/application/dto/orders";
import { OrderPricingService } from "@/application/services/order-pricing-service";
import { OrderService } from "@/application/services/order-service";
import { availableStock, orderShortages, deductFifo } from "@/application/services/order-stock";
import {
  JsonOrderCatalogRepository,
  JsonOrderReadRepository,
} from "@/infrastructure/persistence/repositories/json/order-repositories";
import { JsonOrderStore } from "@/infrastructure/persistence/repositories/json/order-store";
import { JsonCustomerDashboardRepository } from "@/infrastructure/persistence/repositories/json/customer-dashboard-repository";
import { JsonUnitOfWork } from "@/infrastructure/persistence/unit-of-work/json-unit-of-work";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const seller: OrderActor = {
  accountType: AccountType.STAFF,
  isActive: true,
  id: 2,
  name: "Development Seller A",
  actions: new Set([
    "order.list",
    "order.detail",
    "order.dashboard",
    "order.editorOptions",
    "order.quote",
    "order.create",
    "order.edit",
    "order.accept",
    "order.submit",
    "order.cancel",
    "order.invoice",
  ]),
};
const otherSeller: OrderActor = {
  accountType: AccountType.STAFF,
  isActive: true,
  id: 3,
  name: "Development Seller B",
  actions: seller.actions,
};
const administrator: OrderActor = {
  accountType: AccountType.STAFF,
  isActive: true,
  id: 1,
  name: "Development Admin",
  actions: new Set([
    "order.manageList",
    "order.filterOptions",
    "order.detail",
    "order.confirm",
    "order.process",
    "order.ready",
    "order.complete",
    "order.cancel",
    "order.invoice",
  ]),
};
const now = () => "2026-11-28T12:00:00.000Z";
const cache = resolve(".cache");
const prefix = "order-tests-";
const filesystemTimeout = 30_000;
const zero = { kind: "percent", value: "0" } as const;
const baseQuery = { page: 1, pageSize: 10, search: "", sortOrder: "asc", filters: {} } as const;
const orderQuery: OrderQuery = { ...baseQuery, sortBy: "number" };

let runtime: string;
let store: JsonOrderStore;
let service: OrderService;
const compose = (source: JsonOrderStore) =>
  new OrderService(
    (owner) =>
      new JsonOrderReadRepository(source, owner, "Asia/Tehran", async () => [seller, otherSeller]),
    new JsonOrderCatalogRepository(source, now),
    new JsonUnitOfWork(source),
    new OrderPricingService(),
    now,
  );

function draft(quantity = "1.25"): OrderDraftInput {
  return {
    customerId: 1,
    lines: [{ variantId: 101, unitId: "kg", quantity, discount: { kind: "percent", value: "10" } }],
    orderDiscount: { kind: "fixed", value: "5000" },
    useCustomerOffer: false,
    notes: "",
  };
}

function command(actor: OrderActor, id: string, action: OrderCommandName, revision = 1) {
  return service.command(actor, id, {
    action,
    revision,
    note: "Recorded for order workflow testing.",
  });
}

async function prepare(id: string) {
  await command(seller, id, "accept");
  await command(seller, id, "submit");
  for (const action of ["confirm", "process", "ready"] as const)
    await command(administrator, id, action);
}

it(
  "shows an accepted pending order only to its customer and keeps drafts private",
  async () => {
    const dashboard = new JsonCustomerDashboardRepository(store);
    const order = await service.create(seller, draft());
    expect((await dashboard.readDashboard(1))?.orders).toEqual([]);
    await command(seller, order.id, "accept");
    expect((await dashboard.readDashboard(1))?.orders).toEqual([]);
    await command(seller, order.id, "submit");
    expect((await dashboard.readDashboard(1))?.orders).toMatchObject([{ status: "PENDING" }]);
    expect((await dashboard.readDashboard(2))?.orders).toEqual([]);
    await command(seller, order.id, "cancel");
    expect((await dashboard.readDashboard(1))?.orders).toMatchObject([{ status: "CANCELLED" }]);
    const privateDraft = await service.create(seller, draft());
    await command(seller, privateDraft.id, "cancel");
    expect((await dashboard.readDashboard(1))?.orders).toHaveLength(1);
  },
  filesystemTimeout,
);

beforeEach(async () => {
  await mkdir(cache, { recursive: true });
  runtime = await mkdtemp(join(cache, prefix));
  store = new JsonOrderStore(runtime);
  service = compose(store);
});

afterEach(async () => {
  const target = resolve(runtime);
  if (dirname(target) !== cache || !basename(target).startsWith(prefix))
    throw new Error("Invalid test runtime path.");
  await rm(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
});

describe("seller customer order workflow", () => {
  it("searches and pages the registered customer and variant catalogs", async () => {
    for (const search of ["C-1001", "Maple", "09001000100", "Maple Coffee House"]) {
      const page = await service.customers(seller, { ...baseQuery, search, sortBy: "code" });
      expect(page.items).toHaveLength(1);
      expect(page.items[0]).toMatchObject({
        id: 1,
        type: "business",
        group: "Wholesale",
        debt: "1800000",
        creditWarning: true,
        offerBps: 500,
      });
      expect(page.items[0]).not.toHaveProperty("mobile");
    }
    const second = await service.customers(seller, { ...baseQuery, page: 2, sortBy: "code" });
    expect(second).toMatchObject({ total: 16, totalPages: 2 });
    expect(second.items).toHaveLength(6);
    const businesses = await service.customers(seller, {
      ...baseQuery,
      sortBy: "group",
      filters: { type: "business", group: "wHOLESALE" },
    });
    expect(businesses.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: 1 })]));
    expect(
      businesses.items.every(({ type, group }) => type === "business" && group === "Wholesale"),
    ).toBe(true);
    const products = await service.products(seller, 1, {
      ...baseQuery,
      search: "62000000100",
      sortBy: "sku",
      filters: { category: "cOFFEE" },
    });
    expect(products.items).toEqual([
      expect.objectContaining({ id: 101, sku: "CF-HOUSE-M", allocatedMilli: "4000000" }),
    ]);
    expect(products.items[0].units).toContainEqual(
      expect.objectContaining({ id: "kg", price: "775000", priceSource: "fixed" }),
    );
    const productPage = await service.products(seller, 1, { ...baseQuery, sortBy: "sku", page: 2 });
    expect(productPage.total).toBe(12);
    expect(productPage.items).toHaveLength(2);
  });

  it("counts duplicate SKU demand against only received, unexpired allocations for the current seller", async () => {
    const catalog = await store.readCatalog();
    const at = now();
    catalog.batches = [
      {
        id: 1,
        variantId: 101,
        receivedAt: "2026-11-25T10:00:00Z",
        expiresAt: at,
        costPerBaseUnit: "100",
      },
      {
        id: 2,
        variantId: 101,
        receivedAt: "2026-11-29T10:00:00Z",
        expiresAt: null,
        costPerBaseUnit: "100",
      },
      { id: 3, variantId: 101, receivedAt: at, expiresAt: null, costPerBaseUnit: "100" },
      { id: 4, variantId: 101, receivedAt: at, expiresAt: null, costPerBaseUnit: "120" },
    ];
    const state = (await store.readState()).state;
    state.allocations = [
      { id: 14, batchId: 4, sellerId: seller.id, remainingMilli: "1200" },
      { id: 13, batchId: 3, sellerId: seller.id, remainingMilli: "500" },
      { id: 12, batchId: 3, sellerId: seller.id, remainingMilli: "300" },
      { id: 11, batchId: 1, sellerId: seller.id, remainingMilli: "9000" },
      { id: 10, batchId: 2, sellerId: seller.id, remainingMilli: "9000" },
      { id: 9, batchId: 4, sellerId: otherSeller.id, remainingMilli: "9000" },
      { id: 8, batchId: 4, sellerId: seller.id, remainingMilli: "0" },
    ];
    const quote = new OrderPricingService().quote(
      catalog,
      state.allocations,
      seller.id,
      { ...draft("0.001"), orderDiscount: zero },
      at,
    );
    expect(availableStock(catalog, state.allocations, seller.id, 101, at)).toBe(2000n);
    const [line] = quote.lines;
    expect(
      orderShortages(
        catalog,
        state.allocations,
        seller.id,
        [line, { ...line, baseQuantityMilli: "1001" }],
        at,
      ),
    ).toMatchObject([{ requiredMilli: "2001", availableMilli: "2000" }]);
    deductFifo(catalog, state, seller.id, "isolated-order", [line, line], at);
    expect(
      state.movements.map(({ allocationId, quantityMilli }) => [allocationId, quantityMilli]),
    ).toEqual([
      [12, "300"],
      [13, "500"],
      [14, "200"],
      [14, "1000"],
    ]);
    expect(availableStock(catalog, state.allocations, seller.id, 101, at)).toBe(0n);
    expect(availableStock(catalog, state.allocations, otherSeller.id, 101, at)).toBe(9000n);
  });

  it("calculates the fixed customer price and Rial totals with decimal-safe rounding", async () => {
    const result = await service.quote(seller, draft("۱٫۲۵"));
    expect(result.lines[0]).toMatchObject({
      price: "775000",
      quantityMilli: "1250",
      baseQuantityMilli: "1250000",
    });
    expect(result.totals).toMatchObject({
      subtotal: "968750",
      itemDiscount: "96875",
      orderDiscount: "5000",
      customerDiscount: "0",
      taxTotal: "86688",
      chargeTotal: "15000",
      total: "968563",
    });
    const discounted = await service.quote(seller, { ...draft(), useCustomerOffer: true });
    expect(discounted.totals).toMatchObject({ customerDiscount: "43344", total: "920884" });
    const catalog = await store.readCatalog();
    const best = new OrderPricingService().totals(result.lines, draft().orderDiscount, 500, {
      ...catalog.policy,
      combination: "best",
    });
    expect(best).toMatchObject({
      itemDiscount: "96875",
      orderDiscount: "0",
      customerDiscount: "0",
    });

    await expect(service.quote(seller, { ...draft(), customerId: 999 })).rejects.toMatchObject({
      code: "INVALID_INPUT",
      field: "customerId",
    });
    await expect(
      service.quote(seller, { ...draft(), orderDiscount: { kind: "percent", value: "99" } }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT", field: "orderDiscount" });
    await expect(
      service.quote(seller, {
        ...draft(),
        lines: [{ variantId: 101, unitId: "g", quantity: "0.5", discount: zero }],
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT", field: "lines" });
  });

  it("persists drafts and applies seller ownership independently of the browser filters", async () => {
    expect(() => service.create(seller, { ...draft(), creatorId: otherSeller.id })).toThrowError(
      "INVALID_INPUT",
    );
    const order = await service.create(seller, draft("8"));
    expect(order).toMatchObject({ creatorId: seller.id, status: "DRAFT", revision: 1 });
    expect((await store.readState()).state.allocations).toEqual(
      (await new JsonOrderStore(join(runtime, "unused")).readState()).state.allocations,
    );
    const restarted = compose(new JsonOrderStore(runtime));
    const mine = await restarted.list(seller, "mine", orderQuery);
    expect(mine.items.map((row) => row.id)).toEqual([order.id]);
    expect((await restarted.list(otherSeller, "mine", orderQuery)).total).toBe(0);
    expect(() => restarted.list(otherSeller, "admin", orderQuery)).toThrowError("FORBIDDEN");
    await expect(restarted.detail(otherSeller, order.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      restarted.edit(otherSeller, order.id, { revision: 1, draft: draft() }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    const adminPage = await restarted.list(administrator, "admin", {
      ...orderQuery,
      search: "C-1001",
      filters: {
        status: "DRAFT",
        seller: "2",
        customer: "1",
        from: "1405-09-07",
        to: "1405-09-07",
      },
    });
    expect(adminPage.items).toHaveLength(1);
    const dashboard = await restarted.dashboard(seller);
    expect(dashboard).toMatchObject({ total: 1, statuses: { DRAFT: 1 } });
    expect(Object.keys(dashboard.statuses)).toEqual(orderStatuses);
    expect(dashboard.recent.map(({ id }) => id)).toEqual([order.id]);
    const isolatedDashboard = await restarted.dashboard(otherSeller);
    expect(isolatedDashboard).toMatchObject({ total: 0, recent: [] });
    expect(Object.values(isolatedDashboard.statuses)).toEqual(orderStatuses.map(() => 0));
    expect(() => restarted.dashboard(administrator)).toThrowError("FORBIDDEN");
  });

  it(
    "requires current acceptance, records transitions and finalizes FIFO and invoice atomically",
    async () => {
      const order = await service.create(seller, { ...draft(), notes: " DELIVERY note " });
      const initial = await store.readState();
      expect(initial.state.revisions[0].notes).toBe("delivery note");
      await expect(command(administrator, order.id, "confirm")).rejects.toMatchObject({
        code: "CONFLICT",
      });
      await expect(command(seller, order.id, "submit")).rejects.toMatchObject({
        code: "ACCEPTANCE_REQUIRED",
      });
      expect(await store.readState()).toEqual(initial);
      await command(seller, order.id, "accept");
      expect((await service.detail(seller, order.id)).acceptance?.note).toBe(
        "recorded for order workflow testing.",
      );
      await service.edit(seller, order.id, { revision: 1, draft: draft("1.5") });
      const edited = await service.detail(seller, order.id);
      expect(edited.acceptance).toBeNull();
      expect(edited.order.revision).toBe(2);
      await expect(command(seller, order.id, "submit", 1)).rejects.toMatchObject({
        code: "CONFLICT",
      });
      await expect(command(seller, order.id, "submit", 2)).rejects.toMatchObject({
        code: "ACCEPTANCE_REQUIRED",
      });

      await command(seller, order.id, "accept", 2);
      await command(seller, order.id, "submit", 2);
      await expect(command(seller, order.id, "confirm", 2)).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      await command(administrator, order.id, "confirm", 2);
      await expect(
        service.edit(seller, order.id, { revision: 2, draft: draft("1.9") }),
      ).rejects.toMatchObject({ code: "CONFLICT" });
      const confirmed = (await store.readState()).state;
      expect(confirmed.invoices).toMatchObject([{ kind: "confirmed", orderId: order.id }]);
      expect(confirmed.movements).toHaveLength(0);
      expect(confirmed.revisions.map((row) => row.revision)).toEqual([1, 2]);
      await command(administrator, order.id, "process", 2);
      await command(administrator, order.id, "ready", 2);

      const completion = {
        action: "complete",
        revision: 2,
        note: "Ready for handover",
        finalOffer: { kind: "percent", value: "5" },
      };
      const candidates = await Promise.allSettled([
        service.command(administrator, order.id, completion),
        compose(new JsonOrderStore(runtime)).command(administrator, order.id, completion),
      ]);
      expect(candidates.filter((result) => result.status === "fulfilled")).toHaveLength(1);
      expect(candidates.find((result) => result.status === "rejected")).toMatchObject({
        reason: { code: "CONFLICT" },
      });

      const { state } = await store.readState();
      expect(state.movements).toMatchObject([
        { batchId: 1000, quantityMilli: "1000000", cost: "500000" },
        { batchId: 1001, quantityMilli: "500000", cost: "257500" },
      ]);
      expect(state.allocations.find((allocation) => allocation.id === 10002)?.remainingMilli).toBe(
        "0",
      );
      expect(state.allocations.find((allocation) => allocation.id === 10012)?.remainingMilli).toBe(
        "2500000",
      );
      expect(state.invoices[0]).toEqual(confirmed.invoices[0]);
      expect(state.invoices.map((invoice) => invoice.kind)).toEqual(["confirmed", "final"]);
      expect(state.audit.filter((event) => event.action === "order.complete")).toHaveLength(1);
      const detail = await service.detail(seller, order.id);
      expect(detail.order.status).toBe("COMPLETED");
      expect(detail.invoice?.totals.finalDiscount).not.toBe("0");
      expect(detail.history.map((event) => event.next)).toEqual([
        "DRAFT",
        "PENDING",
        "CONFIRMED",
        "PROCESSING",
        "READY",
        "COMPLETED",
      ]);
      await expect(command(administrator, order.id, "cancel", 2)).rejects.toMatchObject({
        code: "CONFLICT",
      });
      expect((await store.readState()).state).toEqual(state);
    },
    filesystemTimeout,
  );

  it(
    "rechecks live allocation on completion and rolls back an insufficient transaction",
    async () => {
      const first = await service.create(seller, draft("3"));
      const second = await service.create(seller, draft("3"));
      expect((await service.quote(seller, draft("5"))).shortages).toMatchObject([
        { variantId: 101, availableMilli: "4000000" },
      ]);
      await prepare(first.id);
      await prepare(second.id);
      await command(administrator, first.id, "complete");
      const before = await store.readState();
      await expect(command(administrator, second.id, "complete")).rejects.toMatchObject({
        code: "SHORT_STOCK",
      });
      expect(await store.readState()).toEqual(before);
      expect((await service.detail(seller, second.id)).order.status).toBe("READY");
    },
    filesystemTimeout,
  );

  it("records a permitted cancellation and leaves allocation alone", async () => {
    const order = await service.create(seller, draft());
    expect(() =>
      service.command(seller, order.id, { action: "cancel", revision: 1, note: "" }),
    ).toThrowError("INVALID_INPUT");
    await command(seller, order.id, "cancel");
    const detail = await service.detail(seller, order.id);
    expect(detail.order.status).toBe("CANCELLED");
    expect(detail.history.at(-1)).toMatchObject({
      previous: "DRAFT",
      next: "CANCELLED",
      actorId: seller.id,
    });
    expect((await store.readState()).state.movements).toHaveLength(0);
    const cancelled = await store.readState();
    await expect(command(seller, order.id, "accept")).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(command(seller, order.id, "cancel")).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await store.readState()).toEqual(cancelled);
  });
});
