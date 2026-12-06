import { describe, expect, it } from "vitest";
import { authorizationMutationSchemas } from "@/application/validation/authorization";
import { publicCatalogSchema } from "@/application/validation/catalog";
import { demoLabelSchema } from "@/application/validation/demo";
import { parseGridQuery } from "@/application/validation/grid-query";
import {
  customerGridSchema,
  orderCommandSchema,
  productGridSchema,
} from "@/application/validation/orders";
import { registrationSchema } from "@/application/validation/provisioning";
import { gridContains } from "@/infrastructure/persistence/repositories/sql-server/grid-search";

describe("business text input policy", () => {
  it("normalizes display text while preserving Persian and Arabic spelling and exact identifiers", () => {
    expect(
      authorizationMutationSchemas["role.create"].parse({
        code: "Sales_Lead",
        accountTypeId: 1,
        label: " MiXeD فارسي كاف ",
        description: " Plain TEXT ",
        titleFa: " فارسي كاف ",
        titleEn: " English TITLE ",
      }),
    ).toEqual({
      code: "Sales_Lead",
      accountTypeId: 1,
      label: "mixed فارسي كاف",
      description: "plain text",
      titleFa: "فارسي كاف",
      titleEn: "english title",
    });
    const credentials = {
      mobile: "+12025550129",
      password: "AaB-CdEF123!",
      confirmation: "AaB-CdEF123!",
    };
    expect(registrationSchema.parse({ ...credentials, name: " New NAME " })).toEqual({
      ...credentials,
      name: "new name",
    });
  });

  it("applies field rules after normalization and returns the original field guidance", () => {
    const result = demoLabelSchema.safeParse({ label: "İ".repeat(21) });
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({ path: ["label"], message: "label_max" }),
    );
    expect(demoLabelSchema.safeParse({ label: " \t" }).error?.issues).toMatchObject([
      { path: ["label"], message: "label_required" },
    ]);
    expect(
      orderCommandSchema.safeParse({ action: "cancel", revision: 1, note: " " }).error?.issues,
    ).toMatchObject([{ path: ["note"], message: "required" }]);
  });

  it("normalizes search and free-text filters without folding category codes or enum values", () => {
    expect(
      parseGridQuery(publicCatalogSchema, [
        ["search", " CoFfEe "],
        ["filter.variant", " MEDIUM "],
      ]),
    ).toMatchObject({
      ok: true,
      data: { search: "coffee", "filter.variant": "medium" },
    });
    expect(
      customerGridSchema.parse({ kind: "customers", "filter.group": " WHOLESALE " }),
    ).toMatchObject({ "filter.group": "wholesale" });
    expect(
      productGridSchema.parse({
        kind: "products",
        customerId: "1",
        "filter.category": "ExactCode",
      }),
    ).toMatchObject({ "filter.category": "ExactCode" });
    expect(publicCatalogSchema.safeParse({ "filter.availability": "AVAILABLE" }).success).toBe(
      false,
    );
    expect(gridContains(" CoFfEe%_ ")).toBe("%coffee~%~_%");
  });
});
