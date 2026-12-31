"use client";
import { useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  inventoryOpeningSchema,
  type InventoryOpeningInput,
} from "@/application/validation/inventory-opening";
import { catalogPreviewMessages } from "./catalog-preview-messages";
import type { Locale } from "@/lib/preferences";
import type { SupplierLookupOption } from "@/application/dto/supplier-management";
import type { GridPage } from "@/types/data-grid";
const terms = {
  en: {
    existing: "Count existing batch",
    new: "Register counted new lot",
    complete: "Confirm complete central count",
    evidence: "Owner count evidence reference",
    date: "Physical count date (UTC)",
    confirm:
      "I verify the complete physical count covers all lots, including zero and unrecorded lots.",
    invalid: "Check the opening fields.",
    failed: "Could not register the verified observation. Refresh and reconcile before retrying.",
    description: "Register only owner-verified opening stock or a complete-count attestation.",
    variantId: "Variant ID",
    batchId: "Batch ID",
    supplier: "Active supplier",
    search: "Search active suppliers",
    purchaseDate: "Purchase date",
    pending: "Registering…",
  },
  fa: {
    existing: "شمارش سری موجود",
    new: "ثبت سری شمارش‌شده جدید",
    complete: "تأیید شمارش کامل انبار مرکزی",
    evidence: "مرجع مدرک شمارش مالک",
    date: "تاریخ شمارش فیزیکی (UTC)",
    confirm:
      "تأیید می‌کنم شمارش کامل تمام سری‌ها، از جمله موجودی صفر و سری‌های ثبت‌نشده را پوشش می‌دهد.",
    invalid: "فیلدهای موجودی اولیه را بررسی کنید.",
    failed: "ثبت مشاهده ناموفق بود. پیش از تلاش مجدد اطلاعات را بررسی کنید.",
    description: "فقط موجودی اولیه تأییدشده توسط مالک یا تأیید شمارش کامل را ثبت کنید.",
    variantId: "شناسه گونه",
    batchId: "شناسه سری",
    supplier: "تأمین‌کننده فعال",
    search: "جستجوی تأمین‌کننده فعال",
    purchaseDate: "تاریخ خرید",
    pending: "در حال ثبت…",
  },
  ar: {
    existing: "جرد الدفعة الحالية",
    new: "تسجيل دفعة جديدة مجرودة",
    complete: "تأكيد اكتمال جرد المخزون المركزي",
    evidence: "مرجع دليل جرد المالك",
    date: "تاريخ الجرد الفعلي (UTC)",
    confirm: "أؤكد أن الجرد الكامل يشمل جميع الدفعات بما فيها الصفر والدفعات غير المسجلة.",
    invalid: "تحقق من حقول الرصيد الافتتاحي.",
    failed: "تعذر تسجيل الملاحظة. تحقق قبل إعادة المحاولة.",
    description: "سجل فقط الرصيد الافتتاحي المثبت من المالك أو إقرار اكتمال الجرد.",
    variantId: "معرف النوع",
    batchId: "معرف الدفعة",
    supplier: "المورد النشط",
    search: "البحث عن الموردين النشطين",
    purchaseDate: "تاريخ الشراء",
    pending: "جار التسجيل…",
  },
};

