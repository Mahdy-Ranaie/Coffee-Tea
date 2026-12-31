"use client";

import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { dialogContent, dialogOverlay } from "@/components/dialogs/modal";
import { Button, buttonStyles } from "@/components/ui/button";
import type {
  CategoryRow,
  CatalogManagementDisplayRows,
} from "@/application/dto/catalog-management";
import {
  categorySorts,
  managementProductSorts,
  managementVariantSorts,
} from "@/application/validation/catalog-management";
import { resolveLocalizedTitle } from "@/lib/localized-title";
import { getMessages } from "@/lib/messages";
import { catalogManagementApi } from "./catalog-management-api";
import { CatalogGrid, wireCatalogGrid, type CatalogGridFilter } from "./catalog-preview-grid";
import { CategoryEditor, PreviewSelectionError } from "./catalog-preview-editors";
import { CategoryOperations, PreviewLookup, PreviewOperations } from "./catalog-preview-forms";
import { useCatalogPreview } from "./catalog-preview-provider";

const base = "/staff/catalog/";

function booleanFilter(value?: string) {
  return value === "true" || value === "false" ? value : undefined;
}
function stateFilter(
  field: string,
  label: string,
  enabled: string,
  disabled: string,
): CatalogGridFilter {
  return {
    field,
    label,
    options: [
      { value: "true", label: enabled },
      { value: "false", label: disabled },
    ],
  };
}

function plainTitle(value: string) {
  return <bdi>{value}</bdi>;
}

/** Categories grid with independent move confirmation and contextual product navigation. */
export function CategoriesPreview() {
  const { fixtures, reads, labels, locale, categoryWrites } = useCatalogPreview();
  const [editor, setEditor] = useState<{
    row?: CategoryRow;
    liveId?: number;
    move?: boolean;
    opening?: number;
  }>();
  const opening = useRef(0);
  const detail = useQuery({
    queryKey: ["catalog-management", "category-edit", editor?.liveId, editor?.opening],
    enabled: editor?.liveId !== undefined,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: ({ signal }) => {
      if (editor?.liveId === undefined) throw new Error("Missing selected category");
      return catalogManagementApi.detail("categories", editor.liveId, signal);
    },
  });
  const editorRow =
    editor?.row ?? (editor?.liveId !== undefined && detail.data?.ok ? detail.data.data : undefined);
  const editorTrigger = useRef<HTMLButtonElement>(null);
  const [parent, setParent] = useState("");
  const [category, setCategory] = useState("");
  const editorTitle = editor?.move
    ? labels.moveParent
    : editor?.row || editor?.liveId !== undefined
      ? labels.edit
      : labels.create;
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">{labels.categories}</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        <PreviewLookup
          kind="categories"
          name="categoryId"
          label={labels.category}
          value={category}
          onChange={setCategory}
        />
        <PreviewLookup
          kind="categories"
          name="parentId"
          label={labels.parent}
          value={parent === "root" ? "" : parent}
          onChange={setParent}
        />
        <Button
          variant="neutral"
          aria-pressed={parent === "root"}
          onClick={() => setParent(parent === "root" ? "" : "root")}
        >
          {labels.root}
        </Button>
      </div>
      {(fixtures || categoryWrites.includes("createCategory")) && (
        <Button
          variant="positive"
          onClick={(event) => {
            editorTrigger.current = event.currentTarget;
            setEditor({});
          }}
        >
          {labels.create}
        </Button>
      )}
      <CategoryOperations feedbackInEditor={!!editor}>
        {(submit, feedback) => (
          <>
            <Dialog.Root
              open={!!editor}
              onOpenChange={(open) => {
                if (!open) setEditor(undefined);
              }}
            >
              <Dialog.Portal>
                <Dialog.Overlay className={dialogOverlay} />
                <Dialog.Content
                  className={dialogContent}
                  onCloseAutoFocus={(event) => {
                    if (editorTrigger.current) {
                      event.preventDefault();
                      editorTrigger.current.focus();
                    }
                  }}
                >
                  <Dialog.Title className="mb-2 text-xl font-semibold">{editorTitle}</Dialog.Title>
                  <Dialog.Description className="mb-3 text-sm text-muted-foreground">
                    {fixtures ? labels.preview : editorTitle}
                  </Dialog.Description>
                  {feedback}
                  {editor?.liveId !== undefined && !editorRow && (
                    <p role={detail.isError || detail.data?.ok === false ? "alert" : "status"}>
                      {detail.isError || detail.data?.ok === false
                        ? getMessages(locale).grid.error
                        : getMessages(locale).grid.loading}
                    </p>
                  )}
                  {editor && (editor.liveId === undefined || editorRow) && (
                    <CategoryEditor
                      key={String(editorRow?.id) + String(editor.move)}
                      row={editorRow}
                      move={editor.move}
                      submit={submit}
                      close={() => setEditor(undefined)}
                    />
                  )}
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
            <CatalogGrid<CatalogManagementDisplayRows["categories"]>
              key={category + "/" + parent}
              view="categories"
              selected={category + "/" + parent}
              initialSort="label"
              filters={[]}
              columns={[
                { key: "id", header: labels.id, sortBy: "id", cell: (row) => row.id },
                {
                  key: "code",
                  header: labels.code,
                  sortBy: "code",
                  cell: (row) => plainTitle(row.code),
                },
                {
                  key: "label",
                  header: labels.label,
                  sortBy: "label",
                  cell: (row) => plainTitle(resolveLocalizedTitle(locale, row, row.label)),
                },
                {
                  key: "parent",
                  header: labels.parent,
                  cell: (row) => {
                    if (row.parentId === null) return labels.root;
                    if ("parentLabel" in row) return plainTitle(row.parentLabel ?? "—");
                    const parent = fixtures?.adapter.category(row.parentId);
                    return parent?.ok
                      ? plainTitle(resolveLocalizedTitle(locale, parent.data, parent.data.label))
                      : "—";
                  },
                },
                {
                  key: "breadcrumb",
                  header: labels.breadcrumb,
                  cell: (row) => plainTitle(row.breadcrumb),
                },
              ]}
              rowActionSubject={(row) => row.label}
              rowActions={(row) => [
                ...(("revision" in row && fixtures) || categoryWrites.includes("editCategory")
                  ? [
                      {
                        id: "edit",
                        label: labels.edit,
                        variant: "update" as const,
                        onSelect: (trigger: HTMLButtonElement) => {
                          editorTrigger.current = trigger;
                          setEditor(
                            "revision" in row
                              ? { row }
                              : { liveId: row.id, opening: ++opening.current },
                          );
                        },
                      },
                    ]
                  : []),
                ...(("revision" in row && fixtures) || categoryWrites.includes("moveCategory")
                  ? [
                      {
                        id: "move",
                        label: labels.moveParent,
                        variant: "update" as const,
                        onSelect: (trigger: HTMLButtonElement) => {
                          editorTrigger.current = trigger;
                          setEditor(
                            "revision" in row
                              ? { row, move: true }
                              : { liveId: row.id, move: true, opening: ++opening.current },
                          );
                        },
                      },
                    ]
                  : []),
                {
                  id: "products",
                  label: labels.products,
                  variant: "neutral",
                  href: base + "products?categoryId=" + row.id,
                },
              ]}
              fetchPage={async (request, signal) => {
                const result = await reads.list(
                  "categories",
                  {
                    ...wireCatalogGrid(request),
                    sortBy: categorySorts.find((key) => key === request.sortBy),
                    categoryId: category || undefined,
                    parent: parent || undefined,
                  },
                  signal,
                );
                if (!result.ok) throw new Error(result.code);
                return result.data;
              }}
            />
          </>
        )}
      </CategoryOperations>
    </section>
  );
}

