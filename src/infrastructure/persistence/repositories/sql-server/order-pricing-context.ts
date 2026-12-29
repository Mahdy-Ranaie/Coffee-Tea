import "server-only";
import { CustomerStatus } from "@/domain/entities/status";

import type { Prisma } from "@prisma/client";
import { z } from "zod";
import type { IOrderCatalogRepository } from "@/application/interfaces/order-repository";
import { resolveLocalizedTitle } from "@/lib/localized-title";
import type { Locale } from "@/lib/preferences";
import { selectLocalizedTitleFields } from "./localized-title";

const money = z.string().regex(/^\d+$/);
/** Shape stored in the pricing policy and copied into immutable revisions. */
export const sqlPricingPolicySchema = z.object({
  orderPrefix: z.string().min(1),
  invoicePrefix: z.string().min(1),
  combination: z.enum(["stack", "best"]),
  sellerDiscountLimitBps: z.int().min(0).max(10000),
  finalOfferLimitBps: z.int().min(0).max(10000),
  taxes: z.array(z.object({ code: z.string(), basisPoints: z.int().nonnegative() })),
  charges: z.array(z.object({ code: z.string(), amount: money })),
});

/**
 * Loads consistent relational quote inputs using the caller's transaction.
 * Preserves integer rial and thousandth-unit precision. Invalid policies or
 * allocations that cannot be represented by the existing contract throw.
 */
export async function readSqlOrderPricingContext(
  transaction: Pick<
    Prisma.TransactionClient,
    | "customer"
    | "product"
    | "variant"
    | "unit"
    | "productPrice"
    | "batch"
    | "allocation"
    | "pricingPolicy"
  >,
  scope?: { variantIds: number[]; customerId?: number; sellerId?: number; locale?: Locale },
): ReturnType<IOrderCatalogRepository["readPricingContext"]> {
  const variantIds = scope ? { in: scope.variantIds } : undefined;
  const locale = scope?.locale;
  const titles = selectLocalizedTitleFields(locale);
  const [customers, products, variants, units, prices, batches, allocations, policies] =
    await Promise.all([
      scope && scope.customerId === undefined
        ? Promise.resolve([])
        : transaction.customer.findMany({
            where: { id: scope?.customerId },
            include: { priceListRef: { select: { code: true } } },
            orderBy: { id: "asc" },
          }),
      transaction.product.findMany({
        where: variantIds ? { variant_productRef: { some: { id: variantIds } } } : undefined,
        select: {
          id: true,
          name: true,
          description: true,
          active: true,
          published: true,
          mediaKey: true,
          ...titles,
          categoryRef: { select: { code: true, label: true, ...titles } },
        },
        orderBy: { id: "asc" },
      }),
      transaction.variant.findMany({
        where: { id: variantIds },
        select: {
          id: true,
          productId: true,
          name: true,
          sku: true,
          barcode: true,
          active: true,
          ...titles,
          baseUnitRef: { select: { code: true } },
          variantUnit_variantRef: {
            select: { baseFactor: true, unitRef: { select: { code: true } } },
            orderBy: { id: "asc" },
          },
        },
        orderBy: { id: "asc" },
      }),
      transaction.unit.findMany({
        select: { code: true, label: true, maxDecimals: true, ...titles },
        orderBy: { id: "asc" },
      }),
      transaction.productPrice.findMany({
        where: { variantId: variantIds },
        include: { priceListRef: { select: { code: true } }, unitRef: { select: { code: true } } },
        orderBy: { id: "asc" },
      }),
      transaction.batch.findMany({
        where: { variantId: variantIds },
        orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
      }),
      transaction.allocation.findMany({
        where: {
          sellerId: scope?.sellerId,
          batchRef: variantIds ? { variantId: variantIds } : undefined,
        },
        orderBy: { id: "asc" },
      }),
      transaction.pricingPolicy.findMany({ take: 2, orderBy: { id: "asc" } }),
    ]);
  if (policies.length !== 1) throw new Error("Expected one SQL Server pricing policy.");
  const policy = sqlPricingPolicySchema.parse(JSON.parse(policies[0].definition));
  const customerType = z.enum(["individual", "business"]);
  return {
    catalog: {
      customers: customers.map(
        ({
          id,
          code,
          name,
          businessName,
          mobile,
          type,
          group,
          statusId,
          debt,
          creditLimit,
          offerBps,
          priceListRef,
        }) => ({
          id,
          code,
          name,
          businessName: businessName ?? undefined,
          mobile: mobile ?? "",
          type: customerType.parse(type),
          group,
          active: CustomerStatus.fromId(statusId) === CustomerStatus.ACTIVE,
          debt: String(debt),
          creditLimit: String(creditLimit),
          offerBps,
          priceList: priceListRef.code,
        }),
      ),
      products: products.map(
        ({ id, name, description, active, published, mediaKey, categoryRef, ...title }) => ({
          id,
          name: locale ? resolveLocalizedTitle(locale, title, name) : name,
          description,
          active,
          published,
          thumbnail: mediaKey ?? undefined,
          category: locale
            ? resolveLocalizedTitle(locale, categoryRef, categoryRef.label)
            : categoryRef.label,
          categoryCode: categoryRef.code,
        }),
      ),
      variants: variants.map(
        ({
          id,
          productId,
          name,
          sku,
          barcode,
          active,
          baseUnitRef,
          variantUnit_variantRef,
          ...title
        }) => ({
          id,
          productId,
          name: locale ? resolveLocalizedTitle(locale, title, name) : name,
          sku,
          barcode: barcode ?? undefined,
          active,
          baseUnit: baseUnitRef.code,
          units: variantUnit_variantRef.map(({ unitRef, baseFactor }) => ({
            unitId: unitRef.code,
            baseFactor,
          })),
        }),
      ),
      units: units.map(({ code, label, maxDecimals, ...title }) => ({
        id: code,
        label: locale ? resolveLocalizedTitle(locale, title, label) : label,
        maxDecimals,
      })),
      prices: prices.map(({ variantId, unitRef, priceListRef, customerId, amount }) => ({
        variantId,
        unitId: unitRef.code,
        priceList: priceListRef?.code,
        customerId: customerId ?? undefined,
        amount: String(amount),
      })),
      batches: batches.map(({ id, variantId, receivedAt, expiresAt, costPerBaseUnit }) => ({
        id,
        variantId,
        receivedAt: receivedAt.toISOString(),
        expiresAt: expiresAt?.toISOString() ?? null,
        costPerBaseUnit: String(costPerBaseUnit),
      })),
      policy,
    },
    allocations: allocations.map(({ id, sellerId, batchId, remaining }) => {
      const milli = remaining.times(1000);
      if (milli.isNegative() || !milli.isInteger()) {
        throw new Error("Seller allocation exceeds the order quantity precision.");
      }
      return { id, sellerId, batchId, remainingMilli: milli.toFixed(0) };
    }),
  };
}
