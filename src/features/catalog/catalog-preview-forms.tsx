"use client";

import { useQuery } from "@tanstack/react-query";
import type { ZodType } from "zod";
import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Button, type ActionVariant } from "@/components/ui/button";
import type {
  CatalogLookup,
  CatalogManagementCommand,
  CatalogManagementInput,
  CatalogManagementResult,
} from "@/application/dto/catalog-management";
import type {
  InventoryPreviewCommand,
  InventoryPreviewInput,
  InventoryPreviewLookup,
} from "@/application/dto/inventory-preview";
import { catalogManagementCommands } from "@/application/validation/catalog-management";
import {
  categoryWriteSchemas,
  type CategoryWriteOperation,
  type CategoryWriteInput,
} from "@/application/validation/category-management";
import {
  unitWriteSchemas,
  type UnitWriteOperation,
  type UnitWriteInput,
} from "@/application/validation/unit-management";
import {
  productVariantWriteSchemas,
  type ProductVariantWriteOperation,
  type ProductVariantWriteInput,
} from "@/application/validation/product-variant-management";
import {
  priceWriteSchemas,
  type PriceWriteOperation,
  type PriceWriteInput,
} from "@/application/validation/price-management";
import {
  writeCategory,
  writeUnit,
  writeProductVariant,
  writePrice,
  writeSupplier,
} from "./catalog-management-api";
import {
  supplierWriteSchemas,
  type SupplierWriteOperation,
  type SupplierWriteInput,
} from "@/application/validation/supplier-management";
import { inventoryPreviewCommands } from "@/application/validation/inventory-preview";
import { validationFields } from "@/application/validation/errors";
import { getMessages } from "@/lib/messages";
import type { FieldErrors } from "@/types/api";
import {
  useCatalogFixtures,
  useCatalogPreview,
  type CatalogPreviewView,
} from "./catalog-preview-provider";

export const previewControl =
  "h-10 w-full rounded-lg border border-border bg-background px-3 text-foreground focus-visible:outline-2 focus-visible:outline-ring";
const Errors = createContext<FieldErrors>({});

type Rejection = Extract<CatalogManagementResult<unknown>, { ok: false }>;
type PreviewLabels = ReturnType<typeof useCatalogPreview>["labels"];

/** Translates stable failure details into actionable form feedback. */
function correction(
  labels: PreviewLabels,
  key: string,
  reason: string,
  fallback: Rejection["code"],
) {
  switch (reason) {
    case "category_write_unavailable":
      return labels.categoryWriteUnavailable;
    case "category_write_forbidden":
      return labels.categoryWriteForbidden;
    case "unit_write_conflict":
      return labels.unitWriteConflict;
    case "inventory_code":
      return labels.inventoryCodeHint;
    case "supplier_duplicate":
      return labels.supplierDuplicate;
    case "inventory_duplicate_batch":
      return labels.batchDuplicate;
    case "inventory_reason":
      return labels.reasonHint;
    case "inventory_quantity":
      return labels.quantityHint;
    case "inventory_unit_precision":
      return labels.unitPrecisionHint;
    case "inventory_cost":
      return labels.priceAmountHint;
    case "inventory_dates":
      return labels.inventoryDates;
    case "inventory_insufficient":
      return labels.inventoryInsufficient;
    case "inventory_batch_ineligible":
      return labels.inventoryBatchIneligible;
    case "inventory_not_expired":
      return labels.inventoryNotExpired;
    case "inventory_overflow":
      return labels.inventoryOverflow;
    case "invalid_unit_code":
      return labels.unitCodeHint;
    case "duplicate_unit_code":
      return labels.duplicateUnit;
    case "unit_in_use":
      return labels.unitInUse;
    case "price_unit_in_use":
      return labels.priceUnitInUse;
    case "invalid_price_amount":
      return labels.priceAmountHint;
    case "price_unit_incompatible":
      return labels.priceUnitHint;
    case "exclusive_price_scope":
      return labels.exclusivePriceScope;
    case "duplicate_price_scope":
      return labels.duplicatePrice;
    case "stock_or_allocation":
      return labels.stockBlocked;
    case "lifecycle_archive_conflict":
      return labels.lifecycleArchiveConflict;
    case "lifecycle_restore_conflict":
      return labels.lifecycleRestoreConflict;
    case "history":
      return labels.history;
    case "cycle":
    case "category_cycle":
    case "hierarchy_path_limit":
      return labels.hierarchy;
  }
  if (fallback !== "invalid") return labels[fallback];
  if (key === "code") return labels.codeHint;
  if (key === "sku" || key === "barcode") return labels.skuHint;
  if (key.startsWith("sellingUnits") || key === "baseUnitId") return labels.unitsHint;
  if (key === "titleFa" || key === "titleEn") return labels.titleHint;
  return labels.invalid;
}

