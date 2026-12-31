import { createElement, type ReactNode, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { catalogPreviewMessages } from "@/features/catalog/catalog-preview-messages";
import { PricePreviewForm } from "@/features/catalog/catalog-unit-price-forms";
import { ProductPricesPreview } from "@/features/catalog/catalog-unit-price-screens";
// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const { submit, query, context, grid } = vi.hoisted(() => ({
  submit: vi.fn(),
  query: vi.fn(),
  context: vi.fn(),
  grid: vi.fn(),
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: query }));
vi.mock("@/features/catalog/catalog-preview-provider", () => ({ useCatalogPreview: context }));
vi.mock("@/features/catalog/catalog-preview-grid", () => ({
  CatalogGrid: (props: object) => {
    grid(props);
    return createElement("div");
  },
  wireCatalogGrid: vi.fn(),
}));
vi.mock("@/features/catalog/catalog-preview-forms", () => ({
  PreviewField: ({ label, children }: { label: string; children: (props: object) => ReactNode }) =>
    createElement("label", null, label, children({})),
  PreviewLookup: ({ kind }: { kind: string }) => createElement("span", { "data-kind": kind }),
  PriceOperations: ({ children }: { children: (command: typeof submit) => ReactNode }) =>
    children(submit),
  UnitOperations: vi.fn(),
  PreviewTitles: vi.fn(),
  previewControl: "test",
}));
const row = {
  id: 9,
  sku: "SYN-01",
  variantId: 2,
  variantLabel: "Synthetic Variant",
  unitId: 3,
  unitLabel: "Pack",
  customerId: null,
  priceListId: 4,
  scopeLabel: "List",
  amount: "9223372036854775807",
  expectedState: "A".repeat(64),
};
function install(priceWrites: string[]) {
  context.mockReturnValue({
    labels: catalogPreviewMessages("en"),
    locale: "en",
    fixtures: null,
    priceWrites,
    reads: {},
  });
  query.mockImplementation(({ enabled }) =>
    enabled
      ? {
          data: {
            ok: true,
            data: {
              sellingUnits: [
                { unitId: 1, label: "Gram" },
                { unitId: 3, label: "Pack" },
              ],
            },
          },
          isPending: false,
        }
      : { isPending: true },
  );
}
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
it("displays immutable Price identity and maximum exact amount, submits only state and amount for confirmation", () => {
  install(["editPrice"]);
  const props = { row, initialVariant: "", priceScopes: ["list"] as const, submit, close: vi.fn() };
  const element = PricePreviewForm(props) as ReactElement<{ onSubmit: (event: object) => void }>;
  const html = renderToStaticMarkup(element);
  expect(html).toContain(row.amount);
  expect(html).toContain(row.sku);
  expect(html).toContain(row.scopeLabel);
  expect(html).not.toContain('name="variantId"');
  expect(html).not.toContain('name="scope"');
  vi.stubGlobal(
    "FormData",
    class {
      get() {
        return "9007199254740993";
      }
    },
  );
  element.props.onSubmit({ preventDefault: vi.fn(), currentTarget: {} });
  expect(submit).toHaveBeenCalledWith(
    "editPrice",
    { id: 9, expectedState: row.expectedState, amount: "9007199254740993" },
    expect.objectContaining({ affected: ["prices"], after: props.close }),
  );
  expect(props.close).not.toHaveBeenCalled();
});
it("limits new Price selectors to actual configured selling Units and the authorized customer scope", () => {
  install(["createPrice"]);
  const html = renderToStaticMarkup(
    createElement(PricePreviewForm, {
      initialVariant: "2",
      priceScopes: ["customer"],
      submit,
      close: vi.fn(),
    }),
  );
  expect(html).toContain("Gram");
  expect(html).toContain("Pack");
  expect(html).toContain('data-kind="customers"');
  expect(html).not.toContain('data-kind="priceLists"');
  expect(query).toHaveBeenCalledWith(
    expect.objectContaining({
      enabled: true,
      queryKey: ["catalog-management-detail", "variants", 2],
    }),
  );
});
it("only exposes individually authorized actions and formats grid amounts without rounding", () => {
  install(["removePrice"]);
  renderToStaticMarkup(createElement(ProductPricesPreview, { priceScopes: ["list"] }));
  let props = grid.mock.calls.at(-1)![0];
  expect(props.rowActions(row).map((action: { id: string }) => action.id)).toEqual(["remove"]);
  const amount = props.columns.find((column: { key: string }) => column.key === "amount");
  expect(renderToStaticMarkup(amount.cell(row))).toContain("9,223,372,036,854,775,807");
  install([]);
  renderToStaticMarkup(createElement(ProductPricesPreview, { priceScopes: ["list"] }));
  props = grid.mock.calls.at(-1)![0];
  expect(props.rowActions(row)).toEqual([]);
  expect(submit).not.toHaveBeenCalled();
});
