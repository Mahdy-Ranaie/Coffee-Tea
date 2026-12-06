"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { CatalogCategory } from "@/application/dto/catalog";
import type {
  CustomerOption,
  FilterChoice,
  OrderDetail,
  OrderDraftInput,
  OrderLineInput,
  OrderQuote,
  ProductOption,
} from "@/application/dto/orders";
import { orderDraftLimits, orderDraftSchema } from "@/application/validation/orders";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Button, buttonStyles } from "@/components/ui/button";
import type { OrderRecord } from "@/domain/entities/order";
import type { Locale } from "@/lib/preferences";
import type { CatalogPreferences } from "@/lib/catalog-preferences";
import { ProductCatalog } from "@/features/catalog/product-catalog";
import { getCatalogMessages } from "@/features/catalog/messages";
import { displayQuantity, rialFormat } from "./display";
import { getOrderMessages } from "./messages";
import { orderErrorMessage, orderListKey, orderMutation, ordersApi } from "./order-api";
import { DiscountField, PricingSummary, zeroDiscount } from "./pricing-fields";
import { CustomerSelector } from "./selectors";

type Line = OrderLineInput & { key: string; product: ProductOption };
type Selection = {
  detail: OrderDetail;
  customer: CustomerOption | null;
  products: ProductOption[];
};
type Props = {
  locale: Locale;
  groups: FilterChoice[];
  categories: readonly CatalogCategory[];
  catalogPreferences: CatalogPreferences;
  initial?: Selection;
};