type PendingCommand = {
  label: string;
  detail: string;
  variant: ActionVariant;
  run: () =>
    CatalogManagementResult<{ id: number }> | Promise<CatalogManagementResult<{ id: number }>>;
  after?: (id: number) => void;
  affected: readonly CatalogPreviewView[];
};
type Options = Omit<PendingCommand, "run">;
type Stage = (
  schema: ZodType,
  input: unknown,
  run: PendingCommand["run"],
  options: Options,
) => void;

/** Coordinates validation, confirmation, targeted refresh and form feedback for preview writes. */
function PreviewOperationPanel({
  children,
  feedbackInEditor = false,
}: {
  children: (stage: Stage, feedback: ReactNode) => ReactNode;
  feedbackInEditor?: boolean;
}) {
  const { labels, refresh, locale, mode } = useCatalogPreview();
  const [pending, setPending] = useState<PendingCommand>();
  const [failure, setFailure] = useState<Rejection>();
  const [saved, setSaved] = useState(false);
  const summary = useId();
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  const messages = getMessages(locale).grid;

  function showFailure(result: Rejection) {
    setFailure(result);
    requestAnimationFrame(() => document.getElementById(summary)?.focus());
  }

  const stage: Stage = (schema, input, run, options) => {
    setFailure(undefined);
    setSaved(false);
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      showFailure({ ok: false, code: "invalid", fields: validationFields(parsed.error) });
      return;
    }
    setTrigger(document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setPending({ ...options, run });
  };
  const errorFields = Object.fromEntries(
    Object.entries(failure?.fields ?? {}).map(([key, issues]) => [
      key,
      issues.map((issue) => correction(labels, key, issue, failure?.code ?? "invalid")),
    ]),
  );
  const feedback = Object.entries(errorFields).map(([field, messages]) => {
    const fieldLabels: Record<string, string> = {
      categoryId: labels.category,
      amount: labels.priceAmount,
      scope: labels.priceScope,
      variantId: labels.variants,
      unitId: labels.unit,
      customerId: labels.customer,
      priceListId: labels.priceList,
      productId: labels.product,
      parentId: labels.parent,
      baseUnitId: labels.baseUnit,
      sellingUnits: labels.units,
      batchId: labels.batches,
      supplierId: labels.suppliers,
      sellerId: labels.location,
      expectedRevision: labels.conflict,
    };
    const fieldLabel =
      fieldLabels[field] ??
      (Object.hasOwn(labels, field)
        ? labels[field as keyof PreviewLabels]
        : field.startsWith("sellingUnits.")
          ? labels.units
          : "");
    return messages.map((message) => (fieldLabel ? fieldLabel + " — " + message : message));
  });
  const feedbackPanel = failure && (
    <div
      role="alert"
      id={summary}
      tabIndex={-1}
      className="my-3 rounded-lg border border-destructive p-3 text-destructive"
    >
      <ul>
        {feedback.map((message, index) => (
          <li key={index}>{message}</li>
        ))}
      </ul>
    </div>
  );
  return (
    <Errors.Provider value={errorFields}>
      {!feedbackInEditor && feedbackPanel}
      {saved && (
        <p role="status" className="my-2 text-sm">
          {mode === "live" ? labels.liveSaved : labels.saved}
        </p>
      )}
      {children(stage, feedbackInEditor ? feedbackPanel : null)}
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(open) => {
          if (!open) setPending(undefined);
        }}
        title={pending?.label ?? labels.confirm}
        description={pending?.detail ?? labels.preview}
        confirmVariant={pending?.variant ?? "update"}
        cancelLabel={labels.cancel}
        confirmLabel={pending?.label ?? labels.save}
        pendingLabel={messages.loading}
        errorMessage={feedback.length ? feedback.join(" ") : labels.invalid}
        returnFocus={{ current: trigger }}
        onConfirm={async () => {
          if (!pending) return;
          const result = await pending.run();
          if (!result.ok) {
            showFailure(result);
            throw new Error(result.code);
          }
          setFailure(undefined);
          setSaved(true);
          void refresh(pending.affected);
          pending.after?.(result.data.id);
        }}
      />
    </Errors.Provider>
  );
}

