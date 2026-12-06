import { describe, expect, it } from "vitest";
import { join } from "node:path";
import type { AuthenticatedIdentity } from "@/application/dto/authentication";
import type { AuthorizationQuery } from "@/application/dto/authorization";
import type { AuthorizationMutation } from "@/application/validation/authorization";
import { AuthorizationAdministration } from "@/application/services/authorization-administration";
import { AuthorizationDirectory } from "@/application/services/authorization-directory";
import { AuthorizationQueries } from "@/application/services/authorization-queries";
import { AuthorizationService } from "@/application/services/authorization-service";
import { authorizationGrid } from "@/infrastructure/persistence/repositories/in-memory/authorization-grid";
import { MemoryAuthorizationRepository } from "@/infrastructure/persistence/repositories/in-memory/authorization-repository";
import { createAuthorizationSeed } from "@/infrastructure/persistence/repositories/in-memory/authorization-seed";
import {
  JsonAccountTypeRepository,
  readAccountDirectory,
} from "@/infrastructure/persistence/repositories/json/account-repositories";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
const root = join(process.cwd(), "data", "mock");
const at = "2026-11-30T12:00:00.000Z";
const metadata = { label: "Workflow tester", description: "" };
const query: AuthorizationQuery = {
  page: 1,
  pageSize: 10,
  search: "",
  filters: {},
  sortBy: "code",
  sortOrder: "asc",
};

