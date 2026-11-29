import type { OrderDraftInput, OrderQuote } from "@/application/dto/orders";
import type {
  CatalogCustomer,
  CatalogVariant,
  OrderCatalog,
} from "@/application/interfaces/order-repository";
import { orderShortages } from "@/application/services/order-stock";
import type {
  Discount,
  OrderLineSnapshot,
  OrderTotals,
  PricingPolicy,
  SellerAllocation,
} from "@/domain/entities/order";
import { OrderError } from "@/domain/errors/order-error";
import {
  applyRate,
  discountAmount,
  quantityScale,
  roundAmount,
  scaledDecimal,
} from "@/domain/services/order-arithmetic";

/**
 * Resolves an active customer from the catalog.
 * @throws OrderError if the customer cannot be selected.
 */
export function requireOrderCustomer(catalog: OrderCatalog, id: number) {
  const customer = catalog.customers.find((item) => item.id === id && item.active);
  if (!customer) throw new OrderError("INVALID_INPUT", "customerId");
  return customer;
}

/** Returns the fixed customer price when available, otherwise the selected list price, or null if unusable. */
export function priceUnit(
  catalog: OrderCatalog,
  customer: Pick<CatalogCustomer, "priceList"> & Partial<Pick<CatalogCustomer, "id">>,
  variantId: number,
  unitId: string,
) {
  const fixed = catalog.prices.find(
    (p) =>
      customer.id !== undefined &&
      p.variantId === variantId &&
      p.unitId === unitId &&
      p.customerId === customer.id,
  );
  const list = catalog.prices.find(
    (p) => p.variantId === variantId && p.unitId === unitId && p.priceList === customer.priceList,
  );
  const price = fixed ?? list;
  return price && /^\d+$/.test(price.amount)
    ? { price: price.amount, priceSource: fixed ? ("fixed" as const) : ("list" as const) }
    : null;
}

/** Requires both the SKU and its parent product to be active before pricing. */
function activeVariant(catalog: OrderCatalog, variantId: number) {
  const variant = catalog.variants.find((item) => item.id === variantId && item.active);
  const product =
    variant && catalog.products.find((item) => item.id === variant.productId && item.active);
  if (!variant || !product) throw new OrderError("UNAVAILABLE_PRODUCT", "lines");
  return { variant, product };
}

