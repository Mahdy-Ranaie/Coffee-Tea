import type {
  CustomerQuery,
  OrderActor,
  OrderCommand,
  OrderCommandName,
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
} from "@/application/interfaces/order-repository";
import type { IUnitOfWork } from "@/application/interfaces/unit-of-work";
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

export const canSell = (actor: OrderActor) => actor.roles.includes("Seller");
export const canManageOrders = (actor: OrderActor) =>
  actor.isSuperAdmin || actor.roles.includes("Admin");
const ownsOrder = (actor: OrderActor, order: OrderRecord) =>
  canSell(actor) && actor.id === order.creatorId;

function canEdit(actor: OrderActor, order: OrderRecord) {
  return ownsOrder(actor, order) && order.status === "DRAFT";
}

function availableActions(
  actor: OrderActor,
  order: OrderRecord,
  accepted: boolean,
): OrderCommandName[] {
  const actions: OrderCommandName[] = [];
  const manager = canManageOrders(actor);
  if (canEdit(actor, order)) actions.push(accepted ? "submit" : "accept");
  const next = managementCommand[order.status];
  if (manager && next) actions.push(next);
  if (
    order.status !== "COMPLETED" &&
    order.status !== "CANCELLED" &&
    (manager ||
      (ownsOrder(actor, order) && (order.status === "DRAFT" || order.status === "PENDING")))
  ) {
    actions.push("cancel");
  }
  return actions;
}

function validate<T>(schema: ZodType<T>, input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new OrderError("INVALID_INPUT", parsed.error.issues[0]?.path.join("."));
  return parsed.data;
}

function requireSeller(actor: OrderActor) {
  if (!canSell(actor)) throw new OrderError("FORBIDDEN");
}

function requireCurrentRevision(tx: IOrderTransactionRepository, order: OrderRecord) {
  const matches = (item: { orderId: string; revision: number }) =>
    item.orderId === order.id && item.revision === order.revision;
  const revision = tx.state.revisions.find(matches);
  const items = tx.state.items.filter(matches);
  if (!revision || items.length === 0) throw new Error("The saved order revision is incomplete.");
  return { revision, items, acceptance: tx.state.acceptances.find(matches) };
}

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
  if (tx.state.invoices.some((invoice) => invoice.orderId === order.id && invoice.kind === kind)) {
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
export class OrderService {
  constructor(
    private readonly readers: (ownerId: number | null) => IOrderReadRepository,
    private readonly catalog: IOrderCatalogRepository,
    private readonly unitOfWork: IUnitOfWork<IOrderTransactionRepository>,
    private readonly pricing: OrderPricingService,
    private readonly now: () => string,
  ) {}

  dashboard(actor: OrderActor) {
    if (!canSell(actor) && !canManageOrders(actor)) throw new OrderError("FORBIDDEN");
    return this.readers(actor.id).dashboard();
  }

  list(actor: OrderActor, scope: OrderScope, query: OrderQuery) {
    if (scope === "admin") {
      if (!canManageOrders(actor)) throw new OrderError("FORBIDDEN");
      return this.readers(null).findMany(query);
    }
    requireSeller(actor);
    return this.readers(actor.id).findMany(query);
  }

  filterOptions(actor: OrderActor) {
    if (!canManageOrders(actor)) throw new OrderError("FORBIDDEN");
    return this.readers(null).filterOptions();
  }

  async detail(actor: OrderActor, id: string) {
    if (!canSell(actor) && !canManageOrders(actor)) throw new OrderError("FORBIDDEN");
    const detail = await this.readers(canManageOrders(actor) ? null : actor.id).getDetail(id);
    if (!detail) throw new OrderError("NOT_FOUND");
    return {
      ...detail,
      actions: availableActions(actor, detail.order, !!detail.acceptance),
      canEdit: canEdit(actor, detail.order),
    };
  }

  customers(actor: OrderActor, query: CustomerQuery) {
    requireSeller(actor);
    return this.catalog.findCustomers(query);
  }

  products(actor: OrderActor, customerId: number, query: ProductQuery) {
    requireSeller(actor);
    return this.catalog.findProducts(customerId, actor.id, query);
  }

  async editorFilters(actor: OrderActor) {
    requireSeller(actor);
    const [categories, groups] = await Promise.all([
      this.catalog.categories(),
      this.catalog.customerGroups(),
    ]);
    return { categories, groups };
  }

  async editorSelection(actor: OrderActor, id: string) {
    requireSeller(actor);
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

  async quote(actor: OrderActor, body: unknown) {
    requireSeller(actor);
    const input = validate(orderDraftSchema, body);
    const { catalog, allocations } = await this.catalog.readPricingContext();
    return this.pricing.quote(catalog, allocations, actor.id, input, this.now());
  }

  create(actor: OrderActor, body: unknown) {
    requireSeller(actor);
    const input = validate(orderDraftSchema, body);
    const id = crypto.randomUUID();
    return this.unitOfWork.execute(async (tx) => {
      const at = this.now();
      const quote = this.pricing.quote(tx.catalog, tx.state.allocations, actor.id, input, at);
      const customer = requireOrderCustomer(tx.catalog, input.customerId);
      const order: OrderRecord = {
        id,
        number:
          tx.catalog.policy.orderPrefix + "-" + String(tx.state.orders.length + 1).padStart(6, "0"),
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
    });
  }

  edit(actor: OrderActor, id: string, body: unknown) {
    requireSeller(actor);
    const input = validate(orderEditSchema, body);
    return this.unitOfWork.execute(async (tx) => {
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
    });
  }

  command(actor: OrderActor, id: string, body: unknown) {
    if (!canSell(actor) && !canManageOrders(actor)) throw new OrderError("FORBIDDEN");
    const command = validate(orderCommandSchema, body);
    return this.unitOfWork.execute(async (tx) => {
      const order = tx.findOrder(id);
      if (!order || (!ownsOrder(actor, order) && !canManageOrders(actor)))
        throw new OrderError("NOT_FOUND");
      if (
        (command.action === "accept" || command.action === "submit") &&
        !ownsOrder(actor, order)
      ) {
        throw new OrderError("FORBIDDEN");
      }
      if (
        ["confirm", "process", "ready", "complete"].includes(command.action) &&
        !canManageOrders(actor)
      ) {
        throw new OrderError("FORBIDDEN");
      }
      if (order.revision !== command.revision) throw new OrderError("CONFLICT");
      const current = requireCurrentRevision(tx, order);
      if (command.action === "submit" && canEdit(actor, order) && !current.acceptance) {
        throw new OrderError("ACCEPTANCE_REQUIRED");
      }
      if (!availableActions(actor, order, !!current.acceptance).includes(command.action)) {
        throw new OrderError("CONFLICT");
      }
      const at = this.now();
      this.applyCommand(tx, order, current, actor, command, at);
      order.updatedAt = at;
      audit(tx, order, actor, "order." + command.action, at);
      return order;
    });
  }

  private applyCommand(
    tx: IOrderTransactionRepository,
    order: OrderRecord,
    current: ReturnType<typeof requireCurrentRevision>,
    actor: OrderActor,
    command: OrderCommand,
    at: string,
  ) {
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

    if (command.action === "confirm" || command.action === "complete") {
      if (!current.acceptance) throw new OrderError("ACCEPTANCE_REQUIRED");
      this.pricing.validateSavedLines(tx.catalog, current.items);

      if (command.action === "confirm") {
        if (
          orderShortages(tx.catalog, tx.state.allocations, order.creatorId, current.items, at)
            .length
        ) {
          throw new OrderError("SHORT_STOCK");
        }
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
  }
}
