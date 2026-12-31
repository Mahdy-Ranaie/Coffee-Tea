"use client";
import { useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  inventoryAdjustmentKinds,
  projectInventoryAdjustment,
  type InventoryAdjustmentKind,
} from "@/domain/services/inventory-adjustment";
import {
  inventoryAdjustmentQuantity,
  inventoryAdjustmentSchema,
  type InventoryAdjustmentInput,
} from "@/application/validation/inventory-adjustment";
import { catalogPreviewMessages } from "./catalog-preview-messages";
import type { InventoryReadRow, InventoryReadView } from "@/application/dto/inventory-read";
import type { Locale } from "@/lib/preferences";
import { submitInventoryAdjustment } from "./inventory-adjustment-api";

const messages = {
  en: {
    current: "Current recorded balance",
    projected: "Projected balance",
    verified:
      "I confirm this increase corrects verified existing physical stock. Reason includes the evidence reference.",
    invalid: "Check the quantity, precision and reason.",
    conflict:
      "Stock may have changed. Refresh and reselect this row before confirming again. Your draft is retained.",
    description: "Confirm this single-location stock correction.",
    pending: "Recording adjustment…",
  },
  fa: {
    current: "موجودی ثبت‌شده فعلی",
    projected: "موجودی پیش‌بینی‌شده",
    verified: "تأیید می‌کنم این افزایش اصلاح موجودی فیزیکی تأییدشده است و دلیل شامل مرجع مدرک است.",
    invalid: "مقدار، دقت و دلیل را بررسی کنید.",
    conflict:
      "ممکن است موجودی تغییر کرده باشد. جدول را تازه‌سازی و ردیف را دوباره انتخاب کنید. پیش‌نویس حفظ می‌شود.",
    description: "این اصلاح موجودی در یک محل را تأیید کنید.",
    pending: "در حال ثبت اصلاح…",
  },
  ar: {
    current: "الرصيد المسجل الحالي",
    projected: "الرصيد المتوقع",
    verified: "أؤكد أن هذه الزيادة تصحح مخزونا فعليا متحققا منه، والسبب يتضمن مرجع الدليل.",
    invalid: "تحقق من الكمية والدقة والسبب.",
    conflict: "قد يكون المخزون قد تغير. حدث الجدول وحدد الصف مجددا. سيتم الاحتفاظ بالمسودة.",
    description: "أكد تصحيح المخزون في الموقع المحدد.",
    pending: "جار تسجيل التسوية…",
  },
};
type TargetFields = {
  batchId: number;
  balance: string;
  version: string;
  precision: number;
  sku: string;
  unit: string;
  locationText: string;
};
/** Authoritative read snapshot for the selected existing location. */
export type InventoryAdjustmentTarget = TargetFields &
  ({ location: "central" } | { location: "seller"; allocationId: number });
