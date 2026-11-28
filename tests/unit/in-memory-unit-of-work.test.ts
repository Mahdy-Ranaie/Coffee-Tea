import { expect, it, vi } from "vitest";
import {
  InMemoryUnitOfWork,
  UnitOfWorkInProgressError,
} from "@/infrastructure/persistence/unit-of-work/in-memory-unit-of-work";

type State = { orders: Map<string, { total: number }>; history: string[] };

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
function createTransaction() {
  let committed: State = { orders: new Map([["sample", { total: 10 }]]), history: [] };
  const commit = vi.fn(async (state: State) => {
    committed = state;
  });

  const unit = new InMemoryUnitOfWork({ read: async () => committed, commit }, (draft) => ({
    orders: {
      setTotal(total: number) {
        const record = draft.orders.get("sample");
        if (!record) throw new Error("Missing sample.");
        record.total = total;
      },
    },
    audit: {
      record() {
        draft.history.push(`Total ${draft.orders.get("sample")?.total}`);
      },
    },
  }));

  return { unit, commit, getCommitted: () => committed };
}

it("gives two repositories one draft and publishes their writes in a single commit", async () => {
  const { unit, commit, getCommitted } = createTransaction();
  const retained = await unit.execute(async (repositories) => {
    repositories.orders.setTotal(15);
    repositories.audit.record();
    expect(getCommitted().orders.get("sample")?.total).toBe(10);
    return repositories.orders;
  });

  expect(commit).toHaveBeenCalledTimes(1);
  expect(getCommitted().orders.get("sample")?.total).toBe(15);
  expect(getCommitted().history).toEqual(["Total 15"]);
  retained.setTotal(999);
  expect(getCommitted().orders.get("sample")?.total).toBe(15);
});

it("rolls back nested data and propagates the original callback error", async () => {
  const { unit, commit, getCommitted } = createTransaction();
  const error = new Error("operation failed");

  await expect(
    unit.execute(async ({ orders, audit }) => {
      orders.setTotal(15);
      audit.record();
      throw error;
    }),
  ).rejects.toBe(error);

  expect(commit).not.toHaveBeenCalled();
  expect(getCommitted().orders.get("sample")?.total).toBe(10);
  expect(getCommitted().history).toEqual([]);
});

it("propagates a store failure and releases the unit for a retry", async () => {
  const { unit, commit, getCommitted } = createTransaction();
  const error = new Error("store unavailable");
  commit.mockRejectedValueOnce(error);

  await expect(unit.execute(async ({ orders }) => orders.setTotal(15))).rejects.toBe(error);
  expect(getCommitted().orders.get("sample")?.total).toBe(10);
  await unit.execute(async ({ orders }) => orders.setTotal(20));
  expect(getCommitted().orders.get("sample")?.total).toBe(20);
});

it("rejects overlapping and nested execution on the same unit", async () => {
  const { unit, commit } = createTransaction();

  const first = unit.execute(async ({ orders }) => {
    await expect(unit.execute(async () => undefined)).rejects.toBeInstanceOf(
      UnitOfWorkInProgressError,
    );
    orders.setTotal(20);
  });
  await expect(unit.execute(async () => undefined)).rejects.toBeInstanceOf(
    UnitOfWorkInProgressError,
  );
  await first;
  expect(commit).toHaveBeenCalledTimes(1);
});