/** Reuses the confirmation and feedback panel for the three category commands. */
export type SubmitCategoryCommand = (
  operation: CategoryWriteOperation,
  input: unknown,
  options: Options,
) => void;

/** Selects the explicit fixture or guarded live category command adapter. */
export function CategoryOperations({
  children,
  feedbackInEditor,
}: {
  children: (submit: SubmitCategoryCommand, feedback: ReactNode) => ReactNode;
  feedbackInEditor?: boolean;
}) {
  const { fixtures, categoryWrites } = useCatalogPreview();
  if (!fixtures && !categoryWrites.length)
    return children(() => {
      throw new Error("Category writes are unavailable");
    }, null);
  return (
    <PreviewOperationPanel feedbackInEditor={feedbackInEditor}>
      {(stage, feedback) =>
        children((operation, value, options) => {
          if (fixtures) {
            stage(
              catalogManagementCommands[operation],
              value,
              () =>
                fixtures.adapter.execute(
                  operation,
                  value as CatalogManagementInput<typeof operation>,
                ),
              options,
            );
          } else {
            if (!categoryWrites.includes(operation))
              throw new Error("Category write is unavailable");
            // Reuse the same result if confirmation is pressed again after an uncertain outcome.
            let submitted: Promise<CatalogManagementResult<{ id: number }>> | undefined;
            stage(
              categoryWriteSchemas[operation],
              value,
              () =>
                (submitted ??= writeCategory(
                  operation,
                  value as CategoryWriteInput<typeof operation>,
                )),
              options,
            );
          }
        }, feedback)
      }
    </PreviewOperationPanel>
  );
}

/** Unit editor operations share preview validation and guarded confirmation feedback. */
export type SubmitUnitCommand = (
  operation: UnitWriteOperation,
  input: unknown,
  options: Options,
) => void;

/** Selects the legacy Unit adapter using current independent write authority. */
export function UnitOperations({
  children,
}: {
  children: (submit: SubmitUnitCommand) => ReactNode;
}) {
  const { fixtures, unitWrites } = useCatalogPreview();
  if (!fixtures && !unitWrites.length)
    return children(() => {
      throw new Error("Unit writes unavailable");
    });
  return (
    <PreviewOperationPanel>
      {(stage) =>
        children((operation, value, options) => {
          if (fixtures) {
            // TODO: Fake Data - Replace with SQL Server persistence using Prisma.
            stage(
              catalogManagementCommands[operation],
              value,
              () =>
                fixtures.adapter.execute(
                  operation,
                  value as CatalogManagementInput<typeof operation>,
                ),
              options,
            );
          } else {
            if (!unitWrites.includes(operation)) throw new Error("Unit write is unavailable");
            let submitted: Promise<CatalogManagementResult<{ id: number }>> | undefined;
            stage(
              unitWriteSchemas[operation],
              value,
              () => (submitted ??= writeUnit(operation, value as UnitWriteInput<typeof operation>)),
              options,
            );
          }
        })
      }
    </PreviewOperationPanel>
  );
}

/** Price editor operations share preview validation and guarded confirmation feedback. */
export type SubmitPriceCommand = (
  operation: PriceWriteOperation,
  input: unknown,
  options: Options,
) => void;

/** Selects the Price adapter using current independent write authority. */
export function PriceOperations({
  children,
}: {
  children: (submit: SubmitPriceCommand) => ReactNode;
}) {
  const { fixtures, priceWrites } = useCatalogPreview();
  if (!fixtures && !priceWrites.length)
    return children(() => {
      throw new Error("Price writes unavailable");
    });
  return (
    <PreviewOperationPanel>
      {(stage) =>
        children((operation, value, options) => {
          if (fixtures) {
            // TODO: Fake Data - Replace with SQL Server persistence using Prisma.
            stage(
              catalogManagementCommands[operation],
              value,
              () =>
                fixtures.adapter.execute(
                  operation,
                  value as CatalogManagementInput<typeof operation>,
                ),
              options,
            );
          } else {
            if (!priceWrites.includes(operation)) throw new Error("Price write is unavailable");
            let submitted: Promise<CatalogManagementResult<{ id: number }>> | undefined;
            stage(
              priceWriteSchemas[operation],
              value,
              () =>
                (submitted ??= writePrice(operation, value as PriceWriteInput<typeof operation>)),
              options,
            );
          }
        })
      }
    </PreviewOperationPanel>
  );
}

