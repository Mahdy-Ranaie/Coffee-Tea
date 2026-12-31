import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ProductError from "@/app/(public)/catalog/[id]/error";
import Loading from "@/app/(public)/catalog/[id]/loading";
import ProductUnavailable from "@/app/(public)/catalog/[id]/not-found";
import ProductDetail from "@/app/(public)/catalog/[id]/page";
import { CatalogProductName } from "@/features/catalog/catalog-views";
import { resolveCatalogPreferences } from "@/lib/catalog-preferences";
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

vi.mock("@/server/composition/orders", () => ({ createProductCatalogService: () => service }));
vi.mock("@/server/composition/preferences", () => ({
  getPreferences: () => ({ locale: "en" }),
  getCatalogPreferences: () => resolveCatalogPreferences("public"),
}));

describe("shared catalog over JSON order facts", () => {
  it("links sibling Variants to their Product and renders only eligible public display data", async () => {
    const { items } = await service.browse({ ...query, productId: 10 });
    expect(items.map(({ id }) => id)).toEqual([101, 102, 103]);
    for (const item of items) {
      expect(
        renderToStaticMarkup(createElement(CatalogProductName, { item, browse: true })),
      ).toContain('href="/catalog/10"');
      expect(
        renderToStaticMarkup(createElement(CatalogProductName, { item, browse: false })),
      ).not.toContain("href=");
      expect(item).not.toHaveProperty("allocatedMilli");
      expect(item.units[0]).not.toHaveProperty("baseFactor");
    }
    const detail = await ProductDetail({
      params: Promise.resolve({ id: "10" }),
      searchParams: Promise.resolve({}),
    });
    const html = renderToStaticMarkup(detail);
    expect(html).toContain("CF-HOUSE-M");
    expect(html).toContain("CF-HOUSE-D");
    expect(html).toContain("900,000 IRR / kg");
    expect(html).toContain("900 IRR / g");
    expect(html).toContain("225,000 IRR / 250 g pack");
    expect(html).toContain("Available");
    expect(html).not.toContain("775,000");
    expect(html).not.toContain("810,000");
    expect(html).not.toContain("4,000");
    expect(html).toContain("data-product-image-placeholder");
    expect(html).not.toContain("CF-ORIGIN-CO");
  });

  it("excludes unpublished Products, inactive Variants and units without a public price", async () => {
    const catalog = await store.readCatalog();
    const repository = new JsonOrderCatalogRepository(store, () => "2026-11-28T12:00:00Z");
    const scoped = new ProductCatalogService(repository, "retail");
    const inputs = await repository.readPricingContext();
    const product = catalog.products.find(({ id }) => id === 10)!;
    const variant = catalog.variants.find(({ id }) => id === 101)!;
    const facts = vi.spyOn(repository, "readPricingContext");
    // The archive constraint requires both flags to be false.
    for (const active of [true, false]) {
      facts.mockResolvedValue({
        ...inputs,
        catalog: { ...catalog, products: [{ ...product, active, published: false }] },
      });
      expect((await scoped.browse({ ...query, productId: 10 })).items).toEqual([]);
    }
    facts.mockResolvedValue({
      ...inputs,
      catalog: {
        ...catalog,
        variants: [
          { ...variant, active: false },
          ...catalog.variants.filter(({ id }) => id !== 101),
        ],
        prices: catalog.prices.filter(
          ({ variantId, priceList }) => variantId !== 102 || priceList !== "retail",
        ),
      },
    });
    expect((await scoped.browse({ ...query, productId: 10 })).items.map(({ id }) => id)).toEqual([
      103,
    ]);
  });

  it("uses the same unavailable result for invalid and absent Product requests", async () => {
    for (const id of ["0", "1e2", "2147483648", "999999"]) {
      await expect(
        ProductDetail({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) }),
      ).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    }
    const unavailable = renderToStaticMarkup(await ProductUnavailable());
    expect(unavailable).toContain("Unavailable");
    expect(unavailable).toContain('href="/catalog"');
  });

  it("renders loading, empty and recoverable error states without private details", async () => {
    expect(renderToStaticMarkup(await Loading())).toContain('role="status"');
    const page = await ProductDetail({
      params: Promise.resolve({ id: "10" }),
      searchParams: Promise.resolve({ page: "2" }),
    });
    const empty = renderToStaticMarkup(page);
    expect(empty).toContain("No records");
    expect(empty).toContain('href="/catalog/10"');
    const error = renderToStaticMarkup(createElement(ProductError, { retry: vi.fn() }));
    expect(error).toContain('role="alert"');
    expect(error).toContain("<button");
  });

  it("keeps public availability coarse when no eligible seller stock exists", async () => {
    const beforeReceiving = new ProductCatalogService(
      new JsonOrderCatalogRepository(store, () => "2020-01-01T00:00:00Z"),
      "retail",
    );
    const { items } = await beforeReceiving.browse({ ...query, productId: 10 });
    expect(items).toHaveLength(3);
    expect(items.every((item) => !item.available)).toBe(true);
    expect(items[0]).not.toHaveProperty("allocatedMilli");
  });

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
    expect(Object.keys(guest).sort()).toEqual([...Object.keys(safe), "productId"].sort());
    expect(Object.keys(guest.units[0]).sort()).toEqual(["id", "label", "price"]);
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
