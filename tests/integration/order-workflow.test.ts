import { renderToStaticMarkup } from "react-dom/server";
import { Prisma, type PrismaClient } from "@prisma/client";
import { GET as history } from "@/app/api/v1/customer/orders/route";
import { GET as customerInvoice } from "@/app/api/v1/customer/orders/[id]/invoice/route";
import CustomerOrderPage from "@/app/(customer)/customer/orders/[id]/page";
import * as identities from "@/server/authorization/identity";
import * as authorization from "@/server/authorization/current";
import * as documents from "@/server/composition/invoice-documents";
import { SqlServerCustomerDashboardRepository } from "@/infrastructure/persistence/repositories/sql-server/customer-dashboard-repository";
import { AccountType } from "@/domain/entities/account";
import { ThemeColor } from "@/lib/preferences";
import { orderStatuses } from "@/domain/entities/order";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { GET as downloadInvoice } from "@/app/api/v1/staff/orders/[id]/invoice/route";
import * as orderAuthorization from "@/server/authorization/orders";
import * as orderComposition from "@/server/composition/orders";
import * as preferences from "@/server/composition/preferences";
import * as pdf from "@/infrastructure/documents/invoice-pdf";
import { LocalInvoicePdfStore } from "@/infrastructure/documents/invoice-pdf-store";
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
  vi.restoreAllMocks();
  const target = resolve(runtime);
  if (dirname(target) !== cache || !basename(target).startsWith(prefix))
    throw new Error("Invalid test runtime path.");
  await rm(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
});