/** Supplier command staged for the same confirmation, validation and outcome reconciliation panel. */
export type SubmitSupplierCommand = (
  operation: SupplierWriteOperation,
  input: unknown,
  options: Options,
) => void;

/** Reuses the existing fixture Supplier operations or independently authorized guarded live commands. */
export function SupplierOperations({
  children,
}: {
  children: (submit: SubmitSupplierCommand) => ReactNode;
}) {
  const { fixtures, supplierWrites } = useCatalogPreview();
  if (!fixtures && !supplierWrites.length)
    return children(() => {
      throw new Error("Supplier writes unavailable");
    });
  return (
    <PreviewOperationPanel>
      {(stage) =>
        children((operation, value, options) => {
          if (fixtures) {
            // TODO: Fake Data - Replace with SQL Server persistence using Prisma.
            const fixtureOperation =
              operation === "archiveSupplier" || operation === "restoreSupplier"
                ? "setSupplierActive"
                : operation;
            const fixtureValue =
              fixtureOperation === "setSupplierActive"
                ? {
                    ...(value as { id: number; expectedRevision: number }),
                    active: operation === "restoreSupplier",
                  }
                : value;
            stage(
              inventoryPreviewCommands[fixtureOperation],
              fixtureValue,
              () =>
                fixtures.inventory.execute(
                  fixtureOperation,
                  fixtureValue as InventoryPreviewInput<typeof fixtureOperation>,
                ),
              options,
            );
          } else {
            if (!supplierWrites.includes(operation))
              throw new Error("Supplier write is unavailable");
            let submitted: Promise<CatalogManagementResult<{ id: number }>> | undefined;
            stage(
              supplierWriteSchemas[operation],
              value,
              () =>
                (submitted ??= writeSupplier(
                  operation,
                  value as SupplierWriteInput<typeof operation>,
                )),
              options,
            );
          }
        })
      }
    </PreviewOperationPanel>
  );
}

/** Confirmed live Product/Variant commands limited to independently granted actions. */
export type SubmitProductVariantCommand = (
  operation: ProductVariantWriteOperation,
  input: unknown,
  options: Options,
) => void;

/** Reuses the guarded confirmation panel and retains one outcome for an uncertain submitted request. */
export function ProductVariantOperations({
  children,
}: {
  children: (submit: SubmitProductVariantCommand) => ReactNode;
}) {
  const { productVariantWrites, mode } = useCatalogPreview();
  return (
    <PreviewOperationPanel>
      {(stage) =>
        children((operation, value, options) => {
          if (mode !== "live" || !productVariantWrites.includes(operation))
            throw new Error("Catalog write unavailable");
          let submitted: Promise<CatalogManagementResult<{ id: number }>> | undefined;
          stage(
            productVariantWriteSchemas[operation],
            value,
            () =>
              (submitted ??= writeProductVariant(
                operation,
                value as ProductVariantWriteInput<typeof operation>,
              )),
            options,
          );
        })
      }
    </PreviewOperationPanel>
  );
}

/** Reuses the common confirmation boundary for typed catalog operations. */
export function PreviewOperations({
  children,
  feedbackInEditor,
}: {
  children: (submit: SubmitPreviewCommand, feedback: ReactNode) => ReactNode;
  feedbackInEditor?: boolean;
}) {
  const { fixtures } = useCatalogPreview();
  if (!fixtures)
    return children(() => {
      throw new Error("Live catalog management is read-only");
    }, null);
  return (
    <PreviewOperationPanel feedbackInEditor={feedbackInEditor}>
      {(stage, feedback) =>
        children(
          (op, input, options) =>
            stage(
              catalogManagementCommands[op],
              input,
              () => fixtures.adapter.execute(op, input),
              options,
            ),
          feedback,
        )
      }
    </PreviewOperationPanel>
  );
}

/** Submits a typed inventory or supplier command through the shared confirmation boundary. */
export type SubmitInventoryCommand = <K extends InventoryPreviewCommand>(
  op: K,
  input: InventoryPreviewInput<K>,
  options: Options,
) => void;

/** Reuses the common confirmation boundary for inventory journal writes and supplier edits. */
export function InventoryOperations({
  children,
}: {
  children: (submit: SubmitInventoryCommand) => ReactNode;
}) {
  const { inventory } = useCatalogFixtures();
  return (
    <PreviewOperationPanel>
      {(stage) =>
        children((op, input, options) =>
          stage(inventoryPreviewCommands[op], input, () => inventory.execute(op, input), options),
        )
      }
    </PreviewOperationPanel>
  );
}

