import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AuthorizationSnapshot } from "@/application/interfaces/authorization-repository";
import type { AuthorizationAction } from "@/application/services/authorization-actions";
import { AuthorizationDelegation } from "@/application/services/authorization-delegation";
import { activeRoleIds } from "@/application/services/authorization-directory";
import {
  effectiveGrants,
  type AuthorizationContext,
} from "@/application/services/authorization-service";
import {
  navigationCatalog,
  navigationRestEndpoints,
  prepareNavigationMaterialization,
  validateNavigationEndpoints,
} from "@/application/services/navigation-catalog";
import {
  resolveRoleNavigation,
  type NavigationCandidate,
} from "@/application/services/role-navigation";
import { authorizationMutationSchemas } from "@/application/validation/authorization";
import { RoleNavigation } from "@/components/layouts/role-navigation";
import {
  AccountStatus,
  AccountType,
  superAdminNavigationRoleCode,
} from "@/domain/entities/account";
import { roleNavigationEnabled } from "@/server/authorization/role-navigation";

// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
function candidate(code: string, id: number, parentId: number | null = null): NavigationCandidate {
  const { area, kind, route, action } = navigationCatalog[code];
  return {
    id,
    code,
    area,
    kind,
    parentId,
    routeKey: route === null ? null : code,
    action,
    sortOrder: 1,
  };
}

describe("role-derived navigation", () => {
  const actions = new Set<AuthorizationAction>(["role.list", "permission.list"]);
  const group = candidate("staff.settings", 1);
  const roles = candidate("staff.settings.roles", 2, 1);
  const permissions = candidate("staff.settings.permissions", 3, 1);

  it("merges the same submenu across roles with stable sibling order", () => {
    expect(
      resolveRoleNavigation([permissions, roles, group, { ...roles }], "staff", actions),
    ).toEqual([
      {
        code: group.code,
        href: null,
        children: [
          { code: roles.code, href: "/staff/settings/roles", children: [] },
          { code: permissions.code, href: "/staff/settings/permissions", children: [] },
        ],
      },
    ]);
  });

  it("prunes empty groups, filters independent actions, and does not infer a role assignment", () => {
    expect(resolveRoleNavigation([group, roles], "staff", new Set())).toEqual([]);
    expect(resolveRoleNavigation([group], "staff", actions)).toEqual([]);
    expect(resolveRoleNavigation([roles], "staff", actions)).toEqual([]);
  });

  it("excludes cross-area links, invalid parents, unregistered destinations and contextual actions", () => {
    const assisted = candidate("staff.accounts.activateAssisted", 4);
    const customer = candidate("customer.profile", 5);
    expect(
      resolveRoleNavigation(
        [
          { ...group, parentId: roles.id },
          roles,
          { ...permissions, routeKey: "unknown" },
          assisted,
          customer,
        ],
        "staff",
        new Set([...actions, "account.authorizeAssistedActivation", "customer.dashboard"]),
      ),
    ).toEqual([]);
  });

  it("rejects duplicated codes with different persisted identities", () => {
    expect(resolveRoleNavigation([group, roles, { ...roles, id: 8 }], "staff", actions)).toEqual(
      [],
    );
  });
});