describe("customer order history", () => {
  const url = "https://example.invalid/api/v1/customer/orders";
  const params = (id: string) => ({ params: Promise.resolve({ id }) });

  // TODO: Fake Data - Replace with real authentication and SQL Server.
  function signIn(customerId: number) {
    const user = {
      id: 501,
      name: "Customer",
      mobile: "",
      accountType: AccountType.CUSTOMER,
      customerId,
      roles: [],
      isActive: true,
      isSuperAdmin: false,
    };
    vi.spyOn(identities, "getCurrentIdentity").mockResolvedValue({ source: "session", user });
    vi.spyOn(authorization, "currentAuthorization").mockResolvedValue({
      user,
      grants: new Set(["customer.profile.view"]),
      actions: new Set(["customer.dashboard"]),
    });
    vi.spyOn(orderComposition, "createCustomerDashboardRepository").mockResolvedValue(
      new JsonCustomerDashboardRepository(store),
    );
    vi.spyOn(preferences, "getPreferences").mockResolvedValue({
      locale: "en",
      theme: "light",
      themeColor: ThemeColor.ModernBlue,
    });
  }

  it(
    "scopes history, detail and finalized downloads to the verified customer",
    async () => {
      signIn(1);
      const order = await service.create(seller, { ...draft(), notes: "private staff note" });
      const download = (query = "", id = order.id) =>
        customerInvoice(new Request(url + "/" + id + "/invoice" + query), params(id));
      const render = vi
        .spyOn(documents, "authorizedInvoicePdf")
        .mockResolvedValue(Buffer.from("%PDF-1.7\n%%EOF"));
      expect((await history(new Request(url + "?customerId=2"))).status).toBe(400);
      expect((await history(new Request(url + "?sortBy=seller"))).status).toBe(400);
      expect((await history(new Request(url + "?pageSize=500"))).status).toBe(400);
      expect((await download("?key=foreign")).status).toBe(400);
      expect((await download("", "invalid")).status).toBe(404);
      await expect(CustomerOrderPage(params("invalid"))).rejects.toMatchObject({
        digest: "NEXT_HTTP_ERROR_FALLBACK;404",
      });
      await expect(CustomerOrderPage(params(order.id))).rejects.toMatchObject({
        digest: "NEXT_HTTP_ERROR_FALLBACK;404",
      });
      await prepare(order.id);
      expect((await download()).status).toBe(404);
      expect(render).not.toHaveBeenCalled();
      await service.command(administrator, order.id, {
        action: "complete",
        revision: 1,
        note: "done",
        finalOffer: { kind: "percent", value: "5" },
      });
      const saved = await store.readState();
      const invoice = saved.state.invoices.find((item) => item.kind === "final")!;
      const response = await history(new Request(url));
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      const { data } = await response.json();
      expect(data.items).toEqual([
        {
          id: order.id,
          number: order.number,
          status: "COMPLETED",
          createdAt: order.createdAt,
          total: invoice.totals.total,
          invoiceNumber: invoice.number,
        },
      ]);
      expect((await (await history(new Request(url + "?page=2"))).json()).data).toMatchObject({
        items: [],
        total: 1,
        totalPages: 1,
      });
      const html = renderToStaticMarkup(await CustomerOrderPage(params(order.id)));
      expect(html).toContain("1.25 kg");
      expect(html).toContain("775,000");
      expect(html).toContain("96,875");
      expect(html).toContain(new Intl.NumberFormat("en").format(BigInt(invoice.totals.total)));
      expect(html).toContain(invoice.number);
      expect(html).not.toContain("private staff note");
      expect(html).not.toContain(seller.name);
      const result = await download();
      expect(result.status).toBe(200);
      expect(result.headers.get("content-type")).toBe("application/pdf");
      expect(result.headers.get("cache-control")).toBe("private, no-store");
      expect(await result.text()).toMatch(/^%PDF-/);
      expect(render).toHaveBeenCalledWith(invoice);
      signIn(2);
      expect((await (await history(new Request(url))).json()).data).toMatchObject({
        items: [],
        total: 0,
      });
      await expect(CustomerOrderPage(params(order.id))).rejects.toMatchObject({
        digest: "NEXT_HTTP_ERROR_FALLBACK;404",
      });
      expect((await download()).status).toBe(404);
      expect(render).toHaveBeenCalledTimes(1);
      expect(await store.readState()).toEqual(saved);
    },
    filesystemTimeout,
  );

  it("rejects missing sessions and revoked customer access before reading history", async () => {
    signIn(1);
    const read = vi.spyOn(orderComposition, "createCustomerDashboardRepository");
    const current = vi.mocked(identities.getCurrentIdentity);
    const customer = await current();
    current.mockResolvedValue(null);
    expect((await history(new Request(url))).status).toBe(401);
    expect((await customerInvoice(new Request(url), params("invalid"))).status).toBe(401);
    current.mockResolvedValue(customer);
    vi.mocked(authorization.currentAuthorization).mockResolvedValue({
      user: customer!.user,
      grants: new Set(),
      actions: new Set(),
    });
    expect((await history(new Request(url))).status).toBe(403);
    expect(read).not.toHaveBeenCalled();
  });

  it(
    "pages only visible owned orders with stable ties and a filtered count",
    async () => {
      signIn(1);
      const order = await service.create(seller, draft());
      const snapshot = await store.readState();
      const rows = Array.from({ length: 12 }, (_, i) => ({
        ...order,
        id: "6e5f8bad-2c10-4f82-a151-" + String(i).padStart(12, "0"),
        number: "ORD-" + i,
        status: "CONFIRMED" as const,
      }));
      vi.spyOn(store, "readState").mockResolvedValue({
        ...snapshot,
        state: {
          ...snapshot.state,
          orders: [...rows, order, { ...rows[0], customer: { ...order.customer, id: 2 } }],
        },
      });
      const page = await history(new Request(url + "?page=2&pageSize=10&filter.status=CONFIRMED"));
      expect((await page.json()).data).toMatchObject({
        total: 12,
        totalPages: 2,
        items: [{ number: "ORD-10" }, { number: "ORD-11" }],
      });
      const search = await history(new Request(url + "?search=ORD-11"));
      expect((await search.json()).data).toMatchObject({ total: 1, items: [{ number: "ORD-11" }] });
    },
    filesystemTimeout,
  );

  it(
    "projects saved SQL lines and totals without staff or price-source fields",
    async () => {
      const order = await service.create(seller, { ...draft(), notes: "private" });
      const { state } = await store.readState();
      const [line] = state.items;
      const [revision] = state.revisions;
      const row = {
        id: order.id,
        number: order.number,
        status: "CONFIRMED",
        total: order.total,
        created_at: new Date(order.createdAt),
        invoice_number: null,
        owner_id: "1",
        revision_order_id: order.id,
        revision: revision.revision,
        saved_totals: JSON.stringify(revision.totals),
        final_totals: null,
        line_snapshot: JSON.stringify(line),
        product_id: line.productId,
        variant_id: line.variantId,
      };
      const read = vi
        .fn()
        .mockResolvedValueOnce([row])
        .mockResolvedValueOnce([{ ...row, owner_id: "2" }]);
      const repository = new SqlServerCustomerDashboardRepository({ $queryRaw: read });
      const detail = await repository.readOrder(1, order.id);
      expect(detail?.items[0]).toEqual({
        productName: line.productName,
        variantName: line.variantName,
        sku: line.sku,
        quantityMilli: line.quantityMilli,
        unitLabel: line.unitLabel,
        price: line.price,
        itemDiscount: line.itemDiscount,
        gross: line.gross,
      });
      expect(detail?.totals.total).toBe(revision.totals.total);
      expect(JSON.stringify(detail)).not.toMatch(/private|creator|priceSource|baseFactor|cost/);
      await expect(repository.readOrder(1, order.id)).rejects.toThrow(
        "Invalid owned order revision",
      );
    },
    filesystemTimeout,
  );

  it("binds customer ownership and visibility in all three SQL reads", async () => {
    const queries: Prisma.Sql[] = [];
    const client = {
      $queryRaw: vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
        queries.push(Prisma.sql(strings, ...values));
        return Promise.resolve([]);
      }),
    };
    const repository = new SqlServerCustomerDashboardRepository(client as unknown as PrismaClient);
    const id = "6e5f8bad-2c10-4f82-a151-823ffb349baa";
    await repository.findOrders(42, {
      ...baseQuery,
      page: 2,
      sortBy: "total",
      search: "%",
      filters: { status: "COMPLETED" },
    });
    await repository.readOrder(42, id);
    await repository.readFinalInvoice(42, id);
    expect(queries).toHaveLength(3);
    for (const statement of queries) {
      expect(statement.sql).toContain("c.id = ?");
      expect(statement.values).toContain(42);
      expect(statement.sql).toContain("c.status_id = ?");
      expect(statement.sql).toContain("acceptance.revision_id");
      expect(statement.sql).not.toMatch(/creator_name|cost_per|supplier|product_prices/);
    }
    expect(queries[0].sql).toContain("COUNT(*)");
    expect(queries[0].sql).toContain("o.total ASC, o.external_id");
    expect(queries[0].values).toContain("%~%%");
    expect(queries[0].values.slice(-2)).toEqual([10, 10]);
    expect(queries[1].values).toContain(id);
    expect(queries[2].values).toContain(id);
    expect(queries[2].sql).toContain("i.kind = N'final'");
    expect(queries[2].sql).toContain("o.status = N'COMPLETED'");
  });
});

