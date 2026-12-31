"use client";

import { useState, type FormEvent } from "react";
import type { SupplierPreviewRow } from "@/application/dto/inventory-preview";
import type { SupplierDetail } from "@/application/dto/supplier-management";
import { Button } from "@/components/ui/button";
import {
  PreviewField,
  PreviewLookup,
  PreviewTitles,
  previewControl,
  type SubmitInventoryCommand,
  type SubmitSupplierCommand,
} from "./catalog-preview-forms";
import { useCatalogFixtures, useCatalogPreview } from "./catalog-preview-provider";

function formValues(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  return (key: string) => String(data.get(key) ?? "");
}

/** Supplier master-data editor. Contacts remain optional and code is immutable after creation. */
export function SupplierPreviewEditor({
  row,
  submit,
  close,
}: {
  row?: SupplierPreviewRow | SupplierDetail;
  submit: SubmitSupplierCommand;
  close: () => void;
}) {
  const { labels, fixtures } = useCatalogPreview();
  return (
    <form
      className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2"
      noValidate
      onSubmit={(event) => {
        const read = formValues(event);
        const values = {
          name: read("name"),
          contactName: read("contactName"),
          phone: read("phone"),
          email: read("email"),
          ...(!fixtures ? { titleFa: read("titleFa"), titleEn: read("titleEn") } : {}),
        };
        const options = {
          label: row ? labels.save : labels.create,
          detail: fixtures ? labels.preview : [row?.code ?? read("code"), read("name")].join(" · "),
          variant: row ? ("update" as const) : ("positive" as const),
          after: close,
          affected: fixtures ? (["suppliers", "batches"] as const) : (["suppliers"] as const),
        };
        if (row)
          submit(
            "editSupplier",
            {
              ...values,
              id: row.id,
              ...("revision" in row
                ? { expectedRevision: row.revision }
                : { expectedState: row.expectedState }),
            },
            options,
          );
        else submit("createSupplier", { ...values, code: read("code") }, options);
      }}
    >
      <TextField
        name="code"
        label={labels.code}
        hint={labels.inventoryCodeHint}
        value={row?.code}
        maxLength={60}
        readOnly={!!row}
        required
      />
      <TextField name="name" label={labels.name} value={row?.name} maxLength={160} required />
      {!fixtures && (
        <PreviewTitles
          titleFa={row && "titleFa" in row ? row.titleFa : null}
          titleEn={row && "titleEn" in row ? row.titleEn : null}
        />
      )}
      <TextField
        name="contactName"
        label={labels.contactName}
        value={row?.contactName}
        maxLength={100}
      />
      <TextField name="phone" label={labels.phone} value={row?.phone} type="tel" maxLength={40} />
      <TextField
        name="email"
        label={labels.email}
        value={row?.email}
        type="email"
        maxLength={254}
      />
      <EditorButtons label={row ? labels.save : labels.create} close={close} creating={!row} />
    </form>
  );
}

/** Supported stock operation form modes for opening and adjustment. */
export type InventoryEditorMode = "opening" | "adjustment";

