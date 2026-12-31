import type { Discount, OrderTotals } from "@/domain/entities/order";
import { rialFormat } from "./display";
import type { OrderMessages } from "./messages";

export const zeroDiscount: Discount = { kind: "percent", value: "0" };

export function DiscountField({
  label,
  value,
  onChange,
  labels,
}: {
  label: string;
  value: Discount;
  onChange: (discount: Discount) => void;
  labels: OrderMessages;
}) {
  return (
    <fieldset className="grid min-w-0 gap-1">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        <select
          className="control"
          aria-label={label + " · " + labels.discountType}
          value={value.kind}
          onChange={(event) =>
            onChange({
              kind: event.currentTarget.value === "fixed" ? "fixed" : "percent",
              value: "0",
            })
          }
        >
          <option value="percent">{labels.percent}</option>
          <option value="fixed">{labels.fixed}</option>
        </select>
        <input
          className="control w-32"
          dir="ltr"
          aria-label={label}
          inputMode="decimal"
          value={value.value}
          onChange={(event) => onChange({ ...value, value: event.currentTarget.value })}
        />
      </div>
    </fieldset>
  );
}

export function PricingSummary({
  totals,
  labels,
  locale,
}: {
  totals: Pick<OrderTotals, "subtotal" | "discountTotal" | "taxTotal" | "chargeTotal" | "total">;
  labels: OrderMessages;
  locale: string;
}) {
  const lines = [
    [labels.subtotal, totals.subtotal],
    [labels.discounts, totals.discountTotal],
    [labels.taxes, totals.taxTotal],
    [labels.charges, totals.chargeTotal],
    [labels.total, totals.total],
  ];
  return (
    <dl className="space-y-3 rounded-lg border border-border/60 bg-card p-4 text-sm">
      {lines.map(([label, value], index) => (
        <div
          key={label}
          className={
            index === lines.length - 1
              ? "flex justify-between gap-4 border-t border-border/60 pt-3 text-base font-bold"
              : "flex justify-between gap-4"
          }
        >
          <dt>{label}</dt>
          <dd>
            <bdi>{rialFormat(value, locale)}</bdi> {labels.rial}
          </dd>
        </div>
      ))}
    </dl>
  );
}