describe("protected navigation cutover", () => {
  const migration = readFileSync(
    "docs/migrations/drafts/0026_nav_protected_catalog_primary.sql",
    "utf8",
  ).replaceAll("\r\n", "\n");

  it("uses a primary-only deployment gate before the persisted navigation reader", () => {
    try {
      vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "ProductFlow_Dev_ADR26_Isolated");
      vi.stubEnv("PRODUCT_FLOW_ROLE_NAVIGATION_ENABLED", "false");
      expect(roleNavigationEnabled()).toBe(false);
      vi.stubEnv("PRODUCT_FLOW_ROLE_NAVIGATION_ENABLED", "true");
      expect(() => roleNavigationEnabled()).toThrow("approved primary database");
      vi.stubEnv("PRODUCT_FLOW_DB_TARGET", "ProductFlow_Dev");
      expect(roleNavigationEnabled()).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("denies ordinary role changes and keeps presentation memberships outside effective grants", () => {
    const snapshot: AuthorizationSnapshot = {
      audit: [],
      actions: [],
      accounts: [
        {
          id: 1,
          name: "fixture",
          mobile: "+12025550100",
          origin: "fixture",
          accountTypeId: 101,
          isSuperAdmin: true,
          status: AccountStatus.ACTIVE,
        },
      ],
      roles: [
        {
          id: 1,
          code: "Seller",
          label: "seller",
          description: "",
          accountTypeId: 101,
          isActive: true,
        },
        {
          id: 2,
          code: superAdminNavigationRoleCode,
          label: "presentation",
          description: "",
          accountTypeId: 101,
          isActive: true,
        },
      ],
      userRoles: [
        { id: 1, userId: 1, roleId: 1, assignedAt: "fixture", revokedAt: null },
        { id: 2, userId: 1, roleId: 2, assignedAt: "fixture", revokedAt: null },
      ],
      permissions: [
        { id: 1, code: "staff.access", label: "staff access", description: "", isActive: true },
        { id: 2, code: "account.test", label: "fixture", description: "", isActive: true },
      ],
      rolePermissions: [
        { id: 1, roleId: 1, permissionId: 1, assignedAt: "fixture", revokedAt: null },
        { id: 2, roleId: 2, permissionId: 2, assignedAt: "fixture", revokedAt: null },
      ],
    };
    const user = {
      id: 1,
      name: "fixture",
      mobile: "+12025550100",
      accountType: AccountType.STAFF,
      isSuperAdmin: true,
      isActive: true,
      roles: ["Seller"],
    };
    const actor: AuthorizationContext = {
      user,
      grants: new Set(["staff.access"]),
      actions: new Set(["staff.enter"]),
    };
    for (const isSuperAdmin of [false, true]) {
      const delegation = new AuthorizationDelegation(
        { ...actor, user: { ...user, isSuperAdmin } },
        snapshot,
      );
      expect(() => delegation.requireRole(1, false)).not.toThrow();
      expect(() => delegation.requireRole(2, false, true)).toThrow("FORBIDDEN");
      expect(() => delegation.requireRole(2, true)).toThrow("FORBIDDEN");
    }
    expect(effectiveGrants(snapshot, 1)).toEqual(new Set(["staff.access"]));
    expect(activeRoleIds({ ...snapshot, userRoles: snapshot.userRoles.slice(1) }, 1)).toBeNull();
    expect(
      authorizationMutationSchemas["role.create"].safeParse({
        code: "superadminnavigation",
        accountTypeId: 101,
        label: "fixture",
        description: "",
      }).success,
    ).toBe(false);
  });

  it("keeps the approved catalog exact and applies the owner audit and protected link guard atomically", () => {
    const payload = JSON.parse(
      migration.match(/DECLARE @catalog nvarchar\(max\)=N'([\s\S]+?)';/)?.[1] ?? "",
    ) as object;
    expect(payload).toEqual({
      ...prepareNavigationMaterialization(),
      supplementalRoleMenus: [
        "staff.orders.own",
        "staff.settings.assignments",
        "staff.settings.actions",
        "staff.settings.audit",
      ].map((menuCode) => ({ roleCode: "Admin", menuCode })),
      protectedUserIds: [1, 1001],
    });
    expect(migration).toContain("IF @@ROWCOUNT<>25");
    expect(migration).toContain("IF @@ROWCOUNT<>2");
    expect(migration).toContain(
      "OR EXISTS (SELECT 1 FROM dbo.role_permissions WHERE role_id=@presentation_role)",
    );
    expect(migration).toContain("ORIGINAL_LOGIN() AS executionLogin");
    expect(migration.indexOf("EXEC guarded.LockBoundary 1")).toBeLessThan(
      migration.indexOf("ALTER FUNCTION"),
    );
    expect(migration.indexOf("INSERT dbo.authorization_audit (action_code")).toBeLessThan(
      migration.indexOf("CREATE TRIGGER dbo.TR_role_menus_protected_navigation"),
    );
    expect(migration.indexOf("CREATE TRIGGER")).toBeLessThan(
      migration.indexOf("COMMIT TRANSACTION"),
    );
    expect(migration).toMatch(
      /SELECT role_id FROM inserted\s+UNION ALL\s+SELECT role_id FROM deleted/,
    );
  });

  it("reserves the role under the existing guarded writes and preserves 0023 eligibility", () => {
    for (const name of [
      "CreateRole",
      "EditRoleMetadata",
      "DeactivateRole",
      "ChangeUserRoleAssignment",
      "ChangeRolePermissionAssignment",
      "ProvisionStaff",
    ]) {
      const body = migration.split(`ALTER PROCEDURE guarded.${name}`)[1]?.split("\nGO\n")[0];
      expect(body).toContain("N'SuperAdminNavigation'");
      expect(body).toContain("EXEC guarded.LockBoundary 1");
      expect(body).toContain("N'FORBIDDEN'");
    }
    expect(migration).toContain("c.id=u.customer_id AND c.status_id=1");
    expect(migration).toContain("WHERE a.is_super_admin=1 AND ur.id<>@id AND r.code COLLATE");
    expect(migration).toContain("WHERE a.is_super_admin=1 AND r.id<>@role AND r.code COLLATE");
    expect(migration).not.toMatch(
      /ALTER (?:PROCEDURE|FUNCTION) guarded\.(?:RotateRefresh|CustomerByMobile|WithinRoleCeiling)\b/,
    );
  });

  it("renders localized approved links and omits unauthorized or contextual candidates", () => {
    const items = resolveRoleNavigation(
      [
        candidate("staff.settings", 1),
        candidate("staff.settings.roles", 2, 1),
        candidate("staff.settings.audit", 3, 1),
        candidate("staff.accounts.activateAssisted", 4),
      ],
      "staff",
      new Set(["role.list", "account.authorizeAssistedActivation"]),
    );
    const markup = renderToStaticMarkup(
      createElement(RoleNavigation, { items, locale: "fa", label: "کارکنان" }),
    );
    expect(markup).toContain('href="/staff/settings/roles"');
    expect(markup).toContain("تنظیمات دسترسی");
    expect(markup).not.toContain("/staff/settings/audit");
    expect(markup).not.toContain("activateAssisted");
  });
});

describe("NAV deployment boundaries", () => {
  it("materializes root Accounts and preserves the existing Customer Profile action", () => {
    const { menus, roleMenus, endpoints } = prepareNavigationMaterialization();
    expect(menus).toHaveLength(14);
    expect(menus.find(({ code }) => code === "staff.accounts")).toMatchObject({
      parentCode: null,
      actionCode: "account.list",
      routeKey: "staff.accounts",
    });
    expect(menus.find(({ code }) => code === "customer.profile")).toMatchObject({
      area: "customer",
      actionCode: "customer.dashboard",
    });
    expect(menus.find(({ code }) => code === "staff.accounts.activateAssisted")).toMatchObject({
      parentCode: null,
      routeKey: null,
      labelKey: "assisted",
      sortOrder: 10,
    });
    expect(roleMenus).toContainEqual({
      roleCode: "Admin",
      menuCode: "staff.accounts.activateAssisted",
    });
    expect(roleMenus).not.toContainEqual({ roleCode: "Customer", menuCode: "staff.accounts" });
    expect(roleMenus).not.toContainEqual({
      roleCode: "SuperAdminNavigation",
      menuCode: "staff.settings",
    });
    expect(new Set(roleMenus.map(({ roleCode, menuCode }) => roleCode + ":" + menuCode)).size).toBe(
      roleMenus.length,
    );
    expect(endpoints).toHaveLength(9);
  });

  it("uses the existing canonical entry-key contract and distinguishes dispatched order commands", () => {
    expect(() => validateNavigationEndpoints(navigationRestEndpoints)).not.toThrow();
    const order = navigationRestEndpoints.find(({ operation }) => operation === "accept")!;
    expect(() =>
      validateNavigationEndpoints([
        order,
        {
          ...order,
          entryKey: "other.accept.post",
          routeTemplate: "/api/v1/staff/orders/[orderId]",
        },
      ]),
    ).toThrow(/duplicate/);
    expect(() =>
      validateNavigationEndpoints([
        order,
        { ...order, operation: "cancel", action: "order.cancel" },
      ]),
    ).toThrow(/duplicate/);
  });

  it("leaves ACC pinned and preserves the existing view before dropping the column", () => {
    const acc = readFileSync("docs/migrations/drafts/0016_account_lifecycle_extensions.sql");
    const nav = readFileSync("docs/migrations/drafts/0017_nav_role_only.sql", "utf8");
    expect(createHash("sha256").update(acc).digest("hex")).toBe(
      "cd62e47857a69085d5a72b1c1ab0d4313cccffcf37bc2f7d542eb47e63b162d4",
    );
    expect(nav).toContain("OBJECT_ID(N'guarded.RestorePendingActivation',N'P') IS NULL");
    expect(nav.indexOf("ALTER VIEW guarded.AssistedActivationMenu")).toBeLessThan(
      nav.indexOf("DROP COLUMN account_type_id"),
    );
    expect(nav).toContain("EXCEPT SELECT user_id FROM guarded.AssistedActivationMenu");
    expect(nav).toContain("GRANT SELECT ON OBJECT::guarded.NavigationMenuCandidates");
    expect(nav).not.toMatch(/INSERT\s+dbo\.|ALTER\s+ROLE|ADD\s+CONSTRAINT/i);
  });

  it("generates Menu metadata for the post-0017 schema", () => {
    const models = Prisma.dmmf.datamodel.models;
    const menu = models.find(({ name }) => name === "Menu");
    const accountType = models.find(({ name }) => name === "AccountType");

    expect(menu?.dbName).toBe("menus");
    expect(menu?.fields.map(({ name }) => name)).toEqual(
      expect.arrayContaining(["area", "typeRef", "parentRef", "actionRef", "roleMenu_menuRef"]),
    );
    expect(menu?.fields.some(({ dbName }) => dbName === "account_type_id")).toBe(false);
    expect(menu?.fields.some(({ kind, type }) => kind === "object" && type === "AccountType")).toBe(
      false,
    );
    expect(accountType?.fields.some(({ kind, type }) => kind === "object" && type === "Menu")).toBe(
      false,
    );
  });

  it("requires a real role assignment even for the protected presentation role", () => {
    const reader = readFileSync("src/server/authorization/role-navigation.ts", "utf8");
    expect(reader).toContain("ur.revoked_at IS NULL AND ur.role_id=m.role_id");
    expect(reader).toContain("u.account_type_id=m.role_type_id");
    expect(reader).toContain("m.role_code<>${superAdminNavigationRoleCode} OR u.is_super_admin=1");
  });

  it("pins the primary successor inputs and carries forward the existing ACC guarded bodies", () => {
    const pinned = [
      [
        "0016_account_lifecycle_extensions.sql",
        "cd62e47857a69085d5a72b1c1ab0d4313cccffcf37bc2f7d542eb47e63b162d4",
      ],
      [
        "0017_nav_role_only.sql",
        "a52128a07b95b724f57199d73848f013ad53353fe07eb096d3cb387982e249b9",
      ],
      [
        "0022_customer_integer_status_primary.sql",
        "7ddac84da783945fd336b4468b598d0b6903e4f972be76e16107c12bcf9b19a3",
      ],
      [
        "0023_rbac_user_role_regrant_primary.sql",
        "b96113063e591a81fcc33560e604e8fa44b2099be60ffcf93b4228912ed403ff",
      ],
    ];
    for (const [file, hash] of pinned)
      expect(
        createHash("sha256")
          .update(readFileSync(`docs/migrations/drafts/${file}`))
          .digest("hex"),
      ).toBe(hash);

    const legacy = readFileSync(
      "docs/migrations/drafts/0016_account_lifecycle_extensions.sql",
      "utf8",
    ).replaceAll("\r\n", "\n");
    const primary = readFileSync(
      "docs/migrations/drafts/0024_account_lifecycle_primary.sql",
      "utf8",
    ).replaceAll("\r\n", "\n");
    const firstProcedure = "ALTER PROCEDURE guarded.ProvisionStaff";
    const firstView = "CREATE VIEW guarded.AccountExtensionDetails";
    const guardedBodies = (sql: string) =>
      sql.slice(sql.indexOf(firstProcedure), sql.indexOf(firstView));
    const expected = guardedBodies(legacy)
      .replaceAll(
        "dbo.customers(code,name,mobile,type,[group],active,",
        "dbo.customers(code,name,mobile,type,[group],status_id,",
      )
      .replace("N'individual',N'Retail',0,@retail", "N'individual',N'Retail',2,@retail")
      .replace("WHERE id=@customer AND active=1))", "WHERE id=@customer AND status_id=1))")
      .replace("UPDATE dbo.customers SET active=1", "UPDATE dbo.customers SET status_id=1");
    expect(guardedBodies(primary)).toBe(expected);
    expect(primary).toContain(
      "FROM guarded.CustomerByMobile(@mobile) WHERE id=@customer AND active=1-@reserved",
    );
    expect(primary).not.toMatch(
      /(?:ALTER|CREATE) (?:FUNCTION|PROCEDURE) guarded\.(?:EligibleAccount|CustomerByMobile|RotateRefresh|ChangeUserRoleAssignment)\b/i,
    );
  });

  it("gates the primary successor on the ACC-first sequence and verified primary baseline", () => {
    const acc = readFileSync("docs/migrations/drafts/0024_account_lifecycle_primary.sql", "utf8");
    const nav = readFileSync("docs/migrations/drafts/0025_nav_role_only_primary.sql", "utf8");
    for (const sql of [acc, nav]) {
      expect(sql).toContain("DB_NAME() COLLATE Latin1_General_100_BIN2 <> N'ProductFlow_Dev'");
      expect(sql).toContain("FROM dbo._prisma_migrations) <> 3");
      expect(sql).toContain("CK_customers_status_id");
      expect(sql).toContain("Check the proposed grant without requiring");
      expect(sql).toContain("SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;");
      expect(sql).not.toMatch(/20261206000100|ProductFlow_Dev_ADR26_Isolated/);
    }
    expect(nav).toContain("OBJECT_ID(N'guarded.RestorePendingActivation',N'P') IS NULL");
    expect(nav).toContain("AND (r.code<>N'SuperAdminNavigation' OR u.is_super_admin=1)");
    expect(nav.indexOf("EXCEPT SELECT user_id FROM guarded.AssistedActivationMenu")).toBeLessThan(
      nav.indexOf("DROP COLUMN account_type_id"),
    );
    expect(nav).not.toMatch(/INSERT\s+dbo\.|ALTER\s+ROLE|ADD\s+CONSTRAINT/i);
  });

  it("materializes the primary successor review payload from the approved stable-code catalog", () => {
    const payload: unknown = JSON.parse(
      readFileSync("docs/migrations/drafts/0025_nav_role_only_primary.catalog.json", "utf8"),
    );
    expect(payload).toEqual(prepareNavigationMaterialization());
  });
});
