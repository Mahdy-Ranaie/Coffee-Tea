import type { PrismaClient } from "@prisma/client";
import { expect, it, vi } from "vitest";
import { SqlServerOrderCatalog } from "@/infrastructure/persistence/repositories/sql-server/order-catalog";
import { readSqlOrderPricingContext } from "@/infrastructure/persistence/repositories/sql-server/order-pricing-context";

it.each([undefined, "fa"] as const)(
  "projects catalog title fields only for locale %s",
  async (locale) => {
    const categoryTitle = {
      code: "tea",
      label: "Tea",
      titleFa: "\u0686\u0627\u06cc",
      titleEn: "tea",
    };
    const category = vi.fn().mockResolvedValue([{ ...categoryTitle, parentRef: null }]);
    const product = vi.fn().mockResolvedValue([
      {
        id: 1,
        name: "Original",
        description: "",
        active: true,
        published: true,
        mediaKey: null,
        titleFa: null,
        titleEn: "localized",
        categoryRef: categoryTitle,
      },
    ]);
    const variant = vi.fn().mockResolvedValue([
      {
        id: 1,
        productId: 1,
        name: "Original variant",
        sku: "TEA",
        barcode: null,
        active: true,
        titleFa: null,
        titleEn: null,
        baseUnitId: 7,
        variantUnit_variantRef: [{ baseFactor: 1, unitId: 7 }],
      },
    ]);
    const unit = vi
      .fn()
      .mockResolvedValue([
        { id: 7, code: "g", label: "Gram", maxDecimals: 0, titleFa: " ", titleEn: "gram" },
      ]);
    const empty = { findMany: vi.fn().mockResolvedValue([]) };
    const price = vi.fn().mockResolvedValue([
      {
        variantId: 1,
        unitId: 7,
        customerId: null,
        amount: 40n,
        priceListRef: { code: "retail" },
      },
    ]);
    const client = {
      category: { findMany: category },
      product: { findMany: product },
      variant: { findMany: variant },
      unit: { findMany: unit },
      productPrice: { findMany: price },
      batch: empty,
      allocation: empty,
      pricingPolicy: {
        findMany: vi.fn().mockResolvedValue([
          {
            definition: JSON.stringify({
              orderPrefix: "ORD",
              invoicePrefix: "INV",
              combination: "stack",
              sellerDiscountLimitBps: 0,
              finalOfferLimitBps: 0,
              taxes: [],
              charges: [],
            }),
          },
        ]),
      },
    } as unknown as PrismaClient;
    const repository = new SqlServerOrderCatalog(client, () => "2026-12-06T00:00:00Z", locale);

    const categoryLabel = locale ? categoryTitle.titleFa : categoryTitle.label;
    await expect(repository.catalogCategories()).resolves.toEqual([
      { code: "tea", label: categoryLabel },
    ]);
    const { catalog } = await readSqlOrderPricingContext(client, { variantIds: [1], locale });
    expect(catalog.products[0]).toMatchObject({
      name: locale ? "localized" : "Original",
      category: categoryLabel,
      categoryCode: "tea",
    });
    expect(catalog.variants[0]).toMatchObject({
      name: "Original variant",
      sku: "TEA",
      baseUnit: "g",
      units: [{ unitId: "g", baseFactor: 1 }],
    });
    expect(catalog.units[0]).toMatchObject({ label: locale ? "gram" : "Gram", id: "g" });
    expect(catalog.prices[0]).toMatchObject({ unitId: "g", amount: "40" });
    expect(unit).toHaveBeenCalledTimes(1);
    expect(unit.mock.calls[0][0].where).toEqual({ id: { in: [7] } });
    expect(variant.mock.calls[0][0].select).not.toHaveProperty("baseUnitRef");
    expect(price.mock.calls[0][0].select).not.toHaveProperty("unitRef");

    const selections = [
      category.mock.calls[0][0].select,
      product.mock.calls[0][0].select,
      product.mock.calls[0][0].select.categoryRef.select,
      variant.mock.calls[0][0].select,
      unit.mock.calls[0][0].select,
    ];
    for (const select of selections) {
      if (locale) expect(select).toMatchObject({ titleFa: true, titleEn: true });
      else {
        expect(select).not.toHaveProperty("titleFa");
        expect(select).not.toHaveProperty("titleEn");
      }
    }
  },
);