function initialLines(initial?: Selection): Line[] {
  return (
    initial?.detail.items.map((item, index) => ({
      key: String(index),
      variantId: item.variantId,
      unitId: item.unitId,
      quantity: item.quantity,
      discount: item.discount,
      product: initial.products.find((product) => product.id === item.variantId) ?? {
        id: item.variantId,
        productId: item.productId,
        name: item.productName,
        variantName: item.variantName,
        sku: item.sku,
        category: "",
        allocatedMilli: "0",
        baseUnit: "",
        units: [
          {
            id: item.unitId,
            label: item.unitLabel,
            baseFactor: item.baseFactor,
            maxDecimals: 3,
            price: item.price,
            priceSource: item.priceSource,
          },
        ],
      },
    })) ?? []
  );
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/** Owns customer and draft line state while the shared catalog supplies priced variant selections. */
export function OrderEditor({ locale, groups, categories, catalogPreferences, initial }: Props) {
  const labels = getOrderMessages(locale);
  const router = useRouter();
  const queryClient = useQueryClient();
  const saveButton = useRef<HTMLButtonElement>(null);
  const [customer, setCustomer] = useState(initial?.customer ?? null);
  const [choosingCustomer, setChoosingCustomer] = useState(!initial?.customer);
  const [lines, setLines] = useState<Line[]>(() => initialLines(initial));
  const [orderDiscount, setOrderDiscount] = useState(
    initial?.detail.revision.orderDiscount ?? zeroDiscount,
  );
  const [useOffer, setUseOffer] = useState(initial?.detail.revision.useCustomerOffer ?? false);
  const [notes, setNotes] = useState(initial?.detail.revision.notes ?? "");
  const [issue, setIssue] = useState("");
  const [problemField, setProblemField] = useState<string>();
  const [calculating, setCalculating] = useState(false);
  const [confirmation, setConfirmation] = useState<OrderDraftInput | null>(null);
  const [quoted, setQuoted] = useState<{ input: string; quote: OrderQuote }>();
  const draft = {
    customerId: customer?.id,
    lines: lines.map(({ variantId, unitId, quantity, discount }) => ({
      variantId,
      unitId,
      quantity,
      discount,
    })),
    orderDiscount,
    useCustomerOffer: useOffer,
    notes,
  };
  const serialized = JSON.stringify(draft);
  const currentQuote = quoted?.input === serialized ? quoted.quote : undefined;

  function selectCustomer(value: CustomerOption) {
    if (value.id !== customer?.id) {
      setCustomer(value);
      setLines([]);
      setUseOffer(false);
      setIssue("");
      setProblemField(undefined);
      setQuoted(undefined);
    }
    setChoosingCustomer(false);
  }

  /** Adds a variant and optional POS selections to the existing draft without changing inventory. */
  function addProduct(product: ProductOption, unitId = product.units[0].id, quantity = "1") {
    setLines((current) =>
      current.length < orderDraftLimits.maxLines
        ? [
            ...current,
            {
              key: crypto.randomUUID(),
              product,
              variantId: product.id,
              unitId,
              quantity,
              discount: zeroDiscount,
            },
          ]
        : current,
    );
  }

  function changeLine(key: string, change: Partial<OrderLineInput>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...change } : line)),
    );
  }

  function parseDraft() {
    const parsed = orderDraftSchema.safeParse(draft);
    if (!parsed.success) {
      setIssue(labels.invalid);
      setProblemField(String(parsed.error.issues[0]?.path[0] ?? ""));
      return null;
    }
    setIssue("");
    setProblemField(undefined);
    return parsed.data;
  }

  async function calculate() {
    const input = parseDraft();
    if (!input) return;
    setCalculating(true);
    try {
      const quote = await orderMutation<OrderQuote>(ordersApi + "/quote", "POST", input);
      setQuoted({ input: serialized, quote });
    } catch (error) {
      setIssue(orderErrorMessage(error, labels));
    } finally {
      setCalculating(false);
    }
  }

  async function save(input: OrderDraftInput) {
    try {
      const existing = initial?.detail.order;
      const result = await orderMutation<OrderRecord>(
        existing ? ordersApi + "/" + existing.id : ordersApi,
        existing ? "PATCH" : "POST",
        existing ? { revision: existing.revision, draft: input } : input,
      );
      await queryClient.invalidateQueries({ queryKey: orderListKey });
      await queryClient.invalidateQueries({ queryKey: ["order-detail", result.id] });
      router.push("/staff/orders/" + result.id);
    } catch (error) {
      setIssue(orderErrorMessage(error, labels));
      throw error;
    }
  }

  return (
    <div className="space-y-7">
      <section
        className={
          problemField === "customerId"
            ? "space-y-3 rounded-lg ring-1 ring-destructive"
            : "space-y-3"
        }
      >
        <h2 className="text-xl font-semibold">{labels.selectCustomer}</h2>
        {customer && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-card p-4">
            <div>
              <p className="font-semibold">
                {customer.name} <bdi className="text-sm text-muted-foreground">{customer.code}</bdi>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {labels.debt} · {rialFormat(customer.debt, locale)} {labels.rial}
              </p>
              {customer.creditWarning && (
                <p className="text-sm font-semibold text-destructive">{labels.credit}</p>
              )}
            </div>
            <Button variant="outline" onClick={() => setChoosingCustomer((value) => !value)}>
              {labels.selectCustomer}
            </Button>
          </div>
        )}
        {choosingCustomer && (
          <CustomerSelector locale={locale} groups={groups} onSelect={selectCustomer} />
        )}
      </section>

      {customer && (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">{labels.selectProducts}</h2>
              <a
                className={buttonStyles("outline")}
                href={"/staff/catalog/presentation?customerId=" + customer.id}
                target="_blank"
                rel="noopener noreferrer"
              >
                {getCatalogMessages(locale).presentation}
              </a>
            </div>
            <ProductCatalog
              key={customer.id}
              audience="selection"
              locale={locale}
              customerId={customer.id}
              categories={categories}
              initialPreferences={catalogPreferences}
              onAdd={addProduct}
            />
          </section>
          <section
            className={
              problemField === "lines"
                ? "space-y-4 rounded-lg ring-1 ring-destructive"
                : "space-y-4"
            }
          >
            <h2 className="text-xl font-semibold">{labels.lineItems}</h2>
            <ul className="space-y-3">
              {lines.map((line) => {
                const unit = line.product.units.find((option) => option.id === line.unitId);
                return (
                  <li key={line.key} className="rounded-lg border border-border/60 bg-card p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">
                          {line.product.name} · {line.product.variantName}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {line.product.sku} ·{" "}
                          {unit
                            ? rialFormat(unit.price, locale) + " " + labels.rial
                            : labels.unavailable}
                        </p>
                      </div>
                      <Button
                        variant="remove"
                        onClick={() =>
                          setLines((current) => current.filter((item) => item.key !== line.key))
                        }
                      >
                        {labels.remove}
                      </Button>
                    </div>
                    <div className="mt-4 flex flex-wrap items-end gap-4">
                      <label className="grid gap-1 text-sm font-medium">
                        {labels.unit}
                        <select
                          className="control"
                          value={line.unitId}
                          onChange={(event) =>
                            changeLine(line.key, { unitId: event.currentTarget.value })
                          }
                        >
                          {line.product.units.map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-1 text-sm font-medium">
                        {labels.quantity}
                        <input
                          className="control w-28"
                          dir="ltr"
                          inputMode="decimal"
                          value={line.quantity}
                          onChange={(event) =>
                            changeLine(line.key, { quantity: event.currentTarget.value })
                          }
                        />
                      </label>
                      <DiscountField
                        label={labels.itemDiscount}
                        labels={labels}
                        value={line.discount}
                        onChange={(discount) => changeLine(line.key, { discount })}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="grid gap-5 lg:grid-cols-[1fr_22rem]">
            <div className="space-y-4 rounded-lg border border-border/60 bg-card p-4">
              <DiscountField
                label={labels.orderDiscount}
                labels={labels}
                value={orderDiscount}
                onChange={setOrderDiscount}
              />
              {customer.offerBps > 0 && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={useOffer}
                    onChange={(event) => setUseOffer(event.currentTarget.checked)}
                  />
                  {labels.applyOffer} ({customer.offerBps / 100}%)
                </label>
              )}
              <label className="grid gap-1 text-sm font-medium">
                {labels.notes}
                <textarea
                  className="control min-h-20"
                  maxLength={orderDraftLimits.maxNoteLength}
                  value={notes}
                  onChange={(event) => setNotes(event.currentTarget.value)}
                />
              </label>
            </div>
            <div className="space-y-3">
              {currentQuote && (
                <PricingSummary totals={currentQuote.totals} labels={labels} locale={locale} />
              )}
              {currentQuote?.shortages.map((shortage) => (
                <p
                  key={shortage.variantId}
                  className="rounded-md bg-muted p-3 text-sm text-destructive"
                >
                  {labels.shortStock} {shortage.sku} ·{" "}
                  {displayQuantity(shortage.availableMilli, locale)} /{" "}
                  {displayQuantity(shortage.requiredMilli, locale)} {shortage.baseUnit}
                </p>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button variant="neutral" disabled={calculating} onClick={() => void calculate()}>
                  {calculating ? labels.calculating : labels.preview}
                </Button>
                <Button
                  ref={saveButton}
                  variant="update"
                  disabled={!currentQuote || calculating}
                  onClick={() => setConfirmation(parseDraft())}
                >
                  {labels.save}
                </Button>
              </div>
              {!currentQuote && (
                <p className="text-sm text-muted-foreground">{labels.quoteRequired}</p>
              )}
            </div>
          </section>
        </>
      )}
      {issue && (
        <p role="alert" className="rounded-md border border-destructive/40 p-3 text-destructive">
          {issue}
        </p>
      )}
      <ConfirmDialog
        confirmVariant="update"
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null);
        }}
        onConfirm={async () => {
          if (confirmation) await save(confirmation);
        }}
        returnFocus={saveButton}
        title={labels.saveConfirm}
        description={labels.saveDescription}
        cancelLabel={labels.cancelDialog}
        confirmLabel={labels.save}
        pendingLabel={labels.saving}
        errorMessage={issue || labels.saveFailed}
      />
    </div>
  );
}