/** Stages only one complete operation at the current journal revision and preserves the draft on rejection. */
export function InventoryPreviewEditor({
  mode,
  submit,
  close,
}: {
  mode: InventoryEditorMode;
  submit: SubmitInventoryCommand;
  close: () => void;
}) {
  const { inventory, adapter, labels } = useCatalogFixtures();
  const [expectedRevision] = useState(() => inventory.revision());
  const [variant, setVariant] = useState("");
  const [batch, setBatch] = useState("");
  const [supplier, setSupplier] = useState("");
  const [from, setFrom] = useState("");
  const [adjustment, setAdjustment] = useState<"increase" | "decrease" | "damage" | "expiry">(
    "decrease",
  );
  const variantRow = variant ? adapter.variant(Number(variant)) : undefined;
  const quantityHint =
    labels.quantityHint +
    (variantRow?.ok ? " " + labels.baseUnit + " — " + variantRow.data.baseUnitLabel : "");

  return (
    <form
      className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2"
      noValidate
      onSubmit={(event) => {
        const read = formValues(event);
        const common = { expectedRevision, quantity: read("quantity"), reason: read("reason") };
        const options = {
          label: labels[mode],
          detail: labels.preview,
          variant: mode === "opening" ? ("positive" as const) : ("update" as const),
          after: close,
          affected: ["stock", "batches", "allocations", "movements"] as const,
        };
        if (mode === "opening")
          submit(
            "openingStock",
            {
              ...common,
              variantId: Number(variant),
              supplierId: supplier ? Number(supplier) : null,
              batchNumber: read("batchNumber"),
              receivedOn: read("receivedOn"),
              expiresOn: read("expiresOn") || null,
              cost: read("cost"),
            },
            options,
          );
        else
          submit(
            "adjustStock",
            {
              ...common,
              batchId: Number(batch),
              sellerId: from ? Number(from) : null,
              adjustment,
            },
            options,
          );
      }}
    >
      {mode !== "adjustment" && (
        <PreviewLookup
          kind="variants"
          name="variantId"
          label={labels.variants}
          value={variant}
          onChange={setVariant}
          required
        />
      )}
      {mode === "opening" && (
        <>
          <TextField
            name="batchNumber"
            label={labels.batchNumber}
            hint={labels.inventoryCodeHint}
            maxLength={60}
            required
          />
          <PreviewLookup
            kind="suppliers"
            name="supplierId"
            label={labels.suppliers}
            value={supplier}
            onChange={setSupplier}
          />
          <TextField name="receivedOn" label={labels.receivedOn} type="date" required />
          <TextField name="expiresOn" label={labels.expiresOn} type="date" />
          <TextField
            name="cost"
            label={labels.cost}
            inputMode="numeric"
            hint={labels.priceAmountHint}
            required
          />
        </>
      )}
      {mode === "adjustment" && (
        <>
          <PreviewLookup
            kind="batches"
            name="batchId"
            label={labels.batches}
            value={batch}
            onChange={setBatch}
            required
          />
          <PreviewField name="adjustment" label={labels.adjustment} required>
            {(props) => (
              <select
                {...props}
                className={previewControl}
                value={adjustment}
                onChange={(event) => {
                  const value = (["increase", "decrease", "damage", "expiry"] as const).find(
                    (key) => key === event.target.value,
                  );
                  if (value) setAdjustment(value);
                }}
              >
                {(["increase", "decrease", "damage", "expiry"] as const).map((key) => (
                  <option key={key} value={key}>
                    {labels[key]}
                  </option>
                ))}
              </select>
            )}
          </PreviewField>
        </>
      )}
      {mode !== "opening" && (
        <PreviewLookup
          kind="sellers"
          name="sellerId"
          label={labels.location}
          value={from}
          onChange={setFrom}
          emptyLabel={labels.central}
        />
      )}
      <TextField
        name="quantity"
        label={labels.quantity}
        inputMode="decimal"
        hint={quantityHint}
        required
      />
      <PreviewField name="reason" label={labels.reason} hint={labels.reasonHint} required>
        {(props) => (
          <textarea
            {...props}
            name="reason"
            className={previewControl + " min-h-20 py-2"}
            maxLength={240}
          />
        )}
      </PreviewField>
      <EditorButtons label={labels[mode]} close={close} creating={mode === "opening"} />
    </form>
  );
}

/** Wraps preview input controls in the shared labeled field and error presentation. */
function TextField({
  name,
  label,
  value,
  hint,
  required,
  maxLength,
  type = "text",
  inputMode,
  readOnly,
}: {
  name: string;
  label: string;
  value?: string | null;
  hint?: string;
  required?: boolean;
  maxLength?: number;
  type?: string;
  inputMode?: "numeric" | "decimal";
  readOnly?: boolean;
}) {
  return (
    <PreviewField name={name} label={label} hint={hint} required={required}>
      {(props) => (
        <input
          {...props}
          name={name}
          type={type}
          className={previewControl}
          defaultValue={value ?? ""}
          maxLength={maxLength}
          inputMode={inputMode}
          readOnly={readOnly}
        />
      )}
    </PreviewField>
  );
}

/** Offers confirmation and draft cancellation using semantic button variants. */
function EditorButtons({
  label,
  close,
  creating,
}: {
  label: string;
  close: () => void;
  creating: boolean;
}) {
  const { labels } = useCatalogPreview();
  return (
    <div className="flex flex-wrap gap-2 sm:col-span-2">
      <Button type="submit" variant={creating ? "positive" : "update"}>
        {label}
      </Button>
      <Button variant="neutral" onClick={close}>
        {labels.cancel}
      </Button>
    </div>
  );
}
