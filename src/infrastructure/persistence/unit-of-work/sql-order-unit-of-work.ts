import "server-only";

import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  IOrderTransactionRepository,
  IOrderUnitOfWork,
  OrderState,
  OrderWorkScope,
} from "@/application/interfaces/order-repository";
import { AuthorizationDirectory } from "@/application/services/authorization-directory";
import {
  AuthorizationService,
  isAuthorizationError,
} from "@/application/services/authorization-service";
import { OrderError } from "@/domain/errors/order-error";
import { SqlServerAccountTypeRepository } from "../repositories/sql-server/account-type-repository";
import { SqlServerAuthorizationReader } from "../repositories/sql-server/authorization-reader";
import { persistOrderAllocations } from "../repositories/sql-server/order-allocations";
import { persistSqlOrderCommand } from "../repositories/sql-server/order-command-writes";
import {
  editSqlOrderDraft,
  insertSqlOrderDraft,
} from "../repositories/sql-server/order-draft-writes";
import { readSqlOrderPricingContext } from "../repositories/sql-server/order-pricing-context";
import { readSqlOrderSnapshot } from "../repositories/sql-server/order-snapshots";

/** Acquires the ADR-26 authorization boundary before account, order or allocation reads. */
async function lockAuthorization(transaction: Prisma.TransactionClient) {
  const [lock] = await transaction.$queryRaw<{ result: number }[]>`
    DECLARE @result int;
    EXEC @result = sys.sp_getapplock @Resource = N'ProductFlow.Authorization.v1',
      @LockMode = N'Shared', @LockOwner = N'Transaction', @LockTimeout = 4000,
      @DbPrincipal = N'public';
    SELECT @result AS result;
  `;
  if (!lock || lock.result < 0) throw new OrderError("CONFLICT");
}

/** Serializes assignment of the existing sequential order number across creators. */
async function lockOrderNumber(transaction: Prisma.TransactionClient) {
  const [lock] = await transaction.$queryRaw<{ result: number }[]>`
    DECLARE @result int;
    EXEC @result = sys.sp_getapplock @Resource = N'ProductFlow.OrderNumber.v1',
      @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 4000,
      @DbPrincipal = N'public';
    SELECT @result AS result;
  `;
  if (!lock || lock.result < 0) throw new OrderError("CONFLICT");
}

/**
 * Runs the existing order workflow against SQL Server. Every write and its audit
 * share the same serializable transaction and database authorization gate.
 */
export class SqlOrderUnitOfWork implements IOrderUnitOfWork {
  private readonly authorization: SqlServerAuthorizationReader;

  /** Receives the verified restricted runtime pool. */
  constructor(private readonly client: PrismaClient) {
    this.authorization = new SqlServerAuthorizationReader(client, new Set());
  }

  /** @inheritDoc */
  execute<T>(
    work: (repositories: IOrderTransactionRepository) => Promise<T>,
    scope: OrderWorkScope,
  ): Promise<T> {
    return this.client
      .$transaction((transaction) => this.executeOnTransaction(transaction, work, scope), {
        isolationLevel: "Serializable",
        timeout: 10000,
      })
      .catch((error: unknown) => {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "P2034"
        ) {
          throw new OrderError("CONFLICT");
        }
        throw error;
      });
  }

  /** Runs the order scope within an existing caller-owned serializable transaction. */
  async executeOnTransaction<T>(
    transaction: Prisma.TransactionClient,
    work: (repositories: IOrderTransactionRepository) => Promise<T>,
    scope: OrderWorkScope,
  ): Promise<T> {
    await lockAuthorization(transaction);
    await this.requireCurrentActor(transaction, scope);
    if (scope.kind === "create") await lockOrderNumber(transaction);
    const { catalog, allocations } = await readSqlOrderPricingContext(transaction);
    const owner = scope.actor.actions.has("order.manageList") ? null : scope.actor.id;
    const snapshot =
      scope.kind === "create"
        ? null
        : await readSqlOrderSnapshot(transaction, scope.orderId, owner);
    if (!snapshot && scope.kind !== "create") throw new OrderError("NOT_FOUND");
    const sequence = scope.kind === "create" ? (await transaction.order.count()) + 1 : 0;
    const previousStatus = snapshot?.order.status;
    const state: OrderState = {
      orders: snapshot ? [snapshot.order] : [],
      revisions: snapshot ? [snapshot.revision] : [],
      items: snapshot?.items ?? [],
      acceptances: snapshot?.acceptance ? [snapshot.acceptance] : [],
      allocations,
      history: [],
      audit: [],
      invoices: [],
      movements: [],
    };
    const result = await work({
      catalog,
      state,
      findOrder: (id) => state.orders.find((order) => order.id === id),
      nextOrderSequence: () => sequence,
      hasInvoice: (kind) => snapshot?.invoiceKinds.includes(kind) ?? false,
    });
    const [order] = state.orders;
    const [audit] = state.audit;
    if (!order || order.id !== scope.orderId || !audit)
      throw new Error("Missing SQL order workflow effects.");
    const revision = state.revisions.find((row) => row.revision === order.revision);
    if (!revision) throw new Error("Missing SQL order revision effects.");
    const items = state.items.filter((item) => item.revision === order.revision);
    const transition = state.history[0];
    if (!snapshot) {
      if (!transition) throw new Error("Missing initial SQL order transition.");
      await insertSqlOrderDraft(transaction, { order, revision, items, audit, transition });
    } else if (scope.kind === "edit") {
      await editSqlOrderDraft(transaction, snapshot.internalId, snapshot.version, {
        order,
        revision,
        items,
        audit,
      });
    } else {
      if (!previousStatus) throw new Error("Missing original SQL order status.");
      if (state.movements.length) {
        await persistOrderAllocations(transaction, catalog, {
          orderId: snapshot.internalId,
          sellerId: order.creatorId,
          items,
          occurredAt: new Date(audit.at),
        });
      }
      await persistSqlOrderCommand(transaction, {
        order,
        expectedVersion: snapshot.version,
        previousStatus,
        audit,
        transition,
        acceptance: snapshot.acceptance ? undefined : state.acceptances[0],
        invoice: state.invoices[0],
      });
    }
    return result;
  }

  /** Resolves current SQL grants under the same lock as the order write. */
  private async requireCurrentActor(
    transaction: Prisma.TransactionClient,
    { actor }: OrderWorkScope,
  ) {
    const snapshot = await this.authorization.readOnTransaction(transaction);
    const directory = new AuthorizationDirectory(new SqlServerAccountTypeRepository(transaction));
    const service = new AuthorizationService(this.authorization, directory);
    try {
      const current = await service.resolveAccount(snapshot, actor.id);
      if (
        current.user.accountType !== actor.accountType ||
        !current.user.isActive ||
        [...actor.actions].some((action) => !current.actions.has(action))
      ) {
        throw new OrderError("FORBIDDEN");
      }
    } catch (error) {
      if (isAuthorizationError(error)) throw new OrderError("FORBIDDEN");
      throw error;
    }
  }
}