/** Products grid with separate publication and activity operations. */
export function ProductsPreview({ initialCategory }: { initialCategory?: number }) {
  const { fixtures, reads, labels, locale, selections, productVariantWrites } = useCatalogPreview();
  const [category, setCategory] = useState(() =>
    initialCategory === undefined
      ? (selections.get("productCategory") ?? "")
      : String(initialCategory),
  );
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">{labels.products}</h1>
      <PreviewLookup
        kind="categories"
        name="categoryId"
        label={labels.category}
        value={category}
        onChange={(value) => {
          selections.set("productCategory", value);
          setCategory(value);
        }}
      />
      {(fixtures || productVariantWrites.includes("createProduct")) && (
        <Link
          className={buttonStyles("positive")}
          href={base + "products/create" + (category ? "?categoryId=" + category : "")}
        >
          {labels.create}
        </Link>
      )}
      <PreviewOperations>
        {(submit) => (
          <CatalogGrid<CatalogManagementDisplayRows["products"]>
            key={category}
            view="products"
            selected={category}
            initialSort="name"
            filters={[
              ...(category
                ? [
                    {
                      field: "categoryScope",
                      label: labels.categoryScope,
                      options: [
                        { value: "direct", label: labels.direct },
                        { value: "descendants", label: labels.descendants },
                      ],
                    },
                  ]
                : []),
              stateFilter("active", labels.active, labels.enabled, labels.disabled),
              stateFilter("published", labels.published, labels.visible, labels.draft),
            ]}
            columns={[
              { key: "id", header: labels.id, sortBy: "id", cell: (row) => row.id },
              {
                key: "name",
                header: labels.name,
                sortBy: "name",
                cell: (row) => plainTitle(resolveLocalizedTitle(locale, row, row.name)),
              },
              {
                key: "category",
                header: labels.category,
                sortBy: "category",
                cell: (row) => plainTitle(row.categoryLabel),
              },
              {
                key: "active",
                header: labels.active,
                sortBy: "active",
                cell: (row) =>
                  row.active
                    ? labels.enabled
                    : row.lifecycleArchived === undefined
                      ? labels.disabled
                      : row.lifecycleArchived
                        ? labels.archived
                        : labels.legacyInactive,
              },
              {
                key: "published",
                header: labels.published,
                sortBy: "published",
                cell: (row) => (row.published ? labels.visible : labels.draft),
              },
            ]}
            rowActionSubject={(row) => row.name}
            rowActions={(row) => [
              {
                id: fixtures || productVariantWrites.includes("editProduct") ? "edit" : "view",
                label:
                  fixtures || productVariantWrites.includes("editProduct")
                    ? labels.edit
                    : labels.viewRecord,
                variant:
                  fixtures || productVariantWrites.includes("editProduct") ? "update" : "neutral",
                href:
                  base +
                  "products/" +
                  row.id +
                  (fixtures || productVariantWrites.includes("editProduct") ? "/edit" : ""),
              },
              ...(!fixtures && productVariantWrites.includes("editProduct")
                ? [
                    {
                      id: "view",
                      label: labels.viewRecord,
                      variant: "neutral" as const,
                      href: base + "products/" + row.id,
                    },
                  ]
                : []),
              {
                id: "variants",
                label: labels.variants,
                variant: "neutral",
                href: base + "variants?productId=" + row.id,
              },
              ...("revision" in row && fixtures
                ? [
                    {
                      id: "publish",
                      label: row.published ? labels.unpublish : labels.publish,
                      variant: row.published ? ("remove" as const) : ("positive" as const),
                      onSelect: () =>
                        submit(
                          "setProductPublished",
                          { id: row.id, expectedRevision: row.revision, value: !row.published },
                          {
                            label: row.published ? labels.unpublish : labels.publish,
                            detail:
                              row.name +
                              " — " +
                              (row.published ? labels.unpublishImpact : labels.publishImpact),
                            variant: row.published ? "remove" : "positive",
                            affected: ["products"],
                          },
                        ),
                    },
                    {
                      id: "activity",
                      label: row.active ? labels.archive : labels.restore,
                      variant: row.active ? ("remove" as const) : ("recover" as const),
                      onSelect: () =>
                        submit(
                          "setProductActive",
                          { id: row.id, expectedRevision: row.revision, value: !row.active },
                          {
                            label: row.active ? labels.archive : labels.restore,
                            detail: row.name + " — " + labels.preview,
                            variant: row.active ? "remove" : "recover",
                            affected: ["products"],
                          },
                        ),
                    },
                  ]
                : []),
            ]}
            fetchPage={async (request, signal) => {
              const scope = request.filters.categoryScope;
              const result = await reads.list(
                "products",
                {
                  ...wireCatalogGrid(request),
                  sortBy: managementProductSorts.find((key) => key === request.sortBy),
                  categoryId: category || undefined,
                  categoryScope: scope === "direct" || scope === "descendants" ? scope : undefined,
                  active: booleanFilter(request.filters.active),
                  published: booleanFilter(request.filters.published),
                },
                signal,
              );
              if (!result.ok) throw new Error(result.code);
              return result.data;
            }}
          />
        )}
      </PreviewOperations>
    </section>
  );
}

