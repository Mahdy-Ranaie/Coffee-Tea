import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ICustomerDashboardRepository } from "@/application/interfaces/customer-dashboard-repository";
import type { IOrderTransactionRepository } from "@/application/interfaces/order-repository";
import type { IUnitOfWork } from "@/application/interfaces/unit-of-work";
import type { OrderRecord } from "@/domain/entities/order";
import { JsonCustomerDashboardRepository } from "@/infrastructure/persistence/repositories/json/customer-dashboard-repository";
import { JsonOrderStore } from "@/infrastructure/persistence/repositories/json/order-store";
import { JsonUnitOfWork } from "@/infrastructure/persistence/unit-of-work/json-unit-of-work";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
describe("file-backed repository and transaction contracts", () => {
  const cache = resolve(".cache");
  let directory: string;
  let store: JsonOrderStore;
  let work: IUnitOfWork<IOrderTransactionRepository>;

  beforeEach(async () => {
    await mkdir(cache, { recursive: true });
    directory = await mkdtemp(join(cache, "qa-repository-"));
    store = new JsonOrderStore(directory);
    work = new JsonUnitOfWork(store);
  });

  afterEach(async () => {
    if (dirname(directory) !== cache) throw new Error("Unexpected test storage path.");
    await rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  const event = {
    orderId: "isolated-test-order",
    action: "qa.contract",
    actorId: 1,
    at: "2026-11-30T12:00:00Z",
    revision: 1,
  };

  it("preserves the original error and publishes nothing after an aborted callback", async () => {
    const marker = new Error("intentional callback failure");
    const original = await store.readState();
    await expect(
      work.execute(async ({ state }) => {
        state.audit.push(event);
        throw marker;
      }),
    ).rejects.toBe(marker);
    expect(await store.readState()).toEqual(original);
    expect(await readdir(directory)).toEqual([]);
  });

  it("retries from the winning snapshot and publishes one copy of each concurrent change", async () => {
    const original = await store.readState();
    const publish = vi.spyOn(store, "publish");
    let remaining = 2;
    let release!: () => void;
    const ready = new Promise<void>((resolve) => {
      release = resolve;
    });
    const [first, second] = await Promise.all(
      ["first", "second"].map((action) =>
        work.execute(async ({ state }) => {
          if (remaining > 0) {
            if (--remaining === 0) release();
            await ready;
          }
          state.audit.push({ ...event, action });
          return action;
        }),
      ),
    );
    expect([first, second]).toEqual(["first", "second"]);
    const result = await store.readState();
    expect(result.version).toBe(original.version + 2);
    expect(
      result.state.audit
        .slice(original.state.audit.length)
        .map(({ action }) => action)
        .sort(),
    ).toEqual(["first", "second"]);
    expect(publish).toHaveBeenCalledTimes(3);
    expect((await readdir(directory)).every((name) => name.startsWith("r-"))).toBe(true);
  }, 30_000);

  it("returns a conflict after bounded publication retries without exposing a staged write", async () => {
    const publish = vi.spyOn(store, "publish").mockResolvedValue(false);
    const before = await store.readState();
    await expect(work.execute(async ({ state }) => state.audit.push(event))).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(publish).toHaveBeenCalledTimes(4);
    expect(await store.readState()).toEqual(before);
  }, 30_000);

  it("cleans up a staged snapshot when publication fails with a filesystem error", async () => {
    const snapshot = await store.readState();
    const destination = join(directory, "r-0000000001");
    await writeFile(destination, "cannot replace this file");
    await expect(store.publish(snapshot.version, snapshot.state)).rejects.toThrow(
      "Order snapshot destination is not a directory.",
    );
    expect(await readdir(directory)).toEqual(["r-0000000001"]);
    expect(await readFile(destination, "utf8")).toBe("cannot replace this file");
  }, 30_000);

  it("returns null for unavailable customer profiles and propagates invalid storage", async () => {
    const dashboard: ICustomerDashboardRepository = new JsonCustomerDashboardRepository(store);
    const actual = await dashboard.readDashboard(1);
    expect(actual?.profile).toMatchObject({ code: "C-1001" });
    expect(Object.keys(actual?.profile ?? {}).sort()).toEqual(["code", "mobile", "name"]);
    await expect(dashboard.readDashboard(999999)).resolves.toBeNull();
    const snapshot = await store.readState();
    await expect(store.publish(9_999_999_999, snapshot.state)).rejects.toThrow("version exhausted");
    await expect(store.publish(snapshot.version, snapshot.state)).resolves.toBe(true);
    await writeFile(join(directory, "r-0000000001", "orders.json"), "{}");
    await expect(dashboard.readDashboard(1)).rejects.toThrow("Invalid order collection: orders");
  });

  it("shows confirmed cancellations and final invoices only for the owning customer", async () => {
    const customer = { id: 1, code: "C-1001", name: "Synthetic profile", priceList: "retail" };
    const rows: [OrderRecord["status"], number][] = [
      ["DRAFT", 1],
      ["PENDING", 1],
      ["CANCELLED", 1],
      ["CANCELLED", 1],
      ["COMPLETED", 1],
      ["CONFIRMED", 2],
      ["READY", 1],
    ];
    await work.execute(async ({ state, catalog }) => {
      state.orders = rows.map(([status, customerId], index) => {
        const id = "qa-" + index;
        return {
          id,
          number: id,
          creatorId: 2,
          creatorName: "Synthetic seller",
          customer: { ...customer, id: customerId },
          status,
          revision: 1,
          createdAt: event.at,
          updatedAt: event.at,
          total: "0",
        };
      });
      const totals = {
        subtotal: "0",
        itemDiscount: "0",
        orderDiscount: "0",
        customerDiscount: "0",
        finalDiscount: "0",
        discountTotal: "0",
        taxTotal: "0",
        chargeTotal: "0",
        total: "0",
        taxes: [],
        charges: [],
      };
      for (const [id, kind] of [
        ["qa-2", "confirmed"],
        ["qa-4", "final"],
      ] as const) {
        state.invoices.push({
          kind,
          number: "invoice-" + id,
          orderId: id,
          orderNumber: id,
          at: event.at,
          revision: {
            orderId: id,
            revision: 1,
            customer,
            createdAt: event.at,
            notes: "",
            orderDiscount: { kind: "fixed", value: "0" },
            useCustomerOffer: false,
            customerOfferBps: 0,
            policy: catalog.policy,
            totals,
          },
          items: [],
          totals,
        });
      }
    });
    const dashboard = new JsonCustomerDashboardRepository(store);
    const mine = await dashboard.readDashboard(1);
    expect(mine?.orders.map(({ number, invoiceNumber }) => [number, invoiceNumber])).toEqual([
      ["qa-2", undefined],
      ["qa-4", "invoice-qa-4"],
      ["qa-6", undefined],
    ]);
    expect((await dashboard.readDashboard(2))?.orders.map(({ number }) => number)).toEqual([
      "qa-5",
    ]);
  }, 30_000);
});
