"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRef, useState } from "react";
import type {
  OrderCommandName,
  OrderCommandResult,
  OrderConfirmationStockWarning,
  OrderDetail as Detail,
} from "@/application/dto/orders";
import { orderCommandSchema } from "@/application/validation/orders";
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog";
import { Button, buttonStyles, type ActionVariant } from "@/components/ui/button";
import { createJalaliDateFormatter } from "@/lib/dates";
import type { Locale } from "@/lib/preferences";
import { displayQuantity, rialFormat } from "./display";
import { InvoiceDownload } from "./invoice-download";
import { getOrderMessages, type OrderMessages } from "./messages";
import { orderErrorMessage, orderFetch, orderListKey, orderMutation, ordersApi } from "./order-api";
import { DiscountField, PricingSummary, zeroDiscount } from "./pricing-fields";
import { OrderProgress, OrderStatusHistory } from "./progress";

const commandVariants = {
  accept: "positive",
  submit: "update",
  confirm: "positive",
  process: "update",
  ready: "update",
  complete: "update",
  cancel: "remove",
} satisfies Record<OrderCommandName, ActionVariant>;

function commandLabel(command: OrderCommandName, labels: OrderMessages) {
  return command === "confirm" ? labels.confirmOrder : labels[command];
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
export function OrderDetails({
  initial,
  locale,
  timeZone,
}: {
  initial: Detail;
  locale: Locale;
  timeZone: string;
}) {
  const labels = getOrderMessages(locale);
  const date = createJalaliDateFormatter(locale, timeZone);
  const queryClient = useQueryClient();
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [action, setAction] = useState<OrderCommandName | null>(null);
  const [reason, setReason] = useState("");
  const [finalOffer, setFinalOffer] = useState(zeroDiscount);
  const [error, setError] = useState("");
  const [stockWarnings, setStockWarnings] = useState<OrderConfirmationStockWarning[]>([]);
  const id = initial.order.id;
  const key = ["order-detail", id];
  const query = useQuery({
    queryKey: key,
    initialData: initial,
    queryFn: ({ signal }) => orderFetch<Detail>(ordersApi + "/" + id, { signal }),
    staleTime: 3000,
    retry: false,
  });
  const { order, revision, items, history, acceptance, actions, canEdit, invoice } = query.data;

  async function confirm() {
    if (!action) return;
    const parsed = orderCommandSchema.safeParse({
      action,
      revision: order.revision,
      note: reason,
      finalOffer: action === "complete" ? finalOffer : undefined,
    });
    if (!parsed.success) {
      setError(labels.invalid);
      throw new Error("Invalid order action.");
    }
    try {
      const saved = await orderMutation<OrderCommandResult>(
        ordersApi + "/" + id,
        "POST",
        parsed.data,
      );
      if (saved.confirmationStockWarnings) setStockWarnings(saved.confirmationStockWarnings);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({ queryKey: orderListKey }),
        ...(action === "complete"
          ? [queryClient.invalidateQueries({ queryKey: ["inventory-read"] })]
          : []),
      ]);
      setReason("");
      setFinalOffer(zeroDiscount);
    } catch (failure) {
      setError(orderErrorMessage(failure, labels));
      throw failure;
    }
  }

  return (
    <section className="space-y-7">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">
            <bdi>{order.number}</bdi>
          </h1>
          <p className="mt-2 text-muted-foreground">
            {order.customer.name} · <bdi>{order.customer.code}</bdi> · {labels.revision}{" "}
            {order.revision}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {labels.seller} · {order.creatorName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <Link className={buttonStyles("update")} href={"/staff/orders/" + id + "/edit"}>
              {labels.edit}
            </Link>
          )}
          {invoice?.kind === "final" && order.status === "COMPLETED" && (
            <InvoiceDownload url={ordersApi + "/" + id + "/invoice?format=pdf"} labels={labels} />
          )}
          {invoice && (
            <a className={buttonStyles("neutral")} href={ordersApi + "/" + id + "/invoice"}>
              {labels.download}
            </a>
          )}
        </div>
      </header>

      <OrderProgress status={order.status} history={history} labels={labels} />
      <div
        role="status"
        aria-atomic="true"
        className={stockWarnings.length ? undefined : "sr-only"}
      >
        {stockWarnings.length > 0 && (
          <div className="space-y-2 rounded-lg border border-warning bg-card p-4 text-sm">
            <h2 className="font-semibold text-warning">{labels.confirmationStockWarning}</h2>
            <ul className="list-disc space-y-1 ps-5">
              {stockWarnings.map((warning) => (
                <li key={warning.variantId}>
                  <span className="font-medium">
                    {warning.productName} · {warning.variantName} (<bdi>{warning.sku}</bdi>)
                  </span>
                  <div>
                    {[
                      [labels.stockRequired, warning.requiredMilli],
                      [labels.stockAvailable, warning.availableMilli],
                      [labels.stockShortfall, warning.shortfallMilli],
                    ].map(([label, quantity]) => (
                      <span key={label} className="me-3 inline-block">
                        {label}{" "}
                        <bdi>
                          {displayQuantity(quantity, locale)} {warning.baseUnit}
                        </bdi>
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
        <section className="space-y-3" aria-label={labels.lineItems}>
          <h2 className="text-lg font-semibold">{labels.lineItems}</h2>
          <ul className="divide-y divide-border/60 rounded-lg border border-border/60 bg-card">
            {items.map((item, index) => (
              <li
                key={item.variantId + "-" + index}
                className="flex flex-wrap items-start justify-between gap-3 p-4"
              >
                <div>
                  <p className="font-semibold">
                    {item.productName} · {item.variantName}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <bdi>{item.sku}</bdi> · {item.quantity} {item.unitLabel}
                  </p>
                  {BigInt(item.itemDiscount) > 0n && (
                    <p className="text-sm text-muted-foreground">
                      {labels.itemDiscount} · {rialFormat(item.itemDiscount, locale)} {labels.rial}
                    </p>
                  )}
                </div>
                <span className="font-medium">
                  {rialFormat(item.gross, locale)} {labels.rial}
                </span>
              </li>
            ))}
          </ul>
          {revision.notes && (
            <p className="whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{revision.notes}</p>
          )}
        </section>
        <div className="space-y-4">
          <PricingSummary
            totals={invoice?.totals ?? revision.totals}
            labels={labels}
            locale={locale}
          />
          <div className="rounded-lg border border-border/60 bg-card p-4 text-sm">
            <h2 className="font-semibold">{labels.acceptance}</h2>
            <p className="mt-2">{acceptance ? labels.accepted : labels.awaiting}</p>
            {acceptance && (
              <p className="mt-1 text-muted-foreground">
                {acceptance.actorName} · {date.format(new Date(acceptance.at))}
              </p>
            )}
            {acceptance && <p className="mt-2 whitespace-pre-wrap">{acceptance.note}</p>}
            {invoice && (
              <p className="mt-3 font-medium">
                {labels.invoice} · <bdi>{invoice.number}</bdi>
              </p>
            )}
          </div>
        </div>
      </div>

      {actions.length > 0 && (
        <section className="space-y-4 rounded-lg border border-border/60 bg-card p-4">
          <label className="grid max-w-lg gap-1 text-sm font-medium">
            {labels.reason}
            <textarea
              className="control"
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.currentTarget.value)}
            />
          </label>
          {actions.includes("complete") && (
            <DiscountField
              label={labels.finalOffer}
              value={finalOffer}
              onChange={setFinalOffer}
              labels={labels}
            />
          )}
          <div className="flex flex-wrap gap-2">
            {actions.map((command) => (
              <Button
                key={command}
                variant={commandVariants[command]}
                onClick={(event) => {
                  if ((command === "accept" || command === "cancel") && !reason.trim()) {
                    setError(labels.invalid);
                    return;
                  }
                  trigger.current = event.currentTarget;
                  setError("");
                  setAction(command);
                }}
              >
                {commandLabel(command, labels)}
              </Button>
            ))}
          </div>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
        </section>
      )}
      <OrderStatusHistory history={history} labels={labels} locale={locale} timeZone={timeZone} />
      <ConfirmDialog
        open={!!action}
        onOpenChange={(open) => {
          if (!open) setAction(null);
        }}
        onConfirm={confirm}
        returnFocus={trigger}
        title={action ? commandLabel(action, labels) : labels.confirm}
        description={
          action === "confirm" ? labels.confirmationStockDescription : labels.actionDescription
        }
        cancelLabel={labels.cancelDialog}
        confirmLabel={labels.confirm}
        pendingLabel={labels.saving}
        errorMessage={error || labels.failed}
        confirmVariant={action ? commandVariants[action] : "neutral"}
      />
    </section>
  );
}