/** Submits a typed command through the preview's confirmation boundary. */
export type SubmitPreviewCommand = <K extends CatalogManagementCommand>(
  operation: K,
  input: CatalogManagementInput<K>,
  options: Options,
) => void;

/** Provides shared labeled fields, description linkage and exact field feedback. */
export function PreviewField({
  name,
  label,
  required,
  hint,
  children,
}: {
  name: string;
  label: string;
  required?: boolean;
  hint?: string;
  children: (props: {
    id: string;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
    "aria-required"?: true;
  }) => ReactNode;
}) {
  const id = useId();
  const { labels } = useCatalogPreview();
  const errors = useContext(Errors)[name];
  const description = [hint ? id + "-hint" : "", errors?.length ? id + "-error" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}{" "}
        <small className="text-muted-foreground">
          ({required ? labels.required : labels.optional})
        </small>
      </label>
      {children({
        id,
        "aria-describedby": description || undefined,
        "aria-invalid": errors?.length ? true : undefined,
        "aria-required": required || undefined,
      })}
      {hint && (
        <p id={id + "-hint"} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {errors?.length ? (
        <p id={id + "-error"} className="text-sm text-destructive">
          {errors.join(" ")}
        </p>
      ) : null}
    </div>
  );
}

/** Reads bounded references in the active data source and preserves selection on search. */
export function PreviewLookup({
  kind,
  label,
  name,
  value,
  onChange,
  required,
  emptyLabel,
  selectedLabel,
  clearable,
  compatibleWith,
  showBreadcrumb,
}: {
  kind: CatalogLookup | InventoryPreviewLookup;
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  emptyLabel?: string;
  selectedLabel?: string;
  clearable?: boolean;
  compatibleWith?: number;
  showBreadcrumb?: boolean;
}) {
  const { fixtures, mode, reads, labels, revision, locale } = useCatalogPreview();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["catalog-lookup", mode, kind, search, page, revision, compatibleWith],
    queryFn: async ({ signal }) => {
      if (kind === "suppliers" || kind === "sellers" || kind === "batches") {
        const result = await fixtures?.inventory.lookup(kind, search, page, signal);
        if (!result?.ok) throw new Error(result?.code ?? "unavailable");
        return result.data;
      }
      const result = await reads.lookup(kind, search, page, signal, compatibleWith);
      if (!result.ok) throw new Error(result.code);
      return result.data;
    },
  });
  const items = query.data?.items ?? [];
  const missingSelection = value && !items.some(({ id }) => String(id) === value);
  return (
    <PreviewField name={name} label={label} required={required}>
      {(props) => (
        <>
          <input
            aria-label={labels.lookup + " — " + label}
            className={previewControl}
            type="search"
            maxLength={100}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
          <select
            {...props}
            className={previewControl}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          >
            <option value="" disabled={required && !clearable}>
              {emptyLabel ?? labels.choose}
            </option>
            {missingSelection && <option value={value}>{selectedLabel ?? value}</option>}
            {items.map(({ id, label, breadcrumb, code }) => (
              <option key={id} value={id}>
                {kind === "variants" && code
                  ? label + " — " + code
                  : (showBreadcrumb && breadcrumb) || label}
              </option>
            ))}
          </select>
          {query.isError && (
            <p role="alert" className="text-destructive">
              {labels.invalid}
            </p>
          )}
          {page > 1 && (
            <Button type="button" variant="neutral" onClick={() => setPage(page - 1)}>
              {getMessages(locale).grid.previous}
            </Button>
          )}
          {page < (query.data?.totalPages ?? 0) && (
            <Button type="button" variant="neutral" onClick={() => setPage(page + 1)}>
              {labels.more}
            </Button>
          )}
        </>
      )}
    </PreviewField>
  );
}

/** Renders isolated bilingual title inputs with independent clearing. */
export function PreviewTitles({
  titleFa,
  titleEn,
}: {
  titleFa?: string | null;
  titleEn?: string | null;
}) {
  const { labels } = useCatalogPreview();
  return (
    <>
      {(["titleFa", "titleEn"] as const).map((field) => (
        <PreviewField key={field} name={field} label={labels[field]} hint={labels.titleHint}>
          {(props) => (
            <input
              {...props}
              className={previewControl}
              name={field}
              dir={field === "titleFa" ? "rtl" : "ltr"}
              maxLength={160}
              defaultValue={(field === "titleFa" ? titleFa : titleEn) ?? ""}
            />
          )}
        </PreviewField>
      ))}
    </>
  );
}
