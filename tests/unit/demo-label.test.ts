import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoSample, type DemoLabelUpdate, type DemoQuery } from "@/application/dto/demo";
import type { DemoTransactionRepositories } from "@/application/interfaces/demo-item-repository";
import type { IUnitOfWork } from "@/application/interfaces/unit-of-work";
import { DemoItemService } from "@/application/services/demo-item-service";
import { demoLabelSchema } from "@/application/validation/demo";
import type { DemoItem } from "@/domain/entities/demo-item";
import { DemoItemNotFoundError } from "@/domain/errors/demo-item-not-found";
import { createJalaliDateFormatter } from "@/lib/dates";
import { updateDemoLabel } from "@/server/actions/demo";
import { createDemoItemService } from "@/server/composition/demo";

vi.mock("@/server/composition/demo", () => ({ createDemoItemService: vi.fn() }));

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const sample: DemoItem = {
  ...demoSample,
  name: "House Blend",
  category: "coffee",
  status: "available",
  createdOn: "2026-01-01T12:00:00.000Z",
};

function createServiceWithDoubles() {
  const findSample = async (code: string) => (code === sample.code ? sample : null);
  const reader = {
    findById: vi.fn(async (id: number) => (id === sample.id ? sample : null)),
    findByCode: vi.fn(findSample),
    findMany: vi.fn(async ({ page, pageSize }: DemoQuery) => ({
      items: [sample],
      total: 1,
      page,
      pageSize,
      totalPages: 1,
    })),
  };
  const items = {
    findByCode: vi.fn(findSample),
    update: vi.fn(async (id: typeof demoSample.id, { label }: DemoLabelUpdate) => ({
      ...sample,
      id,
      name: label,
    })),
  };
  const enter = vi.fn();
  const unitOfWork: IUnitOfWork<DemoTransactionRepositories> = {
    async execute(operation) {
      enter();
      return operation({ items });
    },
  };
  return { service: new DemoItemService(reader, unitOfWork), reader, items, enter };
}

describe("demo application service and Server Action", () => {
  let doubles: ReturnType<typeof createServiceWithDoubles>;
  beforeEach(() => {
    doubles = createServiceWithDoubles();
    vi.mocked(createDemoItemService).mockReturnValue(doubles.service);
  });

  it.each([undefined, null, 123, "", "x", "a".repeat(41), "<tag>", "bad\nname"])(
    "rejects invalid input %s before persistence",
    async (label) => {
      const result = await updateDemoLabel({ label });
      expect(result).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT", fields: { label: expect.any(Array) } },
      });
      expect(doubles.enter).not.toHaveBeenCalled();
    },
  );

  it("accepts Persian letters, trims whitespace and saves the validated value", async () => {
    const data = { label: "چای سبز ۲" };
    expect(demoLabelSchema.parse({ label: "  چای سبز ۲  " })).toEqual(data);
    await expect(updateDemoLabel({ label: "  چای سبز ۲  " })).resolves.toEqual({ ok: true, data });
    expect(doubles.enter).toHaveBeenCalledTimes(1);
    expect(doubles.items.findByCode).toHaveBeenCalledExactlyOnceWith(sample.code);
    expect(doubles.items.update).toHaveBeenCalledExactlyOnceWith(sample.id, data);
    expect(doubles.reader.findByCode).not.toHaveBeenCalled();
  });

  it("substitutes the read repository for all queries without opening a transaction", async () => {
    const query: DemoQuery = {
      page: 1,
      pageSize: 10,
      search: "blend",
      filters: {},
      sortBy: "id",
      sortOrder: "asc",
    };
    await expect(doubles.service.list(query)).resolves.toMatchObject({ items: [sample] });
    expect(doubles.reader.findMany).toHaveBeenCalledExactlyOnceWith(query);
    await expect(doubles.service.getSampleLabel()).resolves.toBe(sample.name);
    expect(doubles.reader.findByCode).toHaveBeenCalledExactlyOnceWith(sample.code);
    expect(doubles.enter).not.toHaveBeenCalled();
  });

  it("propagates a missing sample without attempting the update", async () => {
    doubles.items.findByCode.mockResolvedValueOnce(null);
    await expect(
      doubles.service.updateSampleLabel({ label: "Sample name" }),
    ).rejects.toBeInstanceOf(DemoItemNotFoundError);
    expect(doubles.items.update).not.toHaveBeenCalled();
  });

  it("returns a generic error if persistence fails", async () => {
    const logger = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      doubles.items.update.mockRejectedValueOnce(new Error("private details"));
      await expect(updateDemoLabel({ label: "Sample name" })).resolves.toEqual({
        ok: false,
        error: { code: "INTERNAL_ERROR" },
      });
    } finally {
      logger.mockRestore();
    }
  });
});

it("formats user-facing dates in the Persian calendar, including English", () => {
  const date = new Date("2026-03-21T12:00:00Z");
  expect(createJalaliDateFormatter("en", "Asia/Tehran").format(date)).toContain("1405");
  expect(createJalaliDateFormatter("fa", "Asia/Tehran").format(date)).toContain("۱۴۰۵");
});
