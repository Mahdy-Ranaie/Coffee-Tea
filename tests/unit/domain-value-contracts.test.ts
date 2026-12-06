import { describe, expect, it } from "vitest";
import { AccountStatus, AccountType } from "@/domain/entities/account";
import { orderStatuses } from "@/domain/entities/order";
import {
  applyRate,
  discountAmount,
  roundAmount,
  scaledDecimal,
} from "@/domain/services/order-arithmetic";
import { passwordLoginSchema, otpLoginSchema } from "@/application/validation/authentication";
import {
  authorizationGridSchema,
  authorizationMutationSchemas,
} from "@/application/validation/authorization";
import { publicCatalogSchema, sellerCatalogSchema } from "@/application/validation/catalog";
import { demoGridQuery, demoLabelSchema } from "@/application/validation/demo";
import { parseGridQuery } from "@/application/validation/grid-query";
import {
  customerGridSchema,
  discountSchema,
  orderCommandSchema,
  orderDraftSchema,
  orderGridSchema,
  productGridSchema,
} from "@/application/validation/orders";
import { accountAdminGridSchema, accountIdSchema } from "@/application/validation/provisioning";
import { CatalogViewType, resolveCatalogPreferences } from "@/lib/catalog-preferences";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
describe("production value boundaries over synthetic test inputs", () => {
  it("accepts every persisted order stage and keeps terminal semantics distinct from commands", () => {
    expect(orderStatuses).toEqual([
      "DRAFT",
      "PENDING",
      "CONFIRMED",
      "PROCESSING",
      "READY",
      "COMPLETED",
      "CANCELLED",
    ]);
    for (const stage of orderStatuses) {
      expect(orderGridSchema.parse({ "filter.status": stage })["filter.status"]).toBe(stage);
      expect(
        orderCommandSchema.safeParse({ action: stage, revision: 1, note: "test" }).success,
      ).toBe(false);
    }
    for (const action of [
      "accept",
      "submit",
      "confirm",
      "process",
      "ready",
      "complete",
      "cancel",
    ]) {
      expect(orderCommandSchema.safeParse({ action, revision: 1, note: "reason" }).success).toBe(
        true,
      );
    }
    for (const action of ["accept", "cancel"]) {
      expect(orderCommandSchema.safeParse({ action, revision: 1, note: " " }).success).toBe(false);
    }
    expect(
      orderCommandSchema.safeParse({
        action: "process",
        revision: 1,
        note: "",
        finalOffer: { kind: "fixed", value: "10" },
      }).success,
    ).toBe(false);
  });

  it("enforces monetary and quantity precision at their lower and upper boundaries", () => {
    const discount = { kind: "percent", value: "0" } as const;
    const line = { variantId: 1, unitId: "kg", quantity: "۰٫۰۰۱", discount };
    const input = {
      customerId: 1,
      lines: [{ ...line, quantity: "۰.۰۰۱" }],
      orderDiscount: discount,
      useCustomerOffer: false,
      notes: "",
    };
    expect(orderDraftSchema.parse(input).lines[0].quantity).toBe("0.001");
    for (const quantity of ["0", "0.000", "-1", "1.0001", "10000000", "1e2"])
      expect(orderDraftSchema.safeParse({ ...input, lines: [{ ...line, quantity }] }).success).toBe(
        false,
      );
    expect(
      orderDraftSchema.safeParse({ ...input, lines: Array(40).fill(input.lines[0]) }).success,
    ).toBe(true);
    expect(
      orderDraftSchema.safeParse({ ...input, lines: Array(41).fill(input.lines[0]) }).success,
    ).toBe(false);
    expect(discountSchema.parse({ kind: "percent", value: "۱۰۰.۰۰" })).toEqual({
      kind: "percent",
      value: "100.00",
    });
    for (const spec of [
      { kind: "percent", value: "100.01" },
      { kind: "percent", value: "0.001" },
      { kind: "fixed", value: "1000000000000000" },
    ])
      expect(discountSchema.safeParse(spec).success).toBe(false);
    expect(scaledDecimal("9999999.001", 3)).toBe(9_999_999_001n);
    expect(roundAmount(4n, 10n)).toBe(0n);
    expect(roundAmount(5n, 10n)).toBe(1n);
    expect(applyRate(3n, 5_000n)).toBe(2n);
    expect(discountAmount(101n, { kind: "fixed", value: "10" }, 1000, "test")).toBe(10n);
    expect(() => discountAmount(1n, { kind: "percent", value: "10.01" }, 1000, "test")).toThrow(
      "INVALID_INPUT",
    );
    expect(() => discountAmount(100n, { kind: "fixed", value: "11" }, 1000, "test")).toThrow(
      "INVALID_INPUT",
    );
  });

  it("validates lifecycle, classification, grant codes and public authentication values", () => {
    for (const status of ["ACTIVE", "INACTIVE", "PENDING_ACTIVATION"]) {
      expect(Object.values(AccountStatus)).toContain(status);
      expect(accountAdminGridSchema.safeParse({ "filter.status": status }).success).toBe(true);
    }
    for (const classification of ["STAFF", "CUSTOMER"]) {
      expect(Object.values(AccountType)).toContain(classification);
      expect(
        authorizationGridSchema.safeParse({ "filter.classification": classification }).success,
      ).toBe(true);
    }
    for (const token of ["active", "GUEST", "staff", "DELETED"]) {
      expect(accountAdminGridSchema.safeParse({ "filter.status": token }).success).toBe(false);
      expect(accountAdminGridSchema.safeParse({ "filter.classification": token }).success).toBe(
        false,
      );
    }
    for (const invalid of ["0", "01", "-1", "9007199254740992"])
      expect(accountIdSchema.safeParse(invalid).success).toBe(false);
    expect(accountIdSchema.parse("9007199254740991")).toBe(Number.MAX_SAFE_INTEGER);
    const metadata = { label: " Workflow ", description: "" };
    expect(
      authorizationMutationSchemas["permission.create"].parse({ ...metadata, code: "order.qaView" })
        .label,
    ).toBe("workflow");
    for (const code of ["order", "Order.view", "order..view", "order.view-value"])
      expect(
        authorizationMutationSchemas["permission.create"].safeParse({ ...metadata, code }).success,
      ).toBe(false);
    const mobile = "+12025550130";
    expect(otpLoginSchema.parse({ mobile, otp: "۰۰۰۰۰۱" }).otp).toBe("000001");
    expect(otpLoginSchema.safeParse({ mobile, otp: 123456 }).success).toBe(false);
    expect(
      passwordLoginSchema.safeParse({ mobile, password: "example", role: "Admin" }).success,
    ).toBe(false);
  });

  it("enforces catalog, grid and preference allowlists and inclusive range boundaries", () => {
    expect(
      orderGridSchema.parse({ "filter.from": "۱۴۰۵/۰۹/۰۱", "filter.to": "1405-09-01" })[
        "filter.from"
      ],
    ).toBe("1405-09-01");
    expect(
      orderGridSchema.safeParse({ "filter.from": "1405-09-02", "filter.to": "1405-09-01" }).success,
    ).toBe(false);
    expect(
      customerGridSchema.safeParse({ kind: "customers", "filter.type": "business" }).success,
    ).toBe(true);
    expect(
      customerGridSchema.safeParse({ kind: "customers", "filter.type": "staff" }).success,
    ).toBe(false);
    expect(productGridSchema.parse({ kind: "products", customerId: "999999999" }).customerId).toBe(
      999999999,
    );
    expect(
      productGridSchema.safeParse({ kind: "products", customerId: "1000000000" }).success,
    ).toBe(false);
    expect(
      publicCatalogSchema.parse({ "filter.minPrice": "۱۰۰", "filter.maxPrice": "100" })[
        "filter.minPrice"
      ],
    ).toBe("100");
    expect(
      publicCatalogSchema.safeParse({ "filter.minPrice": "101", "filter.maxPrice": "100" }).success,
    ).toBe(false);
    expect(sellerCatalogSchema.safeParse({ mode: "public", customerId: "1" }).success).toBe(false);
    expect(parseGridQuery(demoGridQuery, new URLSearchParams("page=1&page=2")).ok).toBe(false);
    expect(
      demoGridQuery.safeParse({ "filter.category": "tea", "filter.status": "unavailable" }).success,
    ).toBe(true);
    expect(
      demoGridQuery.safeParse({ "filter.category": "equipment", "filter.status": "sold" }).success,
    ).toBe(false);
    expect(demoLabelSchema.safeParse({ label: "چای" }).success).toBe(true);
    const preference = {
      ...resolveCatalogPreferences("selection"),
      sortBy: "stock",
      layout: CatalogViewType.Grid,
    };
    const cookie = (values: object) => encodeURIComponent(JSON.stringify(values));
    expect(resolveCatalogPreferences("selection", cookie(preference)).sortBy).toBe("stock");
    expect(resolveCatalogPreferences("public", cookie(preference)).sortBy).toBe("name");
    expect(resolveCatalogPreferences("public", cookie({ ...preference, columns: 5 })).layout).toBe(
      CatalogViewType.DataGrid,
    );
    expect(resolveCatalogPreferences("presentation", "%bad")).toMatchObject({
      layout: CatalogViewType.Showcase,
      columns: 3,
    });
  });
});
