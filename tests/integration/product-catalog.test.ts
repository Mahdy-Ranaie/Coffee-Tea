import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { CatalogQuery } from "@/application/dto/catalog";
import type { OrderActor } from "@/application/dto/orders";
import { ProductCatalogService } from "@/application/services/product-catalog-service";
import { AccountType } from "@/domain/entities/account";
import { JsonOrderCatalogRepository } from "@/infrastructure/persistence/repositories/json/order-repositories";
import { JsonOrderStore } from "@/infrastructure/persistence/repositories/json/order-store";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const query: CatalogQuery = {
  page: 1,
  pageSize: 10,
  search: "",
  filters: {},
  sortBy: "name",
  sortOrder: "asc",
};
const seller: OrderActor = {
  id: 2,
  name: "Development Seller A",
  isActive: true,
  accountType: AccountType.STAFF,
  actions: new Set(["catalog.select", "catalog.present"]),
};
const store = new JsonOrderStore(join(".cache", "catalog-" + randomUUID()));
const service = new ProductCatalogService(
  new JsonOrderCatalogRepository(store, () => "2026-11-28T12:00:00Z"),
  "retail",
);

describe("shared catalog over JSON order facts", () => {
  it("searches names, SKU and barcode with bounded, stably sorted pages", async () => {
    const page = await service.browse(query);
    expect(page).toMatchObject({ total: 12, totalPages: 2, pageSize: 10 });
    expect(page.items).toHaveLength(10);
    expect((await service.browse({ ...query, page: 2 })).items).toHaveLength(2);
    for (const search of ["House Coffee", "CF-HOUSE-M", "62000000100"]) {
      const result = await service.browse({ ...query, search });
      expect(result.items.map(({ sku }) => sku)).toContain("CF-HOUSE-M");
    }
    const prices = (
      await service.browse({ ...query, sortBy: "price", sortOrder: "desc" })
    ).items.map((row) => Number(row.units[0].price));
    expect(prices).toEqual([...prices].sort((a, b) => b - a));
  });

  it("distinguishes direct and descendant categories and combines variant and price filters", async () => {
    expect(
      (await service.browse({ ...query, filters: { category: "tea", categoryScope: "direct" } }))
        .total,
    ).toBe(3);
    expect(
      (
        await service.browse({
          ...query,
          filters: { category: "tea", categoryScope: "descendants" },
        })
      ).total,
    ).toBe(5);
    expect(
      (
        await service.browse({
          ...query,
          filters: {
            category: "beverages",
            categoryScope: "descendants",
            variant: "green",
            minPrice: "1100000",
            maxPrice: "1200000",
          },
        })
      ).items.map(({ sku }) => sku),
    ).toEqual(["TE-JASMINE"]);
    const beforeReceiving = new ProductCatalogService(
      new JsonOrderCatalogRepository(store, () => "2020-01-01T00:00:00Z"),
      "retail",
    );
    expect(
      (
        await beforeReceiving.select(seller, 1, {
          ...query,
          filters: { availability: "unavailable" },
        })
      ).total,
    ).toBe(12);
    expect(
      (
        await beforeReceiving.select(seller, 1, {
          ...query,
          filters: { availability: "available" },
        })
      ).total,
    ).toBe(0);
  });

  it("keeps customer-specific pricing authoritative and strips internal fields before delivery", async () => {
    const search = { ...query, search: "CF-HOUSE-M" };
    const internal = (await service.select(seller, 1, search)).items[0];
    const safe = (await service.present(seller, 1, search)).items[0];
    const guest = (await service.browse(search)).items[0];
    expect(internal.allocatedMilli).toBe("4000000");
    expect(safe.units[0].price).toBe(internal.units[0].price);
    expect(guest.units[0].price).toBe("900000");
    expect(safe.units[0].price).not.toBe(guest.units[0].price);
    expect(Object.keys(safe).sort()).toEqual([
      "available",
      "category",
      "description",
      "id",
      "name",
      "sku",
      "thumbnail",
      "units",
      "variantName",
    ]);
    expect(Object.keys(safe.units[0]).sort()).toEqual(["id", "label", "price"]);
    await expect(service.present(seller, 1, { ...search, sortBy: "stock" })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      service.present({ ...seller, actions: new Set() }, 1, search),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      service.present({ ...seller, accountType: AccountType.CUSTOMER }, 1, search),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