it("combines assignment states with scoped search, filters, and compatible account selection", async () => {
  const f = await fixture();
  const identity = f.identity(1);
  const roleId = await f.role("Assignable");
  const role = String(roleId);
  const permissionId = f.permissionId("authorization.audit.view");
  const permissions = (filters: AuthorizationQuery["filters"] = {}) =>
    f.queries.scopedAssignments(identity, "permission-assignments", {
      ...query,
      search: " AuThOrIzAtIoN.AuDiT ",
      filters: { ...filters, role },
    });
  const accounts = (assignment: "assigned" | "unassigned") =>
    f.queries.scopedAssignments(identity, "account-assignments", {
      ...query,
      filters: { role, assignment },
    });
  await expect(
    permissions({ module: "audit", permissionType: "READ", assignment: "unassigned" }),
  ).resolves.toMatchObject({
    total: 1,
    items: [{ id: permissionId, roleId, assigned: false, canChangeAssignment: true }],
  });
  await expect(permissions({ permissionType: "DELETE" })).resolves.toMatchObject({ total: 0 });
  await expect(permissions({ module: "orders" })).resolves.toMatchObject({ total: 0 });
  const compatible = await accounts("unassigned");
  expect(compatible.items.every((item) => item.classification === "STAFF")).toBe(true);
  expect(
    compatible.items.some(({ id, canChangeAssignment }) => id === 6 && canChangeAssignment),
  ).toBe(true);
  expect(compatible.items.every((item) => !("mobile" in item))).toBe(true);
  await f.grant(roleId, "authorization.audit.view");
  await f.run("assignment.userRoleGrant", { userId: 6, roleId });
  await expect(accounts("assigned")).resolves.toMatchObject({
    total: 1,
    items: [{ userId: 6, assigned: true }],
  });
  await expect(permissions()).resolves.toMatchObject({
    total: 1,
    items: [{ id: permissionId, assigned: true }],
  });
  await f.run("assignment.rolePermissionRevoke", { roleId, permissionId });
  await expect(permissions({ assignment: "assigned" })).resolves.toMatchObject({ total: 0 });
  await expect(permissions({ assignment: "unassigned" })).resolves.toMatchObject({ total: 1 });
  await expect(
    f.queries.scopedAssignments(f.identity(6), "permission-assignments", {
      ...query,
      filters: { role },
    }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
});

it("reads exact selected roles and refreshes non-revoked assignment counts with separate grants", async () => {
  const f = await fixture();
  const admin = f.identity(1);
  const roleId = await f.role("RoleDetails");
  const role = String(roleId);
  const permissionId = f.permissionId("authorization.audit.view");
  await expect(f.queries.roleDetails(admin, role)).resolves.toMatchObject({
    role: { id: roleId, code: "RoleDetails", label: "workflow tester" },
    accountCount: 0,
    permissionCount: 0,
  });
  await f.grant(roleId, "authorization.audit.view");
  await f.run("assignment.userRoleGrant", { userId: 6, roleId });
  await expect(f.queries.roleDetails(admin, role)).resolves.toMatchObject({
    accountCount: 1,
    permissionCount: 1,
  });
  await f.run("assignment.rolePermissionRevoke", { roleId, permissionId });
  await f.run("assignment.userRoleRevoke", { userId: 6, roleId });
  await expect(f.queries.roleDetails(admin, role)).resolves.toMatchObject({
    accountCount: 0,
    permissionCount: 0,
  });
  await expect(f.queries.roleDetails(admin, "99999")).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(f.queries.roleDetails(f.identity(6), role)).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  const readerRole = await f.role("RoleDetailsReader");
  await f.grant(readerRole, "roles.view");
  await f.run("assignment.userRoleGrant", { userId: 6, roleId: readerRole });
  await expect(f.queries.roleDetails(f.identity(6), role)).resolves.toMatchObject({
    accountCount: null,
    permissionCount: null,
  });
});

/** Creates an isolated grant store and trusted projections of the existing fixture identities. */
async function fixture() {
  const types = new JsonAccountTypeRepository(root);
  const directory = new AuthorizationDirectory(types);
  const source = await readAccountDirectory(root);
  // Keep the single Super Admin and original grid topology for these isolated policy cases.
  const seed = createAuthorizationSeed(
    source.accounts.filter(({ id }) => id <= 6),
    source.availableRoles,
    at,
  );
  const store = new MemoryAuthorizationRepository(seed);
  const service = new AuthorizationService(store, directory);
  const admin = new AuthorizationAdministration(store, service, directory, () => at);
  const queries = new AuthorizationQueries(store, types, service, authorizationGrid);
  const users = await directory.classify(seed);
  const identity = (id: number): AuthenticatedIdentity => ({
    source: "session",
    user: users.find((user) => user.id === id)!,
  });
  const permissionId = (code: string) => seed.permissions.find((grant) => grant.code === code)!.id;
  const run = (action: AuthorizationMutation, body: unknown, actor = 1) =>
    admin.execute(async () => identity(actor), action, body);
  const role = async (code: string, accountTypeId = 101) =>
    (await run("role.create", { ...metadata, code, accountTypeId })).id;
  const grant = (roleId: number, permission: string, actor = 1) =>
    run(
      "assignment.rolePermissionGrant",
      { roleId, permissionId: permissionId(permission) },
      actor,
    );
  return {
    types,
    directory,
    seed,
    store,
    service,
    admin,
    queries,
    identity,
    permissionId,
    run,
    role,
    grant,
  };
}

describe("dynamic authorization over the transactional development store", () => {
  it("preserves fixture identity, public/customer boundaries and the approved existing Admin-only default", async () => {
    const f = await fixture();
    const seller = await f.service.current(f.identity(2));
    const customer = await f.service.current(f.identity(4));
    expect(seller.actions.has("order.create")).toBe(true);
    expect(seller.actions.has("order.manageList")).toBe(false);
    expect(customer.actions).toEqual(new Set(["customer.dashboard"]));
    await f.run("assignment.userRoleGrant", { userId: 6, roleId: 201 });
    const adminOnly = await f.service.current(f.identity(6));
    expect(adminOnly.actions.has("order.confirm")).toBe(true);
    expect(adminOnly.actions.has("order.create")).toBe(false);
    expect(adminOnly.actions.has("role.create")).toBe(false);
  });

  it("combines live grants across roles and applies deactivation and revocation to the same verified session", async () => {
    const f = await fixture();
    const session = f.identity(6);
    const detail = await f.role("DetailReader");
    const invoice = await f.role("InvoiceReader");
    await f.grant(detail, "orders.view");
    await f.grant(invoice, "orders.invoice.view");
    await f.run("assignment.userRoleGrant", { userId: 6, roleId: detail });
    await f.run("assignment.userRoleGrant", { userId: 6, roleId: invoice });
    const prior = await f.service.current(session);
    expect(prior.actions.has("order.detail")).toBe(true);
    expect(prior.actions.has("order.invoice")).toBe(true);
    expect(prior.actions.has("staff.dashboard")).toBe(true);
    await f.run("assignment.rolePermissionRevoke", {
      roleId: detail,
      permissionId: f.permissionId("orders.view"),
    });
    await expect(f.service.require(session, "order.detail")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(f.service.require(session, "order.invoice")).resolves.toBeDefined();
    await f.run("role.deactivate", { id: invoice });
    const updated = await f.service.current(session);
    expect(updated.actions.has("order.detail")).toBe(false);
    expect(updated.actions.has("order.invoice")).toBe(false);
    expect(updated.actions.has("staff.dashboard")).toBe(true);
    expect((await f.store.read()).userRoles).toContainEqual(
      expect.objectContaining({ roleId: invoice, userId: 6 }),
    );
  });

  it("preserves stable codes, classifies compatible grants and deactivates only unreferenced permissions", async () => {
    const f = await fixture();
    const roleId = await f.role("CounterClerk");
    const permission = await f.run("permission.create", { ...metadata, code: "work.review" });
    await f.run("permission.update", {
      id: permission.id,
      label: "Review",
      description: "Updated",
    });
    await expect(
      f.run("permission.update", { id: permission.id, ...metadata, code: "work.other" }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(
      f.run("role.create", { ...metadata, code: "counterclerk", accountTypeId: 101 }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(f.run("assignment.userRoleGrant", { userId: 4, roleId })).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    await expect(f.grant(203, "orders.complete")).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(
      f.run("permission.deactivate", { id: f.permissionId("orders.view") }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await f.run("permission.deactivate", { id: permission.id });
    expect((await f.store.read()).permissions.find(({ id }) => id === permission.id)).toMatchObject(
      {
        code: "work.review",
        label: "review",
        description: "updated",
        isActive: false,
      },
    );
  });

  it("restricts delegated grants, prevents self-escalation and audits rejected attempts", async () => {
    const f = await fixture();
    const delegated = await f.role("DelegatedClerk");
    const target = await f.role("ScopedReader");
    for (const code of ["roles.assign", "permissions.assign", "roles.update", "orders.view"])
      await f.grant(delegated, code);
    await f.run("assignment.userRoleGrant", { userId: 2, roleId: delegated });
    await expect(f.grant(target, "orders.complete", 2)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(f.grant(target, "roles.assign", 2)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(f.grant(delegated, "orders.viewOwn", 2)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(f.run("role.update", { id: delegated, ...metadata }, 2)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await f.grant(target, "orders.view", 2);
    await expect(
      f.run("assignment.userRoleGrant", { userId: 2, roleId: target }, 2),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await f.run("assignment.userRoleGrant", { userId: 6, roleId: target }, 2);
    const current = await f.service.current(f.identity(6));
    expect(current.actions.has("order.detail")).toBe(true);
    expect(current.actions.has("order.complete")).toBe(false);
    const audit = (await f.store.read()).audit;
    expect(audit.filter(({ outcome }) => outcome === "rejected")).toHaveLength(5);
    expect(audit.at(-1)).toMatchObject({
      actorId: 2,
      action: "assignment.userRoleGrant",
      outcome: "applied",
      after: { userId: 6, roleId: target },
    });
    expect(JSON.stringify(audit)).not.toContain(f.identity(2).user.mobile);
  });

  it("serializes conflicting assignments and retains one current link with both audit outcomes", async () => {
    const f = await fixture();
    const roleId = await f.role("Dispatch");
    const input = { userId: 6, roleId };
    const results = await Promise.allSettled([
      f.run("assignment.userRoleGrant", input),
      f.run("assignment.userRoleGrant", input),
    ]);
    expect(results.map(({ status }) => status)).toEqual(["fulfilled", "rejected"]);
    expect(results[1]).toMatchObject({ reason: { code: "CONFLICT" } });
    const assigned = (await f.store.read()).userRoles.filter(
      (link) => link.userId === 6 && link.roleId === roleId,
    );
    expect(assigned).toHaveLength(1);
    await f.run("assignment.userRoleRevoke", input);
    await f.run("assignment.userRoleGrant", input);
    const current = (await f.store.read()).userRoles.find(({ id }) => id === assigned[0].id);
    expect(current?.revokedAt).toBeNull();
  });

  it("protects the active staff flag against ordinary and concurrent lockout attempts", async () => {
    const f = await fixture();
    await expect(
      f.run("account.superAdminUpdate", { userId: 2, value: true }, 2),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      f.run("account.superAdminUpdate", { userId: 4, value: true }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(
      f.run("account.superAdminUpdate", { userId: 1, value: false }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await f.run("account.superAdminUpdate", { userId: 2, value: true });
    const results = await Promise.allSettled([
      f.run("account.superAdminUpdate", { userId: 1, value: false }, 1),
      f.run("account.superAdminUpdate", { userId: 2, value: false }, 2),
    ]);
    expect(results.map(({ status }) => status)).toEqual(["fulfilled", "rejected"]);
    expect(
      (await f.store.read()).accounts
        .filter(({ isSuperAdmin }) => isSuperAdmin)
        .map(({ id }) => id),
    ).toEqual([2]);
    expect((await f.service.current(f.identity(1))).actions.has("account.superAdminUpdate")).toBe(
      false,
    );
  });

  it("checks each grid before querying and exposes safe bounded projections only", async () => {
    const f = await fixture();
    await expect(f.queries.list(f.identity(2), "audit", query)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    const view = await f.queries.list(f.identity(1), "accounts", {
      ...query,
      filters: { classification: "CUSTOMER" },
    });
    expect(view.total).toBe(2);
    expect(view.items.map(({ id }) => id)).toEqual([4, 5]);
    expect(JSON.stringify(view)).not.toContain("mobile");
    const mappings = await f.queries.list(f.identity(1), "actions", { ...query, search: "order." });
    expect(mappings.total).toBeGreaterThan(10);
    expect(mappings.items).toHaveLength(10);
  });

  it("keeps the business write authorization snapshot stable until the transaction ends", async () => {
    const f = await fixture();
    let start!: () => void;
    let finish!: () => void;
    const started = new Promise<void>((resolve) => {
      start = resolve;
    });
    const finishWork = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const work = f.store.withStableRead(async () => {
      await f.service.require(f.identity(2), "order.detail");
      start();
      await finishWork;
      await f.service.require(f.identity(2), "order.detail");
    });
    await started;
    const revoke = f.run("assignment.userRoleRevoke", { userId: 2, roleId: 202 });
    finish();
    await Promise.all([work, revoke]);
    await expect(f.service.require(f.identity(2), "order.detail")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});