/** Variants grid filters by product and base unit while leaving immutable identifiers visible. */
export function VariantsPreview({ initialProduct }: { initialProduct?: number }) {
  const { fixtures, reads, labels, locale, productVariantWrites } = useCatalogPreview();
  const [product, setProduct] = useState(String(initialProduct ?? ""));
  const [baseUnit, setBaseUnit] = useState("");
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">{labels.variants}</h1>
      <Link className="underline" href={base + "products"}>
        {labels.products}
      </Link>
      <div className="grid gap-3 sm:grid-cols-2">
        <PreviewLookup
          kind="products"
          name="productId"
          label={labels.product}
          value={product}
          onChange={setProduct}
        />
        <PreviewLookup
          kind="units"
          name="baseUnitId"
          label={labels.baseUnit}
          value={baseUnit}
          onChange={setBaseUnit}
        />
      </div>
      {(fixtures || productVariantWrites.includes("createVariant")) && (
        <Link
          className={buttonStyles("positive")}
          href={base + "variants/create" + (product ? "?productId=" + product : "")}
        >
          {labels.create}
        </Link>
      )}
      <PreviewOperations>
        {(submit) => (
          <CatalogGrid<CatalogManagementDisplayRows["variants"]>
            key={product + "/" + baseUnit}
            view="variants"
            selected={product + "/" + baseUnit}
            initialSort="name"
            filters={[stateFilter("active", labels.active, labels.enabled, labels.disabled)]}
            columns={[
              { key: "id", header: labels.id, sortBy: "id", cell: (row) => row.id },
              {
                key: "name",
                header: labels.name,
                sortBy: "name",
                cell: (row) => plainTitle(resolveLocalizedTitle(locale, row, row.name)),
              },
              { key: "sku", header: labels.sku, sortBy: "sku", cell: (row) => plainTitle(row.sku) },
              {
                key: "barcode",
                header: labels.barcode,
                cell: (row) => plainTitle(row.barcode ?? "—"),
              },
              {
                key: "product",
                header: labels.product,
                sortBy: "product",
                cell: (row) => plainTitle(row.productLabel),
              },
              {
                key: "unit",
                header: labels.baseUnit,
                cell: (row) => plainTitle(row.baseUnitLabel),
              },
              {
                key: "active",
                header: labels.active,
                sortBy: "active",
                cell: (row) => (row.active ? labels.enabled : labels.disabled),
              },
            ]}
            rowActionSubject={(row) => row.sku}
            rowActions={(row) => [
              {
                id: fixtures || productVariantWrites.includes("editVariant") ? "edit" : "view",
                label:
                  fixtures || productVariantWrites.includes("editVariant")
                    ? labels.edit
                    : labels.viewRecord,
                variant:
                  fixtures || productVariantWrites.includes("editVariant") ? "update" : "neutral",
                href:
                  base +
                  "variants/" +
                  row.id +
                  (fixtures || productVariantWrites.includes("editVariant") ? "/edit" : ""),
              },
              ...(!fixtures && productVariantWrites.includes("editVariantUnits")
                ? [
                    {
                      id: "conversions",
                      label: labels.baseUnit + " / " + labels.units,
                      variant: "update" as const,
                      href: base + "variants/" + row.id + "/units",
                    },
                  ]
                : []),
              ...("revision" in row && fixtures
                ? [
                    {
                      id: "activity",
                      label: row.active ? labels.archive : labels.restore,
                      variant: row.active ? ("remove" as const) : ("recover" as const),
                      onSelect: () =>
                        submit(
                          "setVariantActive",
                          { id: row.id, expectedRevision: row.revision, value: !row.active },
                          {
                            label: row.active ? labels.archive : labels.restore,
                            detail: row.sku + " — " + labels.preview,
                            variant: row.active ? "remove" : "recover",
                            affected: ["variants"],
                          },
                        ),
                    },
                  ]
                : []),
            ]}
            fetchPage={async (request, signal) => {
              const result = await reads.list(
                "variants",
                {
                  ...wireCatalogGrid(request),
                  sortBy: managementVariantSorts.find((key) => key === request.sortBy),
                  productId: product || undefined,
                  baseUnitId: baseUnit || undefined,
                  active: booleanFilter(request.filters.active),
                },
                signal,
              );
              if (!result.ok) throw new Error(result.code);
              return result.data;
            }}
          />
        )}
      </PreviewOperations>
    </section>
  );
}