/** Only a known reconciled central batch or actual seller allocation may be selected. */
export function inventoryAdjustmentTarget(
  row: InventoryReadRow,
  view: InventoryReadView,
  centralComplete: boolean,
): InventoryAdjustmentTarget | null {
  if (row.balanceVersion == null || row.maxDecimals === undefined) return null;
  const common = {
    version: row.balanceVersion,
    precision: row.maxDecimals,
    sku: row.sku,
    unit: row.baseUnit,
  };
  if (view === "batches" && centralComplete && row.centralPhysical != null)
    return {
      ...common,
      location: "central",
      batchId: row.id,
      balance: row.centralPhysical,
      locationText: "",
    };
  if (
    view === "allocations" &&
    row.batchId !== undefined &&
    row.physical !== undefined &&
    row.sellerId != null
  )
    return {
      ...common,
      location: "seller",
      allocationId: row.id,
      batchId: row.batchId,
      balance: row.physical,
      locationText: row.seller ?? String(row.sellerId),
    };
  return null;
}
/** Confirmed single-location correction with preserved drafts and explicit stale-state reselection. */
export function InventoryAdjustmentEditor({
  target,
  locale,
  onClose,
}: {
  target: InventoryAdjustmentTarget;
  locale: Locale;
  onClose: () => void;
}) {
  const t = messages[locale],
    label = catalogPreviewMessages(locale),
    client = useQueryClient();
  const [kind, setKind] = useState<InventoryAdjustmentKind>("decrease"),
    [quantity, setQuantity] = useState(""),
    [reason, setReason] = useState(""),
    [verified, setVerified] = useState(false),
    [error, setError] = useState("");
  const [draft, setDraft] = useState<{
    input: InventoryAdjustmentInput;
    snapshot: InventoryAdjustmentTarget;
    projected: string;
  }>();
  const [staleSnapshot, setStaleSnapshot] = useState<InventoryAdjustmentTarget>();
  const trigger = useRef<HTMLButtonElement>(null);
  const normalized = inventoryAdjustmentQuantity.safeParse(quantity);
  const projected = normalized.success
    ? projectInventoryAdjustment(target.balance, normalized.data, kind, target.precision)
    : null;
  const stale = staleSnapshot === target;
  function stage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (stale) {
      setError(t.conflict);
      return;
    }
    const body = {
      kind,
      quantity,
      reason,
      verifiedCorrection: kind === "increase" && verified,
      batchId: target.batchId,
      location: target.location,
      ...(target.location === "seller" ? { allocationId: target.allocationId } : {}),
      expectedBalance: target.balance,
      expectedVersion: target.version,
    };
    const parsed = inventoryAdjustmentSchema.safeParse(body);
    if (!parsed.success || projected === null) {
      setError(t.invalid);
      return;
    }
    setError("");
    setDraft({ input: parsed.data, snapshot: target, projected });
  }
  async function confirm() {
    if (!draft || draft.snapshot !== target || stale) throw Error(t.conflict);
    try {
      await submitInventoryAdjustment(draft.input, client);
    } catch (error) {
      setStaleSnapshot(target);
      setError(t.conflict);
      throw error;
    }
    setDraft(undefined);
    onClose();
  }
  return (
    <section className="space-y-3 rounded border p-4" aria-label={label.adjustment}>
      <h2 className="font-semibold">
        {label.adjustment} · {target.sku}
      </h2>
      <p>
        {label.batchNumber} {target.batchId} ·{" "}
        {target.location === "central" ? label.central : target.locationText}
      </p>
      <p>
        {t.current}: {target.balance} {target.unit}
      </p>
      <form className="grid gap-3 md:grid-cols-2" onSubmit={stage}>
        <label className="grid gap-1">
          {label.kind}
          <select
            className="rounded border p-2"
            value={kind}
            onChange={(event) => {
              setKind(event.target.value as InventoryAdjustmentKind);
              setVerified(false);
            }}
          >
            {inventoryAdjustmentKinds.map((value) => (
              <option key={value} value={value}>
                {label[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          {label.quantity}
          <input
            className="rounded border p-2"
            name="quantity"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            inputMode="decimal"
            required
          />
        </label>
        <label className="grid gap-1">
          {label.reason}
          <textarea
            className="rounded border p-2"
            name="reason"
            maxLength={240}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
          />
        </label>
        <p role="status">
          {t.projected}: {projected ?? "—"} {target.unit}
        </p>
        {kind === "increase" && (
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={verified}
              onChange={(event) => setVerified(event.target.checked)}
              required
            />
            {t.verified}
          </label>
        )}
        <div className="flex gap-2">
          <Button
            ref={trigger}
            type="submit"
            variant="update"
            disabled={stale || projected === null}
          >
            {label.save}
          </Button>
          <Button type="button" variant="neutral" onClick={onClose}>
            {label.cancel}
          </Button>
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      <ConfirmDialog
        open={draft !== undefined && draft.snapshot === target}
        onOpenChange={(open) => {
          if (!open) setDraft(undefined);
        }}
        onConfirm={confirm}
        returnFocus={trigger}
        title={label.adjustment}
        description={
          t.description +
          " " +
          target.balance +
          " → " +
          (draft?.projected ?? "") +
          " " +
          target.unit
        }
        cancelLabel={label.cancel}
        confirmLabel={label.save}
        pendingLabel={t.pending}
        errorMessage={t.conflict}
        confirmVariant="update"
      />
    </section>
  );
}
