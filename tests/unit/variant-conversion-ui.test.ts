import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { catalogPreviewMessages } from "@/features/catalog/catalog-preview-messages";
import { LiveVariantConversionEditor } from "@/features/catalog/catalog-live-variant-conversions";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const { submit, query, captureForm } = vi.hoisted(() => ({
  submit: vi.fn(),
  query: vi.fn(),
  captureForm: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@tanstack/react-query", () => ({ useQuery: query }));
vi.mock("@/features/catalog/catalog-preview-provider", () => ({
  useCatalogPreview: () => ({ labels: catalogPreviewMessages("en"), locale: "en" }),
}));
vi.mock("@/features/catalog/catalog-preview-forms", () => ({
  PreviewField: ({ label, children }: { label: string; children: (p: object) => ReactNode }) =>
    createElement("label", null, label, children({})),
  PreviewLookup: ({ label, value }: { label: string; value: string }) =>
    createElement("span", null, label, " ", value),
  ProductVariantOperations: ({ children }: { children: (s: typeof submit) => ReactElement }) => {
    const form = children(submit);
    captureForm(form);
    return form;
  },
  previewControl: "mock-control",
}));
const original = {
  id: 9,
  productId: 2,
  productLabel: "Synthetic Product",
  sku: "00A-Case",
  baseUnitId: 1,
  baseUnitLabel: "gram",
  expectedState: "A".repeat(64),
  sellingUnits: [
    { unitId: 1, baseFactor: 1, label: "gram" },
    { unitId: 2, baseFactor: 1000, label: "kilogram" },
  ],
};
function installQueries() {
  query.mockImplementation(({ queryKey, enabled }) =>
    queryKey[0] === "catalog-management-detail"
      ? enabled
        ? { data: { ok: true, data: original }, isPending: false }
        : { isPending: true }
      : {
          data: {
            ok: true,
            data: {
              items: [
                { baseUnitId: 1, sellingUnitId: 2, sellingLabel: "kilogram", sellingCode: "kg" },
                { baseUnitId: 1, sellingUnitId: 3, sellingLabel: "pack", sellingCode: "pack" },
              ],
              total: 2,
              totalPages: 1,
            },
          },
          isPending: false,
        },
  );
}
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
describe("live Variant conversion editor", () => {
  it("preserves immutable identifiers, existing factors, canonical state and bounded compatibility selection", () => {
    installQueries();
    const html = renderToStaticMarkup(createElement(LiveVariantConversionEditor, { id: 9 }));
    expect(html).toContain("00A-Case");
    expect(html).not.toContain('name="sku"');
    expect(html).toContain("kilogram");
    expect(html).toContain('value="1000"');
    expect(html).toContain("pack");
    expect(html).not.toContain('<option value="2">');
    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: ["catalog-management", "unit-compatibilities", "1", 1],
        enabled: true,
      }),
    );
    vi.stubGlobal(
      "FormData",
      class {
        get() {
          return null;
        }
      },
    );
    const form = captureForm.mock.calls.at(-1)![0];
    form.props.onSubmit({ preventDefault: vi.fn(), currentTarget: {} });
    expect(submit).toHaveBeenCalledWith(
      "editVariantUnits",
      {
        id: 9,
        expectedState: original.expectedState,
        baseUnitId: 1,
        sellingUnits: [
          { unitId: 1, baseFactor: 1 },
          { unitId: 2, baseFactor: 1000 },
        ],
      },
      expect.objectContaining({ affected: ["variants", "products", "prices"] }),
    );
  });
  it("renders separately confirmed creation and does not request compatibility before base selection", () => {
    installQueries();
    const html = renderToStaticMarkup(
      createElement(LiveVariantConversionEditor, { initialProduct: 2 }),
    );
    expect(html).toContain('name="sku"');
    expect(html).toContain('name="barcode"');
    expect(html).toContain('name="name"');
    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        queryKey: ["catalog-management", "unit-compatibilities", "", 1],
        enabled: false,
      }),
    );
  });
});
