/**
 * Provides seller and administrator order workflows.
 * @module orders
 */

import { AccountType } from "@/domain/entities/account";
import type { AuthorizationAction } from "./authorization-actions";
import type {
  CustomerQuery,
  OrderActor,
  OrderCommand,
  OrderCommandName,
  OrderCommandResult,
  OrderConfirmationStockWarning,
  OrderDraftInput,
  OrderQuery,
  OrderQuote,
  OrderScope,
  ProductQuery,
} from "@/application/dto/orders";
import type {
  IOrderCatalogRepository,
  IOrderReadRepository,
  IOrderTransactionRepository,
  IOrderUnitOfWork,
} from "@/application/interfaces/order-repository";
import {
  OrderPricingService,
  requireOrderCustomer,
} from "@/application/services/order-pricing-service";
import { deductFifo, orderShortages } from "@/application/services/order-stock";
import {
  orderCommandSchema,
  orderDraftSchema,
  orderEditSchema,
} from "@/application/validation/orders";
import type {
  OrderInvoice,
  OrderRecord,
  OrderRevision,
  OrderStatus,
} from "@/domain/entities/order";
import { OrderError } from "@/domain/errors/order-error";
import type { ZodType } from "zod";

const nextStatus = {
  submit: "PENDING",
  confirm: "CONFIRMED",
  process: "PROCESSING",
  ready: "READY",
  complete: "COMPLETED",
  cancel: "CANCELLED",
} as const;
const managementCommand: Partial<Record<OrderStatus, OrderCommandName>> = {
  PENDING: "confirm",
  CONFIRMED: "process",
  PROCESSING: "ready",
  READY: "complete",
};

/** Checks the current staff action for navigation and order operations. */
export const canUseOrderAction = (actor: OrderActor, action: AuthorizationAction) =>
  actor.isActive && actor.accountType === AccountType.STAFF && actor.actions.has(action);

/** Checks whether the actor may access orders across sellers. */
const canManageOrders = (actor: OrderActor) => canUseOrderAction(actor, "order.manageList");
/** Checks ownership independently of the current action grant. */
const ownsOrder = (actor: OrderActor, order: OrderRecord) => actor.id === order.creatorId;

/** Allows edits only by the seller who owns a draft. */
function canEdit(actor: OrderActor, order: OrderRecord) {
  return (
    canUseOrderAction(actor, "order.edit") && ownsOrder(actor, order) && order.status === "DRAFT"
  );
}

/** Derives eligible commands from grants, draft ownership, revision acceptance and status. */
function availableActions(
  actor: OrderActor,
  order: OrderRecord,
  accepted: boolean,
): OrderCommandName[] {
  const actions: OrderCommandName[] = [];
  const manager = canManageOrders(actor);
  if (ownsOrder(actor, order) && order.status === "DRAFT")
    actions.push(accepted ? "submit" : "accept");
  const next = managementCommand[order.status];
  if ((manager || ownsOrder(actor, order)) && next) actions.push(next);
  if (
    order.status !== "COMPLETED" &&
    order.status !== "CANCELLED" &&
    (manager ||
      (ownsOrder(actor, order) && (order.status === "DRAFT" || order.status === "PENDING")))
  ) {
    actions.push("cancel");
  }
  return actions.filter((action) => canUseOrderAction(actor, `order.${action}`));
}

/** Maps schema rejection to the order error contract with the first failing field path. */
function validate<T>(schema: ZodType<T>, input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new OrderError("INVALID_INPUT", parsed.error.issues[0]?.path.join("."));
  return parsed.data;
}

/** Requires a current action grant before running a protected order operation. */
function requireAction(actor: OrderActor, action: AuthorizationAction) {
  if (!canUseOrderAction(actor, action)) throw new OrderError("FORBIDDEN");
}

/** Finds the saved header, lines and acceptance for the exact current revision. */
function requireCurrentRevision(tx: IOrderTransactionRepository, order: OrderRecord) {
  const matches = (item: { orderId: string; revision: number }) =>
    item.orderId === order.id && item.revision === order.revision;
  const revision = tx.state.revisions.find(matches);
  const items = tx.state.items.filter(matches);
  if (!revision || items.length === 0) throw new Error("The saved order revision is incomplete.");
  return { revision, items, acceptance: tx.state.acceptances.find(matches) };
}

