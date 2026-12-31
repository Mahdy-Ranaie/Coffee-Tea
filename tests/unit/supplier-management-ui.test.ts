import { createElement, type ReactNode, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { catalogPreviewMessages } from "@/features/catalog/catalog-preview-messages";
import { SupplierPreviewEditor } from "@/features/catalog/inventory-preview-forms";
import { SuppliersPreview } from "@/features/catalog/inventory-preview-screens";
// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const { submit, query, context, grid } = vi.hoisted(() => ({
  submit: vi.fn(),
  query: vi.fn(),
  context: vi.fn(),
  grid: vi.fn(),
}));
vi.mock("@tanstack/react-query", () => ({ useQuery: query }));
vi.mock("@/features/catalog/catalog-preview-provider", () => ({
  useCatalogPreview: context,
  useCatalogFixtures: vi.fn(),
}));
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
  PreviewLookup: vi.fn(),
  PreviewTitles: ({ titleFa, titleEn }: { titleFa?: string; titleEn?: string }) =>
    createElement(
      "div",
      null,
      createElement("input", { name: "titleFa", defaultValue: titleFa ?? "" }),
      createElement("input", { name: "titleEn", defaultValue: titleEn ?? "" }),
    ),
  SupplierOperations: ({ children }: { children: (command: typeof submit) => ReactNode }) =>
    children(submit),
  InventoryOperations: vi.fn(),
  previewControl: "test",
}));
const row = {
  id: 9,
  code: "Case-01",
  name: "synthetic supplier",
  contactName: "Case Person",
  phone: "+989123456789",
  email: "Case.Local@example.invalid",
  titleFa: "\u06a9\u06cc",
  titleEn: "supplier title",
  active: true,
  expectedState: "A".repeat(64),
};
function install(supplierWrites: string[], locale: "en" | "fa" = "en") {
  context.mockReturnValue({
    labels: catalogPreviewMessages(locale),
    locale,
    fixtures: null,
    supplierWrites,
  });
  query.mockImplementation(({ enabled }) =>
    enabled ? { data: { ok: true, data: row }, isPending: false } : { isPending: true },
  );
}
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
it("renders exact immutable code, optional contact metadata and both localized titles in the live editor", () => {
  install(["editSupplier"]);
  const close = vi.fn(),
    element = SupplierPreviewEditor({ row, submit, close }) as ReactElement<{
      onSubmit: (event: object) => void;
    }>;
  const html = renderToStaticMarkup(element);
  expect(html).toContain('name="code"');
  expect(html).toContain("Case-01");
  expect(html).toContain('readOnly=""');
  expect(html).toContain("Case Person");
  expect(html).toContain("Case.Local@example.invalid");
  expect(html).toContain("\u06a9\u06cc");
  expect(html).toContain("supplier title");
  vi.stubGlobal(
    "FormData",
    class {
      get(key: string) {
        return (
          (
            {
              code: row.code,
              name: "new name",
              contactName: "",
              phone: row.phone,
              email: row.email,
              titleFa: "\u06cc",
              titleEn: "",
            } as Record<string, string>
          )[key] ?? ""
        );
      }
    },
  );
  element.props.onSubmit({ preventDefault: vi.fn(), currentTarget: {} });
  expect(submit).toHaveBeenCalledWith(
    "editSupplier",
    {
      id: 9,
      expectedState: row.expectedState,
      name: "new name",
      contactName: "",
      phone: row.phone,
      email: row.email,
      titleFa: "\u06cc",
      titleEn: "",
    },
    expect.objectContaining({ affected: ["suppliers"], after: close }),
  );
  expect(close).not.toHaveBeenCalled();
});
it("stages confirmed creation with bilingual and nullable contact values", () => {
  install(["createSupplier"]);
  const close = vi.fn(),
    element = SupplierPreviewEditor({ submit, close }) as ReactElement<{
      onSubmit: (event: object) => void;
    }>;
  const html = renderToStaticMarkup(element);
  expect(html).toContain('name="titleFa"');
  expect(html).toContain('name="titleEn"');
  expect(html).not.toContain('readOnly=""');
  vi.stubGlobal(
    "FormData",
    class {
      get(key: string) {
        return (
          (
            { code: "New-Case", name: "name", titleFa: "\u06a9", titleEn: "Name" } as Record<
              string,
              string
            >
          )[key] ?? ""
        );
      }
    },
  );
  element.props.onSubmit({ preventDefault: vi.fn(), currentTarget: {} });
  expect(submit).toHaveBeenCalledWith(
    "createSupplier",
    {
      code: "New-Case",
      name: "name",
      titleFa: "\u06a9",
      titleEn: "Name",
      contactName: "",
      phone: "",
      email: "",
    },
    expect.objectContaining({ affected: ["suppliers"], after: close }),
  );
  expect(close).not.toHaveBeenCalled();
});
it("shows only independently authorized lifecycle and metadata actions with localized names", () => {
  install(["archiveSupplier"], "fa");
  const html = renderToStaticMarkup(createElement(SuppliersPreview));
  expect(html).toContain(catalogPreviewMessages("fa").suppliers);
  let props = grid.mock.calls.at(-1)![0];
  expect(props.rowActions(row).map((a: { id: string }) => a.id)).toEqual(["active"]);
  expect(props.rowActions({ ...row, active: false })).toEqual([]);
  const name = props.columns.find((c: { key: string }) => c.key === "name");
  expect(renderToStaticMarkup(name.cell(row))).toContain(row.titleFa);
  install(["editSupplier", "restoreSupplier"]);
  renderToStaticMarkup(createElement(SuppliersPreview));
  props = grid.mock.calls.at(-1)![0];
  expect(props.rowActions(row).map((a: { id: string }) => a.id)).toEqual(["edit"]);
  expect(props.rowActions({ ...row, active: false }).map((a: { id: string }) => a.id)).toEqual([
    "edit",
    "active",
  ]);
  install([]);
  renderToStaticMarkup(createElement(SuppliersPreview));
  expect(grid.mock.calls.at(-1)![0].rowActions(row)).toEqual([]);
  expect(submit).not.toHaveBeenCalled();
});
