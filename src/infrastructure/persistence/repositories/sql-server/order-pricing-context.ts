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
  const [customers, products, variants, prices, batches, allocations, policies] = await Promise.all(
    [
      scope && scope.customerId === undefined
        ? Promise.resolve([])
        : transaction.customer.findMany({
            where: { id: scope?.customerId },
            select: {
              id: true,
              code: true,
              name: true,
              businessName: true,
              mobile: true,
              type: true,
              group: true,
              statusId: true,
              debt: true,
              creditLimit: true,
              offerBps: true,
              priceListRef: { select: { code: true } },
            },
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
          baseUnitId: true,
          variantUnit_variantRef: {
            select: { baseFactor: true, unitId: true },
            orderBy: { id: "asc" },
          },
        },
        orderBy: { id: "asc" },
      }),
      transaction.productPrice.findMany({
        where: { variantId: variantIds },
        select: {
          variantId: true,
          unitId: true,
          customerId: true,
          amount: true,
          priceListRef: { select: { code: true } },
        },
        orderBy: { id: "asc" },
      }),
      transaction.batch.findMany({
        where: { variantId: variantIds },
        select: {
          id: true,
          variantId: true,
          receivedAt: true,
          expiresAt: true,
          costPerBaseUnit: true,
        },
        orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
      }),
      transaction.allocation.findMany({
        where: {
          sellerId: scope?.sellerId,
          batchRef: variantIds ? { variantId: variantIds } : undefined,
        },
        select: { id: true, sellerId: true, batchId: true, remaining: true },
        orderBy: { id: "asc" },
      }),
      transaction.pricingPolicy.findMany({
        select: { definition: true },
        take: 2,
        orderBy: { id: "asc" },
      }),
    ],
  );
  const unitIds = variantIds
    ? [
        ...new Set([
          ...variants.flatMap(({ baseUnitId, variantUnit_variantRef }) => [
            baseUnitId,
            ...variantUnit_variantRef.map(({ unitId }) => unitId),
          ]),
          ...prices.map(({ unitId }) => unitId),
        ]),
      ]
    : undefined;
  const units =
    unitIds?.length === 0
      ? []
      : await transaction.unit.findMany({
          where: unitIds ? { id: { in: unitIds } } : undefined,
          select: { id: true, code: true, label: true, maxDecimals: true, ...titles },
          orderBy: { id: "asc" },
        });
  if (policies.length !== 1) throw new Error("Expected one SQL Server pricing policy.");
  const policy = sqlPricingPolicySchema.parse(JSON.parse(policies[0].definition));
  const customerType = z.enum(["individual", "business"]);
  const unitCodes = new Map(units.map(({ id, code }) => [id, code]));
  /** Resolves a unit from the same transaction, including inactive or legacy references. */
  function unitCode(id: number) {
    const code = unitCodes.get(id);
    if (code === undefined)
      throw new Error("SQL Server pricing context is missing a referenced unit.");
    return code;
  }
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
          baseUnitId,
          variantUnit_variantRef,
          ...title
        }) => ({
          id,
          productId,
          name: locale ? resolveLocalizedTitle(locale, title, name) : name,
          sku,
          barcode: barcode ?? undefined,
          active,
          baseUnit: unitCode(baseUnitId),
          units: variantUnit_variantRef.map(({ unitId, baseFactor }) => ({
            unitId: unitCode(unitId),
            baseFactor,
          })),
        }),
      ),
      units: units.map(({ code, label, maxDecimals, ...title }) => ({
        id: code,
        label: locale ? resolveLocalizedTitle(locale, title, label) : label,
        maxDecimals,
      })),
      prices: prices.map(({ variantId, unitId, priceListRef, customerId, amount }) => ({
        variantId,
        unitId: unitCode(unitId),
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