/** Validates a contextual route ID against the screen's authorized source. */
export function PreviewRouteSelection({
  id,
  invalid,
  kind,
  children,
}: {
  id?: number;
  invalid?: boolean;
  kind: "categories" | "products" | "variants";
  children: ReactNode;
}) {
  const { fixtures, locale } = useCatalogPreview();
  const query = useQuery({
    queryKey: ["catalog-management-detail", kind, id],
    enabled: !fixtures && !invalid && id !== undefined,
    queryFn: ({ signal }) => {
      if (id === undefined) throw new Error("Missing catalog selection");
      return catalogManagementApi.detail(kind, id, signal);
    },
  });
  if (invalid) return <PreviewSelectionError invalid />;
  if (id !== undefined) {
    if (!fixtures) {
      if (query.isPending) return <p role="status">{getMessages(locale).grid.loading}</p>;
      if (query.data?.ok === false && query.data.code === "missing")
        return <PreviewSelectionError />;
      if (query.isError || !query.data?.ok)
        return <p role="alert">{getMessages(locale).grid.error}</p>;
      return <>{children}</>;
    }
    const { adapter } = fixtures;
    const result =
      kind === "products"
        ? adapter.product(id)
        : kind === "categories"
          ? adapter.category(id)
          : adapter.variant(id);
    if (!result.ok) return <PreviewSelectionError />;
  }
  return <>{children}</>;
}