/** Confirmed opening registration editor. The owner evidence field is required and quantity has no inferred default. */
export function InventoryOpeningEditor({ locale, lookup }: { locale: Locale; lookup: boolean }) {
  const t = terms[locale],
    labels = catalogPreviewMessages(locale),
    client = useQueryClient();
  const [kind, setKind] = useState<"existing" | "new" | "complete">("existing");
  const [draft, setDraft] = useState<InventoryOpeningInput>();
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [supplier, setSupplier] = useState<SupplierLookupOption>();
  const trigger = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const suppliers = useQuery({
    queryKey: ["inventory-opening-supplier", search, page],
    enabled: lookup && kind === "new",
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        kind: "suppliers",
        page: String(page),
        pageSize: "10",
        search,
        sortOrder: "asc",
      });
      const r = await fetch("/api/v1/staff/inventory/suppliers?" + params, { signal });
      if (!r.ok) throw Error(t.failed);
      const result = (await r.json()) as { data: GridPage<SupplierLookupOption> };
      return result.data;
    },
    retry: false,
  });
  function stage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? "");
    const common = { countedOn: text("countedOn"), evidence: text("evidence") };
    let body: unknown;
    if (kind === "existing")
      body = { kind, batchId: Number(text("batchId")), quantity: text("quantity"), ...common };
    else if (kind === "new")
      body = {
        kind,
        variantId: Number(text("variantId")),
        batchNumber: text("batchNumber"),
        supplierId: supplier?.id ?? null,
        purchaseDate: text("purchaseDate") || null,
        receivedOn: text("receivedOn"),
        expiresOn: text("expiresOn") || null,
        cost: text("cost"),
        quantity: text("quantity"),
        ...common,
      };
    else body = { kind, complete: fields.get("complete") === "on", ...common };
    const parsed = inventoryOpeningSchema.safeParse(body);
    if (!parsed.success) {
      setError(t.invalid);
      return;
    }
    setError("");
    setDraft(parsed.data);
  }
  async function confirm() {
    const response = await fetch("/api/v1/staff/inventory/opening", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    if (!response.ok) {
      setError(t.failed);
      throw Error(t.failed);
    }
    setError("");
    form.current?.reset();
    setSupplier(undefined);
    await client.invalidateQueries({ queryKey: ["inventory-read"] });
    setDraft(undefined);
  }
  const input = (name: string, label: string, type = "text", required = true) => (
    <label className="grid gap-1">
      {label}
      <input className="rounded border p-2" name={name} type={type} required={required} />
    </label>
  );
  return (
    <section className="space-y-3 rounded border p-4">
      <h2 className="font-semibold">{labels.opening}</h2>
      <p>{t.description}</p>
      <label>
        {labels.kind}
        <select
          value={kind}
          onChange={(event) => {
            setKind(event.target.value as typeof kind);
            setDraft(undefined);
            setError("");
            setSupplier(undefined);
          }}
        >
          <option value="existing">{t.existing}</option>
          <option value="new">{t.new}</option>
          <option value="complete">{t.complete}</option>
        </select>
      </label>
      <form ref={form} key={kind} onSubmit={stage} className="grid gap-3 md:grid-cols-2">
        {input("countedOn", t.date, "date")}
        {input("evidence", t.evidence)}
        {kind === "existing" && input("batchId", t.batchId, "number")}
        {kind === "new" && (
          <>
            {input("variantId", t.variantId, "number")}
            {input("batchNumber", labels.batchNumber)}
            {input("receivedOn", labels.receivedOn, "date")}
            {input("expiresOn", labels.expiresOn, "date", false)}
            {input("purchaseDate", t.purchaseDate, "date", false)}
            {input("cost", labels.cost)}
            {lookup && (
              <div className="space-y-2">
                <label>
                  {t.search}
                  <input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    maxLength={100}
                  />
                </label>
                <label>
                  {t.supplier}
                  <select
                    value={supplier?.id ?? ""}
                    onChange={(e) =>
                      setSupplier(
                        suppliers.data?.items.find((s) => s.id === Number(e.target.value)),
                      )
                    }
                  >
                    <option value="">?</option>
                    {supplier && !suppliers.data?.items.some((s) => s.id === supplier.id) && (
                      <option value={supplier.id}>{supplier.code}</option>
                    )}
                    {suppliers.data?.items.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} {s.label}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  type="button"
                  variant="neutral"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  ?
                </Button>
                <Button
                  type="button"
                  variant="neutral"
                  disabled={page >= (suppliers.data?.totalPages ?? 0)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  ?
                </Button>
                {suppliers.isError && <p role="alert">{t.failed}</p>}
              </div>
            )}
          </>
        )}
        {kind !== "complete" ? (
          input("quantity", labels.quantity)
        ) : (
          <label className="flex gap-2">
            <input name="complete" type="checkbox" required />
            {t.confirm}
          </label>
        )}
        <Button ref={trigger} type="submit" variant="positive">
          {labels.save}
        </Button>
      </form>
      {error && <p role="alert">{error}</p>}
      <ConfirmDialog
        open={draft !== undefined}
        onOpenChange={(open) => {
          if (!open) setDraft(undefined);
        }}
        onConfirm={confirm}
        returnFocus={trigger}
        title={labels.opening}
        description={kind === "complete" ? t.confirm : t.description}
        cancelLabel={labels.cancel}
        confirmLabel={labels.save}
        pendingLabel={t.pending}
        errorMessage={t.failed}
        confirmVariant="positive"
      />
    </section>
  );
}