/** Appends immutable customer, policy and pricing snapshots while updating the draft's current totals. */
function saveRevision(
  tx: IOrderTransactionRepository,
  order: OrderRecord,
  input: OrderDraftInput,
  quote: OrderQuote,
  at: string,
) {
  const customer = requireOrderCustomer(tx.catalog, input.customerId);
  order.customer = {
    id: customer.id,
    code: customer.code,
    name: customer.name,
    priceList: customer.priceList,
  };
  order.total = quote.totals.total;
  order.updatedAt = at;
  tx.state.revisions.push({
    orderId: order.id,
    revision: order.revision,
    customer: order.customer,
    createdAt: at,
    notes: input.notes,
    orderDiscount: input.orderDiscount,
    useCustomerOffer: input.useCustomerOffer,
    customerOfferBps: input.useCustomerOffer ? customer.offerBps : 0,
    policy: tx.catalog.policy,
    totals: quote.totals,
  });
  tx.state.items.push(
    ...quote.lines.map((line) => ({ ...line, orderId: order.id, revision: order.revision })),
  );
}

/** Appends an actor and revision audit entry to the current transaction. */
function audit(
  tx: IOrderTransactionRepository,
  order: OrderRecord,
  actor: OrderActor,
  action: string,
  at: string,
) {
  tx.state.audit.push({
    orderId: order.id,
    action,
    actorId: actor.id,
    at,
    revision: order.revision,
  });
}

/** Records the previous and next statuses together with the actor and note. */
function logTransition(
  tx: IOrderTransactionRepository,
  order: OrderRecord,
  actor: OrderActor,
  previous: OrderStatus | null,
  note: string,
  at: string,
) {
  tx.state.history.push({
    orderId: order.id,
    previous,
    next: order.status,
    actorId: actor.id,
    actorName: actor.name,
    note,
    at,
  });
}

/** Appends an invoice snapshot and rejects a duplicate kind for the same order. */
function saveInvoice(
  tx: IOrderTransactionRepository,
  order: OrderRecord,
  kind: OrderInvoice["kind"],
  revision: OrderRevision,
  items: OrderInvoice["items"],
  totals: OrderInvoice["totals"],
  at: string,
  finalOffer?: OrderInvoice["finalOffer"],
) {
  if (
    tx.hasInvoice?.(kind) ||
    tx.state.invoices.some((invoice) => invoice.orderId === order.id && invoice.kind === kind)
  ) {
    throw new OrderError("CONFLICT");
  }
  tx.state.invoices.push({
    kind,
    orderId: order.id,
    orderNumber: order.number,
    number: revision.policy.invoicePrefix + "-" + order.number,
    at,
    revision,
    items,
    totals,
    finalOffer,
  });
}

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
/**
 * Enforces order ownership and workflow rules across seller drafts and staff fulfillment.
 * @serviceId seller-orders
 */
export class OrderService {
  constructor(
    private readonly readers: (ownerId: number | null) => IOrderReadRepository,
    private readonly catalog: IOrderCatalogRepository,
    private readonly unitOfWork: IOrderUnitOfWork,
    private readonly pricing: OrderPricingService,
    private readonly now: () => string,
  ) {}

  /** Returns dashboard totals from the current actor's order scope. */
  dashboard(actor: OrderActor) {
    requireAction(actor, "order.dashboard");
    return this.readers(actor.id).dashboard();
  }

  /** Lists seller-owned orders or all orders under an explicitly authorized management scope. */
  list(actor: OrderActor, scope: OrderScope, query: OrderQuery) {
    if (scope === "admin") {
      requireAction(actor, "order.manageList");
      return this.readers(null).findMany(query);
    }
    requireAction(actor, "order.list");
    return this.readers(actor.id).findMany(query);
  }

  /** Returns cross-seller and customer filter choices for an authorized manager. */
  filterOptions(actor: OrderActor) {
    requireAction(actor, "order.filterOptions");
    return this.readers(null).filterOptions();
  }

  /**
   * Loads the visible order and computes actions from its current revision.
   * @throws OrderError when the actor lacks order permissions or the order falls outside their visibility.
   */
  async detail(actor: OrderActor, id: string) {
    requireAction(actor, "order.detail");
    const detail = await this.readers(canManageOrders(actor) ? null : actor.id).getDetail(id);
    if (!detail) throw new OrderError("NOT_FOUND");
    return {
      ...detail,
      invoice: canUseOrderAction(actor, "order.invoice") ? detail.invoice : null,
      actions: availableActions(actor, detail.order, !!detail.acceptance),
      canEdit: canEdit(actor, detail.order) && canUseOrderAction(actor, "order.editorOptions"),
    };
  }