/** Requires an allowed sale unit and positive quantity within that unit's decimal precision. */
function requireUnit(
  catalog: OrderCatalog,
  variant: CatalogVariant,
  unitId: string,
  quantity: string,
) {
  const relation = variant.units.find((item) => item.unitId === unitId);
  const unit = catalog.units.find((item) => item.id === unitId);
  const quantityMilli = scaledDecimal(quantity, 3);
  if (
    !relation ||
    !unit ||
    (quantity.split(".")[1]?.length ?? 0) > unit.maxDecimals ||
    quantityMilli <= 0n
  ) {
    throw new OrderError("INVALID_INPUT", "lines");
  }
  return { relation, unit, quantityMilli };
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Builds reproducible quotes and invoice totals with integer arithmetic in rial and thousandths of a unit. */
export class OrderPricingService {
  /**
   * Prices each selected SKU and returns the current allocation shortages independently of pricing.
   * @param catalog - Active customer, product, unit, price and inventory reference data.
   * @param allocations - Current seller allocation balances.
   * @param sellerId - Seller whose available stock is evaluated.
   * @param input - Validated order draft.
   * @param at - Timestamp used to evaluate eligible batches.
   * @returns Priced line snapshots, aggregate totals and per-SKU shortages.
   * @throws OrderError for unavailable selections, prices or invalid discounts.
   */
  quote(
    catalog: OrderCatalog,
    allocations: SellerAllocation[],
    sellerId: number,
    input: OrderDraftInput,
    at: string,
  ): OrderQuote {
    const customer = requireOrderCustomer(catalog, input.customerId);
    const lines = input.lines.map((line): OrderLineSnapshot => {
      const { variant, product } = activeVariant(catalog, line.variantId);
      const { relation, unit, quantityMilli } = requireUnit(
        catalog,
        variant,
        line.unitId,
        line.quantity,
      );
      const price = priceUnit(catalog, customer, variant.id, unit.id);
      if (!price) throw new OrderError("UNAVAILABLE_PRODUCT", "lines");
      const gross = roundAmount(BigInt(price.price) * quantityMilli, quantityScale);
      const itemDiscount = discountAmount(
        gross,
        line.discount,
        catalog.policy.sellerDiscountLimitBps,
        "lines",
      );
      return {
        productId: product.id,
        variantId: variant.id,
        sku: variant.sku,
        productName: product.name,
        variantName: variant.name,
        unitId: unit.id,
        unitLabel: unit.label,
        quantity: line.quantity,
        quantityMilli: String(quantityMilli),
        baseQuantityMilli: String(quantityMilli * BigInt(relation.baseFactor)),
        baseFactor: relation.baseFactor,
        ...price,
        discount: line.discount,
        gross: String(gross),
        itemDiscount: String(itemDiscount),
      };
    });

    return {
      lines,
      totals: this.totals(
        lines,
        input.orderDiscount,
        input.useCustomerOffer ? customer.offerBps : 0,
        catalog.policy,
      ),
      shortages: orderShortages(catalog, allocations, sellerId, lines, at),
    };
  }

  /**
   * Rechecks product activity, unit and conversion consistency against the live catalog.
   * @throws OrderError if a persisted line can no longer be fulfilled in its saved unit.
   */
  validateSavedLines(catalog: OrderCatalog, lines: OrderLineSnapshot[]) {
    for (const line of lines) {
      const { variant, product } = activeVariant(catalog, line.variantId);
      const { relation } = requireUnit(catalog, variant, line.unitId, line.quantity);
      if (product.id !== line.productId || relation.baseFactor !== line.baseFactor) {
        throw new OrderError("UNAVAILABLE_PRODUCT", "lines");
      }
    }
  }

  /**
   * Combines item, order and customer reductions before the optional final offer, then adds tax and charges.
   * @remarks The policy either stacks reductions in sequence or selects the largest of the first three. Saved line gross amounts are reused.
   * @throws OrderError when a supplied discount exceeds the applicable limits.
   */
  totals(
    lines: OrderLineSnapshot[],
    orderDiscount: Discount,
    customerOfferBps: number,
    policy: PricingPolicy,
    finalOffer?: Discount,
  ): OrderTotals {
    const subtotal = lines.reduce((total, line) => total + BigInt(line.gross), 0n);
    let item = lines.reduce((total, line) => total + BigInt(line.itemDiscount), 0n);
    let order = discountAmount(
      policy.combination === "stack" ? subtotal - item : subtotal,
      orderDiscount,
      policy.sellerDiscountLimitBps,
      "orderDiscount",
    );
    let customer = applyRate(
      policy.combination === "stack" ? subtotal - item - order : subtotal,
      BigInt(customerOfferBps),
    );
    if (policy.combination === "best") {
      if (item >= order && item >= customer) {
        order = 0n;
        customer = 0n;
      } else if (order >= customer) {
        item = 0n;
        customer = 0n;
      } else {
        item = 0n;
        order = 0n;
      }
    }
    const beforeFinal = subtotal - item - order - customer;
    const final = finalOffer
      ? discountAmount(beforeFinal, finalOffer, policy.finalOfferLimitBps, "finalOffer")
      : 0n;
    const taxable = beforeFinal - final;
    const taxes = policy.taxes.map((tax) => ({
      code: tax.code,
      amount: String(applyRate(taxable, BigInt(tax.basisPoints))),
    }));
    const taxTotal = taxes.reduce((sum, tax) => sum + BigInt(tax.amount), 0n);
    const chargeTotal = policy.charges.reduce((sum, charge) => sum + BigInt(charge.amount), 0n);
    return {
      subtotal: String(subtotal),
      itemDiscount: String(item),
      orderDiscount: String(order),
      customerDiscount: String(customer),
      finalDiscount: String(final),
      discountTotal: String(item + order + customer + final),
      taxTotal: String(taxTotal),
      chargeTotal: String(chargeTotal),
      total: String(taxable + taxTotal + chargeTotal),
      taxes,
      charges: policy.charges,
    };
  }
}
