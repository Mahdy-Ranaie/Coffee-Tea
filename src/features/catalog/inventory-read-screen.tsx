"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  InventoryAdjustmentEditor,
  inventoryAdjustmentTarget,
  type InventoryAdjustmentTarget,
} from "./inventory-adjustment-editor";
import { InventoryOpeningEditor } from "./inventory-opening-editor";
import { ServerDataGrid } from "@/components/data-grid/server-data-grid";
import {
  inventoryReadViews,
  type InventoryReadPage,
  type InventoryReadRow,
  type InventoryReadView,
  type InventoryJournalRow,
} from "@/application/dto/inventory-read";
import type { GridPage, GridRequest, GridFilters } from "@/types/data-grid";
import type { Locale } from "@/lib/preferences";
import { getMessages } from "@/lib/messages";
import { catalogPreviewMessages } from "./catalog-preview-messages";

const messages = {
  en: {
    centralEligible: "Eligible central stock",
    shopPhysical: "Total shop physical stock",
    shopEligible: "Total shop eligible stock",
    shopAvailability: "Complete shop availability",
    unknown: "Unknown",
    recordedAvailability: "Eligible stock in recorded seller allocations",
    yes: "Yes",
    no: "None recorded",
    unreconciled:
      "Central stock and total shop availability are unreconciled. Seller quantities are recorded allocations; central totals require a complete count.",
    reconciled: "Complete central opening count recorded.",
    unavailable: "Inventory reads are currently unavailable.",
    physical: "Physical remaining",
    eligible: "Eligible available",
    own: "Your allocations",
    all: "All seller allocations",
    variantId: "Variant ID",
    batchId: "Batch ID",
    orderId: "Order ID",
    purchaseDate: "Purchase date",
    supplier: "Supplier",
    noExpiry: "No expiry",
    journal: "Management stock journal",
    evidence: "Evidence reference",
    direction: "Direction",
  },
  fa: {
    centralEligible: "موجودی قابل فروش انبار مرکزی",
    shopPhysical: "مجموع موجودی فیزیکی فروشگاه",
    shopEligible: "مجموع موجودی قابل فروش فروشگاه",
    shopAvailability: "وضعیت موجودی کل فروشگاه",
    unknown: "نامشخص",
    recordedAvailability: "موجودی قابل فروش در تخصیص‌های ثبت‌شده فروشندگان",
    yes: "بله",
    no: "ثبت نشده",
    unreconciled:
      "موجودی مرکزی و موجودی کل فروشگاه تطبیق داده نشده است. مقادیر فروشندگان تخصیص‌های ثبت‌شده هستند؛ مجموع مرکزی نیاز به شمارش کامل دارد.",
    reconciled: "شمارش کامل موجودی اولیه مرکزی ثبت شده است.",
    unavailable: "مشاهده موجودی در حال حاضر در دسترس نیست.",
    physical: "موجودی فیزیکی",
    eligible: "موجودی قابل فروش",
    own: "تخصیص‌های شما",
    all: "تخصیص‌های همه فروشندگان",
    variantId: "شناسه گونه",
    batchId: "شناسه سری",
    orderId: "شناسه سفارش",
    purchaseDate: "تاریخ خرید",
    supplier: "تأمین‌کننده",
    noExpiry: "بدون انقضا",
    journal: "دفتر گردش مدیریت موجودی",
    evidence: "مرجع مدرک",
    direction: "جهت",
  },
  ar: {
    centralEligible: "المخزون المركزي المتاح",
    shopPhysical: "إجمالي المخزون الفعلي للمتجر",
    shopEligible: "إجمالي المخزون المتاح للمتجر",
    shopAvailability: "توفر المخزون الكلي للمتجر",
    unknown: "غير معروف",
    recordedAvailability: "المخزون المتاح في تخصيصات البائعين المسجلة",
    yes: "نعم",
    no: "لا يوجد مسجل",
    unreconciled:
      "لم تتم مطابقة المخزون المركزي وإجمالي توفر المتجر. كميات البائعين تخصيصات مسجلة؛ يتطلب الإجمالي المركزي جردا كاملا.",
    reconciled: "تم تسجيل الجرد الافتتاحي المركزي الكامل.",
    unavailable: "قراءة المخزون غير متاحة حاليا.",
    physical: "المتبقي الفعلي",
    eligible: "المتاح للبيع",
    own: "تخصيصاتك",
    all: "تخصيصات جميع البائعين",
    variantId: "معرف النوع",
    batchId: "معرف الدفعة",
    orderId: "معرف الطلب",
    purchaseDate: "تاريخ الشراء",
    supplier: "المورد",
    noExpiry: "بلا انتهاء",
    journal: "سجل إدارة المخزون",
    evidence: "مرجع الدليل",
    direction: "الاتجاه",
  },
};