  /** Returns a final invoice only with its own grant and the actor's order ownership scope. */
  async invoice(actor: OrderActor, id: string) {
    requireAction(actor, "order.invoice");
    const detail = await this.readers(canManageOrders(actor) ? null : actor.id).getDetail(id);
    if (detail?.order.status !== "COMPLETED" || detail.invoice?.kind !== "final") {
      throw new OrderError("NOT_FOUND");
    }
    return detail.invoice;
  }

  /** Lists active customer choices for an authorized seller. */
  customers(actor: OrderActor, query: CustomerQuery) {
    requireAction(actor, "order.editorOptions");
    return this.catalog.findCustomers(query);
  }

  /** Lists active products priced for the selected customer and stock scoped to the seller. */
  products(actor: OrderActor, customerId: number, query: ProductQuery) {
    requireAction(actor, "order.editorOptions");
    return this.catalog.findProducts(customerId, actor.id, query);
  }

  /** Lists usable category and customer-group filters for an authorized seller. */
  async editorFilters(actor: OrderActor) {
    requireAction(actor, "order.editorOptions");
    const [categories, groups] = await Promise.all([
      this.catalog.categories(),
      this.catalog.customerGroups(),
    ]);
    return { categories, groups };
  }

  /** Hydrates existing editor choices only after verifying that the actor owns the editable draft. */
  async editorSelection(actor: OrderActor, id: string) {
    requireAction(actor, "order.edit");
    const detail = await this.detail(actor, id);
    if (!detail.canEdit) throw new OrderError("FORBIDDEN");
    const customer = await this.catalog.getCustomer(detail.order.customer.id);
    const products = customer
      ? await this.catalog.getProducts(
          customer.id,
          actor.id,
          detail.items.map((item) => item.variantId),
        )
      : [];
    return { detail, customer, products };
  }

  /**
   * Validates draft input and prices it against current allocations without writing an order.
   * @param actor - Active seller requesting a quote.
   * @param body - Untrusted customer, line and discount fields.
   * @returns A quote with current shortage information.
   */
  async quote(actor: OrderActor, body: unknown) {
    requireAction(actor, "order.quote");
    const input = validate(orderDraftSchema, body);
    const { catalog, allocations } = await this.catalog.readPricingContext();
    return this.pricing.quote(catalog, allocations, actor.id, input, this.now());
  }

  /**
   * Creates an owned draft, initial revision, history and audit records atomically.
   * @param actor - Active seller who will own the draft.
   * @param body - Untrusted draft payload, validated before opening the transaction.
   * @returns The persisted draft header.
   */
  create(actor: OrderActor, body: unknown) {
    requireAction(actor, "order.create");
    const input = validate(orderDraftSchema, body);
    const id = crypto.randomUUID();
    return this.unitOfWork.execute(
      async (tx) => {
        const at = this.now();
        const quote = this.pricing.quote(tx.catalog, tx.state.allocations, actor.id, input, at);
        const customer = requireOrderCustomer(tx.catalog, input.customerId);
        const order: OrderRecord = {
          id,
          number:
            tx.catalog.policy.orderPrefix +
            "-" +
            String(tx.nextOrderSequence?.() ?? tx.state.orders.length + 1).padStart(6, "0"),
          creatorId: actor.id,
          creatorName: actor.name,
          status: "DRAFT",
          revision: 1,
          total: quote.totals.total,
          customer: {
            id: customer.id,
            code: customer.code,
            name: customer.name,
            priceList: customer.priceList,
          },
          createdAt: at,
          updatedAt: at,
        };
        saveRevision(tx, order, input, quote, at);
        tx.state.orders.push(order);
        logTransition(tx, order, actor, null, "", at);
        audit(tx, order, actor, "order.create", at);
        return order;
      },
      { actor, kind: "create", orderId: id },
    );
  }

  /**
   * Appends a new priced revision to the actor's draft without reusing the previous acceptance.
   * @throws OrderError for a missing or hidden draft, stale revision, changed status or invalid input.
   */
  edit(actor: OrderActor, id: string, body: unknown) {
    requireAction(actor, "order.edit");
    const input = validate(orderEditSchema, body);
    return this.unitOfWork.execute(
      async (tx) => {
        const order = tx.findOrder(id);
        if (!order || !ownsOrder(actor, order)) throw new OrderError("NOT_FOUND");
        if (!canEdit(actor, order) || order.revision !== input.revision)
          throw new OrderError("CONFLICT");
        const at = this.now();
        const quote = this.pricing.quote(
          tx.catalog,
          tx.state.allocations,
          order.creatorId,
          input.draft,
          at,
        );
        order.revision++;
        saveRevision(tx, order, input.draft, quote, at);
        audit(tx, order, actor, "order.edit", at);
        return order;
      },
      { actor, kind: "edit", orderId: id },
    );
  }

