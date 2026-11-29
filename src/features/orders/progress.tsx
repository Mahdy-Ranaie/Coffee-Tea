import { orderStatuses, type OrderStatus, type OrderStatusEvent } from "@/domain/entities/order";
import { createJalaliDateFormatter } from "@/lib/dates";
import type { OrderMessages } from "./messages";

const flow = orderStatuses.filter((status) => status !== "CANCELLED");

export function OrderProgress({
  status,
  history,
  labels,
}: {
  status: OrderStatus;
  history: OrderStatusEvent[];
  labels: OrderMessages;
}) {
  const reached = new Set(history.map((event) => event.next));
  return (
    <section
      className="rounded-lg border border-border/60 bg-card p-4"
      aria-label={labels.progress}
    >
      <h2 className="text-lg font-semibold">{labels.progress}</h2>
      {status === "CANCELLED" && (
        <p className="mt-2 font-medium text-destructive">{labels.CANCELLED}</p>
      )}
      <ol className="mt-4 flex flex-col gap-2 sm:flex-row">
        {flow.map((stage) => (
          <li
            key={stage}
            aria-current={stage === status ? "step" : undefined}
            className={
              "flex flex-1 items-center gap-2 rounded-md border px-3 py-2 text-sm " +
              (stage === status
                ? "border-primary bg-primary text-primary-foreground"
                : reached.has(stage)
                  ? "border-success/40 bg-muted text-success"
                  : "border-border/40 text-muted-foreground")
            }
          >
            {reached.has(stage) && stage !== status && <span aria-hidden="true">✓</span>}
            {labels[stage]}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function OrderStatusHistory({
  history,
  labels,
  locale,
  timeZone,
}: {
  history: OrderStatusEvent[];
  labels: OrderMessages;
  locale: string;
  timeZone: string;
}) {
  const dates = createJalaliDateFormatter(locale, timeZone);
  return (
    <section className="space-y-3" aria-label={labels.history}>
      <h2 className="text-lg font-semibold">{labels.history}</h2>
      <ol className="divide-y divide-border/60 rounded-lg border border-border/60 bg-card">
        {history.map((event) => (
          <li key={event.next} className="p-4 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <p className="font-semibold">
                {event.previous ? labels[event.previous] + " → " : ""}
                {labels[event.next]}
              </p>
              <time dateTime={event.at} className="text-muted-foreground">
                {dates.format(new Date(event.at))}
              </time>
            </div>
            <p className="mt-1 text-muted-foreground">
              {labels.by} · {event.actorName}
            </p>
            {event.note && <p className="mt-2 whitespace-pre-wrap">{event.note}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