describe("seller customer order workflow", () => {
  it(
    "authorizes final PDF downloads before cache access and preserves the JSON contract",
    async () => {
      const order = await service.create(seller, draft());
      await prepare(order.id);
      // TODO: Fake Data - Replace with real authentication and SQL Server.
      const actor = vi.spyOn(orderAuthorization, "requireOrderApiActor").mockResolvedValue(seller);
      vi.spyOn(orderComposition, "createOrderService").mockResolvedValue(service);
      vi.spyOn(preferences, "getPreferences").mockResolvedValue({
        locale: "en",
        theme: "light",
        themeColor: ThemeColor.ModernBlue,
      });
      const read = vi.spyOn(LocalInvoicePdfStore.prototype, "read").mockResolvedValue(null);
      const publish = vi
        .spyOn(LocalInvoicePdfStore.prototype, "putIfAbsent")
        .mockImplementation(async (_, bytes) => bytes);
      const render = vi
        .spyOn(pdf, "renderInvoicePdf")
        .mockResolvedValue(new TextEncoder().encode("%PDF-1.7\n%%EOF"));
      const request = (format = "?format=pdf") =>
        downloadInvoice(new Request("https://example.invalid/invoice" + format), {
          params: Promise.resolve({ id: order.id }),
        });
      expect((await request()).status).toBe(404);
      await service.command(administrator, order.id, {
        action: "complete",
        revision: 1,
        note: "Completed",
        finalOffer: zero,
      });
      const before = await store.readState();
      actor.mockResolvedValue(otherSeller);
      expect((await request()).status).toBe(404);
      actor.mockResolvedValue({ ...seller, actions: new Set(["order.detail"]) });
      expect((await request()).status).toBe(403);
      actor.mockResolvedValue({ ...seller, accountType: AccountType.CUSTOMER });
      expect((await request()).status).toBe(403);
      expect(read).not.toHaveBeenCalled();
      actor.mockResolvedValue(administrator);
      expect((await request("?format=pdf&format=json")).status).toBe(400);
      expect((await request("?format=pdf&key=private")).status).toBe(400);
      expect((await request("?format=pdf&path=../public")).status).toBe(400);
      const response = await request();
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/pdf");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.get("content-disposition")).toBe(
        'attachment; filename="product-flow-invoice.pdf"',
      );
      expect(await response.text()).toMatch(/^%PDF-/);
      expect(render).toHaveBeenCalledWith(before.state.invoices[1], "en", "Asia/Tehran");
      expect(publish).toHaveBeenCalledTimes(1);
      read.mockResolvedValue(Buffer.from("%PDF-1.7\n%%EOF"));
      actor.mockResolvedValue(seller);
      expect((await request()).status).toBe(200);
      expect(render).toHaveBeenCalledTimes(1);
      actor.mockResolvedValue(otherSeller);
      expect((await request()).status).toBe(404);
      expect(read).toHaveBeenCalledTimes(2);
      actor.mockResolvedValue(seller);
      expect(await (await request("")).json()).toEqual(before.state.invoices[1]);
      expect(await store.readState()).toEqual(before);
    },
    filesystemTimeout,
  );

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
    "confirms with insufficient or zero allocation and reports shortages without reserving inventory",
    async () => {
      const consuming = await service.create(seller, draft("4"));
      const partiallyCovered = await service.create(seller, draft("5"));
      const uncovered = await service.create(seller, draft("1"));
      await prepare(consuming.id);

      for (const [order, available, required, shortfall] of [
        [partiallyCovered, "4000000", "5000000", "1000000"],
        [uncovered, "0", "1000000", "1000000"],
      ] as const) {
        if (order.id === uncovered.id) await command(administrator, consuming.id, "complete");
        await command(seller, order.id, "accept");
        await command(seller, order.id, "submit");
        const before = (await store.readState()).state;
        const [item] = (await service.detail(seller, order.id)).items;

        await expect(command(seller, order.id, "confirm")).rejects.toMatchObject({
          code: "FORBIDDEN",
        });
        await expect(command(administrator, order.id, "confirm")).resolves.toMatchObject({
          id: order.id,
          status: "CONFIRMED",
          confirmationStockWarnings: [
            {
              variantId: item.variantId,
              sku: item.sku,
              productName: item.productName,
              variantName: item.variantName,
              baseUnit: "g",
              requiredMilli: required,
              availableMilli: available,
              shortfallMilli: shortfall,
            },
          ],
        });
        const after = (await store.readState()).state;
        expect(after.allocations).toEqual(before.allocations);
        expect(after.movements).toEqual(before.movements);
        expect(after.invoices).toContainEqual(
          expect.objectContaining({ orderId: order.id, kind: "confirmed" }),
        );
        expect(after.audit).toContainEqual(
          expect.objectContaining({ orderId: order.id, action: "order.confirm" }),
        );
      }

      await command(administrator, uncovered.id, "process");
      await command(administrator, uncovered.id, "ready");
      const beforeCompletion = await store.readState();
      await expect(command(administrator, uncovered.id, "complete")).rejects.toMatchObject({
        code: "SHORT_STOCK",
      });
      expect(await store.readState()).toEqual(beforeCompletion);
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