/** Fetches the bounded inventory page without browser-provided authorization scope. */
export async function fetchInventoryPage(
  view: InventoryReadView,
  request: GridRequest<"id" | "sku", GridFilters>,
  signal: AbortSignal,
): Promise<InventoryReadPage> {
  const params = new URLSearchParams({
    page: String(request.page),
    pageSize: String(request.pageSize),
    search: request.search,
    sortBy: request.sortBy,
    sortOrder: request.sortOrder,
  });
  if (request.filters.variantId) params.set("variantId", request.filters.variantId);
  const response = await fetch("/api/v1/staff/inventory/" + view + "?" + params, {
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Inventory read unavailable");
  const result = (await response.json()) as { ok: boolean; data: InventoryReadPage };
  if (!result.ok) throw new Error("Inventory read unavailable");
  return result.data;
}

/** Uses the shared grid with read-only controls and labels both unknown central stock and recorded seller quantities accurately. */
export function InventoryReadScreen({
  view,
  locale,
  actorId,
  all,
  costs,
  views,
  available,
  opening = false,
  supplierLookup = false,
  adjustments = false,
}: {
  view: InventoryReadView;
  locale: Locale;
  actorId: number;
  all: boolean;
  costs: boolean;
  views: readonly InventoryReadView[];
  available: boolean;
  opening?: boolean;
  supplierLookup?: boolean;
  adjustments?: boolean;
}) {
  const label = catalogPreviewMessages(locale);
  const text = messages[locale];
  const [openingAvailable, setOpeningAvailable] = useState(false);
  const [complete, setComplete] = useState(false);
  const [adjustmentTarget, setAdjustmentTarget] = useState<InventoryAdjustmentTarget>();
  const adjustmentTrigger = useRef<HTMLButtonElement>(null);
  const field = (key: keyof InventoryReadRow, header: string) => ({
    key,
    header,
    cell: (row: InventoryReadRow) => String(row[key] ?? text.unknown),
  });
  const columns = [
    { ...field("id", "ID"), sortBy: "id" as const },
    { ...field("sku", label.sku), sortBy: "sku" as const },
    field("variant", label.variants),
    field("baseUnit", label.baseUnit),
    ...(view === "stock"
      ? [
          field("physical", text.physical),
          field("eligible", text.eligible),
          field("centralPhysical", label.central),
          ...(all
            ? [
                field("centralEligible", text.centralEligible),
                field("shopPhysical", text.shopPhysical),
                field("shopEligible", text.shopEligible),
              ]
            : []),
          {
            ...field("shopAvailable", text.shopAvailability),
            cell: (row: InventoryReadRow) =>
              row.shopAvailable === null || row.shopAvailable === undefined
                ? text.unknown
                : row.shopAvailable
                  ? text.yes
                  : text.no,
          },
          {
            ...field("recordedShopHasEligibleStock", text.recordedAvailability),
            cell: (row: InventoryReadRow) =>
              row.recordedShopHasEligibleStock === undefined
                ? text.unknown
                : row.recordedShopHasEligibleStock
                  ? text.yes
                  : text.no,
          },
        ]
      : []),
    ...(view === "batches"
      ? [
          field("batchNumber", label.batchNumber),
          field("supplierId", text.supplier),
          field("purchaseDate", text.purchaseDate),
          field("receivedAt", label.receivedOn),
          ...(all ? [field("centralPhysical", label.central)] : []),
          {
            ...field("expiresAt", label.expiresOn),
            cell: (row: InventoryReadRow) => row.expiresAt ?? text.noExpiry,
          },
        ]
      : []),
    ...(view === "allocations"
      ? [
          field("batchId", text.batchId),
          field("seller", label.seller),
          field("physical", text.physical),
          field("eligible", text.eligible),
        ]
      : []),
    ...(view === "movements"
      ? [
          field("batchId", text.batchId),
          field("seller", label.seller),
          field("orderId", text.orderId),
          field("quantity", label.quantity),
          field("occurredAt", label.occurredAt),
        ]
      : []),
    ...(costs && view !== "stock"
      ? [
          field("unitCost", label.cost),
          ...(view === "movements" ? [field("cost", label.movementCost)] : []),
        ]
      : []),
  ];
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">{label[view]}</h1>
      <nav className="flex flex-wrap gap-4" aria-label={label.stock}>
        {inventoryReadViews
          .filter((item) => views.includes(item))
          .map((item) => (
            <Link
              key={item}
              aria-current={view === item ? "page" : undefined}
              href={"/staff/catalog/inventory" + (item === "stock" ? "" : "/" + item)}
            >
              {label[item]}
            </Link>
          ))}
      </nav>
      <p role="status">{complete ? text.reconciled : text.unreconciled}</p>
      {available && openingAvailable && !complete && opening && view === "batches" && (
        <InventoryOpeningEditor locale={locale} lookup={supplierLookup} />
      )}
      {available && openingAvailable && adjustments && adjustmentTarget && (
        <InventoryAdjustmentEditor
          key={
            adjustmentTarget.location +
            ":" +
            (adjustmentTarget.location === "central"
              ? adjustmentTarget.batchId
              : adjustmentTarget.allocationId)
          }
          target={adjustmentTarget}
          locale={locale}
          onClose={() => {
            setAdjustmentTarget(undefined);
            adjustmentTrigger.current?.focus();
          }}
        />
      )}
      <p>{all ? text.all : text.own}</p>
      {available ? (
        <ServerDataGrid<InventoryReadRow, "id" | "sku", GridFilters>
          label={label[view]}
          labels={getMessages(locale).grid}
          locale={locale}
          columns={columns}
          filters={[{ field: "variantId", label: text.variantId, input: { maxLength: 10 } }]}
          rowKey={(row) => row.id}
          rowActions={
            available && openingAvailable && adjustments && all
              ? (row) => {
                  const target = inventoryAdjustmentTarget(row, view, complete);
                  return target
                    ? [
                        {
                          id: "adjust",
                          label: label.adjustment,
                          variant: "update",
                          onSelect: (trigger) => {
                            adjustmentTrigger.current = trigger;
                            setAdjustmentTarget(target);
                          },
                        },
                      ]
                    : [];
                }
              : undefined
          }
          queryKey={["inventory-read", actorId, all, costs, view]}
          initialRequest={{
            page: 1,
            pageSize: 10,
            search: "",
            sortBy: "id",
            sortOrder: "asc",
            filters: {},
          }}
          fetchPage={async (request, signal) => {
            const result = await fetchInventoryPage(view, request, signal);
            if (!signal.aborted) {
              setOpeningAvailable(result.openingAvailable === true);
              setComplete(result.centralStatus === "reconciled");
            }
            return result;
          }}
          refetchOnWindowFocus
        />
      ) : (
        <p role="alert">{text.unavailable}</p>
      )}
      {available && openingAvailable && all && view === "movements" && (
        <ServerDataGrid<InventoryJournalRow, "id" | "sku", GridFilters>
          label={text.journal}
          labels={getMessages(locale).grid}
          locale={locale}
          columns={[
            { ...field("id", "ID"), sortBy: "id" as const },
            { ...field("sku", label.sku), sortBy: "sku" as const },
            field("batchId", text.batchId),
            {
              key: "location",
              header: label.location,
              cell: (row) =>
                row.sellerId === null ? label.central : String(row.sellerId ?? text.unknown),
            },
            {
              key: "countedOn",
              header: label.opening,
              cell: (row) => row.countedOn ?? text.unknown,
            },
            { key: "kind", header: label.kind, cell: (row) => row.adjustment ?? row.kind },
            { key: "direction", header: text.direction, cell: (row) => row.direction },
            field("quantity", label.quantity),
            field("occurredAt", label.occurredAt),
            { key: "evidence", header: text.evidence, cell: (row) => row.evidence },
            ...(costs ? [field("unitCost", label.cost), field("cost", label.movementCost)] : []),
          ]}
          filters={[{ field: "variantId", label: text.variantId, input: { maxLength: 10 } }]}
          rowKey={(row) => row.id}
          queryKey={["inventory-read", actorId, all, costs, "journal"]}
          initialRequest={{
            page: 1,
            pageSize: 10,
            search: "",
            sortBy: "id",
            sortOrder: "asc",
            filters: {},
          }}
          fetchPage={async (request, signal) => {
            const params = new URLSearchParams({
              page: String(request.page),
              pageSize: String(request.pageSize),
              search: request.search,
              sortBy: request.sortBy,
              sortOrder: request.sortOrder,
            });
            if (request.filters.variantId) params.set("variantId", request.filters.variantId);
            const r = await fetch("/api/v1/staff/inventory/journal?" + params, {
              signal,
              cache: "no-store",
            });
            if (!r.ok) throw Error(text.unavailable);
            const result = (await r.json()) as { data: GridPage<InventoryJournalRow> };
            return result.data;
          }}
        />
      )}
    </section>
  );
}