  /**
   * Applies a command to the current revision within a single order and inventory transaction.
   * @param actor - Active seller or manager authorized for the requested transition.
   * @param id - Order identifier from the route.
   * @param body - Untrusted command containing the expected revision and action fields.
   * @returns The saved order and, for confirmation, the current shortage details.
   * @throws OrderError when ownership, authorization, acceptance, revision, status or stock rules fail.
   */
  command(actor: OrderActor, id: string, body: unknown): Promise<OrderCommandResult> {
    const command = validate(orderCommandSchema, body);
    if (!canUseOrderAction(actor, `order.${command.action}`))
      return Promise.reject(new OrderError("FORBIDDEN"));
    return this.unitOfWork.execute(
      async (tx) => {
        const order = tx.findOrder(id);
        if (!order || (!ownsOrder(actor, order) && !canManageOrders(actor)))
          throw new OrderError("NOT_FOUND");
        if (
          (command.action === "accept" || command.action === "submit") &&
          !ownsOrder(actor, order)
        ) {
          throw new OrderError("FORBIDDEN");
        }
        if (order.revision !== command.revision) throw new OrderError("CONFLICT");
        const current = requireCurrentRevision(tx, order);
        if (command.action === "submit" && order.status === "DRAFT" && !current.acceptance) {
          throw new OrderError("ACCEPTANCE_REQUIRED");
        }
        if (!availableActions(actor, order, !!current.acceptance).includes(command.action)) {
          throw new OrderError("CONFLICT");
        }
        const at = this.now();
        const warnings = this.applyCommand(tx, order, current, actor, command, at);
        order.updatedAt = at;
        audit(tx, order, actor, "order." + command.action, at);
        return warnings ? { ...order, confirmationStockWarnings: warnings } : order;
      },
      { actor, kind: "command", orderId: id },
    );
  }

  /** Records acceptance or a transition. Confirmation reports shortages and snapshots the invoice. Completion deducts FIFO stock in the same transaction. */
  private applyCommand(
    tx: IOrderTransactionRepository,
    order: OrderRecord,
    current: ReturnType<typeof requireCurrentRevision>,
    actor: OrderActor,
    command: OrderCommand,
    at: string,
  ): OrderConfirmationStockWarning[] | undefined {
    if (command.action === "accept") {
      tx.state.acceptances.push({
        orderId: order.id,
        revision: order.revision,
        actorId: actor.id,
        actorName: actor.name,
        at,
        note: command.note,
      });
      return;
    }

    let warnings: OrderConfirmationStockWarning[] | undefined;
    if (command.action === "confirm" || command.action === "complete") {
      if (!current.acceptance) throw new OrderError("ACCEPTANCE_REQUIRED");
      this.pricing.validateSavedLines(tx.catalog, current.items);

      if (command.action === "confirm") {
        const linesByVariant = new Map(current.items.map((line) => [line.variantId, line]));
        warnings = orderShortages(
          tx.catalog,
          tx.state.allocations,
          order.creatorId,
          current.items,
          at,
        ).map((shortage) => {
          const line = linesByVariant.get(shortage.variantId);
          if (!line) throw new Error("Missing order line for confirmation stock warning.");
          return {
            ...shortage,
            productName: line.productName,
            variantName: line.variantName,
            shortfallMilli: String(
              BigInt(shortage.requiredMilli) - BigInt(shortage.availableMilli),
            ),
          };
        });
        saveInvoice(
          tx,
          order,
          "confirmed",
          current.revision,
          current.items,
          current.revision.totals,
          at,
        );
      } else {
        const { orderDiscount, customerOfferBps, policy } = current.revision;
        const totals = this.pricing.totals(
          current.items,
          orderDiscount,
          customerOfferBps,
          policy,
          command.finalOffer,
        );
        deductFifo(tx.catalog, tx.state, order.creatorId, order.id, current.items, at);
        saveInvoice(
          tx,
          order,
          "final",
          current.revision,
          current.items,
          totals,
          at,
          command.finalOffer,
        );
        order.total = totals.total;
      }
    }

    const previous = order.status;
    order.status = nextStatus[command.action];
    logTransition(tx, order, actor, previous, command.note, at);
    return warnings;
  }
}
