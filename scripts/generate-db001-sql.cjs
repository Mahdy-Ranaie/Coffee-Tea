const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { join } = require("node:path");
const { inspect } = require("./check-db-relational-keys.cjs");

const root = join(__dirname, "..");
const read = (file) => fs.readFileSync(join(root, file));
const json = (file) => JSON.parse(read(file));
const schema = read("docs/database/schema.prisma").toString();
const counts = inspect(schema);
if (counts.models !== 41 || counts.relationships !== 72)
  throw Error("Physical key inventory drift.");
const q = (value) => "[" + value.replaceAll("]", "]]") + "]";
const text = (value) => "N'" + value.replaceAll("'", "''") + "'";
const sqlType = { Int: "INT", BigInt: "BIGINT", Boolean: "BIT", DateTime: "DATETIME2" };
const tables = new Map(
  [...schema.matchAll(/^model (\w+) \{\r?\n([\s\S]*?)^\}/gm)].map(([, model, body]) => {
    const table = body.match(/@@map\("([^"]+)"\)/)[1];
    const fields = new Map();
    for (const line of body.trimEnd().split(/\r?\n/)) {
      const field = line.match(
        /^  (\w+) (Int|BigInt|Boolean|String|DateTime|Decimal|Bytes|Unsupported\("hierarchyid"\))(\?)?(?: (.*))?$/,
      );
      if (!field) continue;
      const [, name, scalar, optional, attributes = ""] = field;
      const native = attributes.match(/@db\.(\w+(?:\([^)]*\))?)/)?.[1];
      const type =
        native?.toUpperCase() ??
        (scalar.startsWith("Unsupported") ? "hierarchyid" : sqlType[scalar]);
      if (!type) throw Error("Unmapped type for " + model + "." + name);
      const col = attributes.match(/@map\("([^"]+)"\)/)?.[1] ?? name;
      const binary =
        scalar === "String" &&
        /^(code|externalId|normalizedName|mobile|entryKey|routeKey|labelKey|registryVersion|keyId|sku|barcode|number|status|previous|next|purpose|state|kind|area|scope|httpMethod|actionCode|action|event|outcome)$/.test(
          name,
        );
      const value = attributes.match(/@default\((true|false|\d+)\)/)?.[1];
      fields.set(name, {
        col,
        type,
        optional,
        binary,
        value,
        identity: attributes.includes("@id "),
        unique: attributes.includes("@unique"),
      });
    }
    return [model, { table, fields, body }];
  }),
);
const qualified = ({ table }) => "dbo." + q(table);
const column = (table, field) => q(table.fields.get(field).col);
const lines = [];
let fkCount = 0;
let checkCount = 0;
let indexCount = 0;
const write = (...values) => lines.push(...values);
const check = (table, name, predicate) => {
  write(
    "ALTER TABLE " +
      qualified(table) +
      " WITH CHECK ADD CONSTRAINT " +
      q("CK_" + table.table + "_" + name) +
      " CHECK (" +
      predicate +
      ");",
  );
  checkCount++;
};
const index = (table, name, columns, unique = false, filter = "") => {
  write(
    "CREATE " +
      (unique ? "UNIQUE " : "") +
      "NONCLUSTERED INDEX " +
      q(name) +
      " ON " +
      qualified(table) +
      " (" +
      columns +
      ")" +
      (filter ? " WHERE " + filter : "") +
      ";",
  );
  indexCount++;
};

/** Emits the approved model, followed by relationships so cycles do not affect creation order. */
function physicalSchema() {
  for (const table of tables.values()) {
    const fields = [...table.fields.values()].map(
      ({ col, type, optional, binary, value, identity }) =>
        "  " +
        q(col) +
        " " +
        type +
        (binary ? " COLLATE Latin1_General_100_BIN2" : "") +
        (identity ? " IDENTITY(1,1)" : "") +
        (optional ? " NULL" : " NOT NULL") +
        (value === undefined
          ? ""
          : " CONSTRAINT " +
            q("DF_" + table.table + "_" + col) +
            " DEFAULT (" +
            ({ true: 1, false: 0 }[value] ?? value) +
            ")"),
    );
    write(
      "CREATE TABLE " + qualified(table) + " (",
      ...fields.map((field) => field + ","),
      "  CONSTRAINT " + q("PK_" + table.table) + " PRIMARY KEY CLUSTERED ([id])",
      ");",
    );
  }
  for (const table of tables.values()) {
    for (const [, target, field, reference] of table.body.matchAll(
      /^  \w+ (\w+)\?? @relation\([^\r\n]*?fields: \[(\w+)\], references: \[(\w+)\]/gm,
    )) {
      const relation = tables.get(target);
      write(
        "ALTER TABLE " +
          qualified(table) +
          " WITH CHECK ADD CONSTRAINT " +
          q("FK_" + table.table + "_" + table.fields.get(field).col) +
          " FOREIGN KEY (" +
          column(table, field) +
          ") REFERENCES " +
          qualified(relation) +
          " (" +
          column(relation, reference) +
          ") ON DELETE NO ACTION ON UPDATE NO ACTION;",
      );
      fkCount++;
    }
    for (const [field, { col, unique, binary }] of table.fields) {
      if (unique) index(table, "UQ_" + table.table + "_" + col, q(col), true);
      if (binary)
        check(
          table,
          col + "_trim",
          "DATALENGTH(" +
            column(table, field) +
            ") = DATALENGTH(TRIM(" +
            column(table, field) +
            "))",
        );
    }
    for (const [, kind, keys] of table.body.matchAll(/@@(index|unique)\(\[([^\]]+)\]\)/g)) {
      const parts = keys
        .split(", ")
        .map((key) => key.match(/^(\w+)(?:\(sort: (Desc|Asc)\))?$/).slice(1));
      index(
        table,
        (kind === "unique" ? "UQ_" : "IX_") +
          table.table +
          "_" +
          parts.map(([field]) => table.fields.get(field).col).join("_"),
        parts
          .map(([field, order]) => column(table, field) + (order ? " " + order.toUpperCase() : ""))
          .join(", "),
        kind === "unique",
      );
    }
  }
}

/** Emits same-row checks and filtered SQL Server indexes from the final physical specification. */
function supplementalConstraints() {
  const predicates = {
    User: { lifecycle: "[status] IN (N'PENDING_ACTIVATION', N'ACTIVE', N'INACTIVE')" },
    Customer: { offer: "[offer_bps] BETWEEN 0 AND 10000" },
    Unit: { scale: "[max_decimals] BETWEEN 0 AND 3" },
    VariantUnit: { factor: "[base_factor] > 0" },
    ProductPrice: {
      scope:
        "([price_list_id] IS NULL AND [customer_id] IS NOT NULL) OR ([price_list_id] IS NOT NULL AND [customer_id] IS NULL)",
      amount: "[amount] >= 0",
    },
    Category: {
      parent: "[parent_id] IS NULL OR [parent_id] <> [id]",
      depth:
        "([parent_id] IS NULL AND [hierarchy_path].GetLevel() = 1) OR ([parent_id] IS NOT NULL AND [hierarchy_path].GetLevel() > 1)",
    },
    Session: {
      time: "[expires_at] > [issued_at] AND ([revoked_at] IS NULL OR [revoked_at] >= [issued_at])",
    },
    RefreshToken: { time: "[consumed_at] IS NULL OR [consumed_at] >= [issued_at]" },
    OtpChallenge: {
      purpose: "[purpose] IN (N'login', N'recovery', N'registration', N'activation')",
      time: "[expires_at] > [issued_at] AND ([consumed_at] IS NULL OR [consumed_at] >= [issued_at]) AND ([superseded_at] IS NULL OR [superseded_at] >= [issued_at])",
      attempts: "[attempts] BETWEEN 0 AND 5",
    },
    Invitation: { time: "[expires_at] > [issued_at]" },
    ProvisioningGrant: {
      binding:
        "([purpose] = N'activation' AND [user_id] IS NOT NULL AND [invitation_id] IS NOT NULL) OR ([purpose] = N'registration' AND [user_id] IS NULL AND [invitation_id] IS NULL)",
    },
    Invoice: { kind: "[kind] IN (N'confirmed', N'final')", total: "[total] >= 0" },
    Order: { total: "[total] >= 0" },
    OrderItem: { quantity: "[quantity] > 0 AND [base_quantity] > 0" },
    Batch: { cost: "[cost_per_base_unit] >= 0" },
    Allocation: { remaining: "[remaining] >= 0" },
    Movement: { quantity: "[quantity] > 0", cost: "[unit_cost] >= 0 AND [cost] >= 0" },
    RateWindow: { count: "[count] >= 0" },
  };
  const statuses = read("src/domain/entities/order.ts")
    .toString()
    .match(/orderStatuses = \[([\s\S]*?)\]/)[1];
  const allowed = [...statuses.matchAll(/"([^"]+)"/g)].map(([, status]) => text(status)).join(", ");
  predicates.Order.status = "[status] IN (" + allowed + ")";
  predicates.StatusEvent = {
    status:
      "([previous] IS NULL OR [previous] IN (" + allowed + ")) AND [next] IN (" + allowed + ")",
  };
  for (const [model, checks] of Object.entries(predicates))
    for (const [name, predicate] of Object.entries(checks))
      check(tables.get(model), name, predicate);
  for (const [model, cols] of [
    ["UserRole", "[user_id], [role_id]"],
    ["RolePermission", "[role_id], [permission_id]"],
    ["RoleMenu", "[role_id], [menu_id]"],
  ]) {
    const table = tables.get(model);
    check(
      table,
      "revocation",
      "([revoked_at] IS NULL AND [revoked_by] IS NULL) OR ([revoked_at] IS NOT NULL AND [revoked_by] IS NOT NULL AND [revoked_at] >= [granted_at])",
    );
    index(table, "UX_" + table.table + "_current", cols, true, "[revoked_at] IS NULL");
  }
  for (const [model, name, cols, filter] of [
    ["User", "UX_users_customer", "[customer_id]", "[customer_id] IS NOT NULL"],
    ["RefreshToken", "UX_refresh_current", "[session_id]", "[consumed_at] IS NULL"],
    [
      "OtpChallenge",
      "UX_otp_current",
      "[mobile], [purpose]",
      "[consumed_at] IS NULL AND [superseded_at] IS NULL",
    ],
    ["Invitation", "UX_invitation_current", "[user_id]", "[state] = N'CURRENT'"],
    ["Category", "UX_category_path", "[hierarchy_path]", ""],
    [
      "ProductPrice",
      "UX_price_list",
      "[variant_id], [unit_id], [price_list_id]",
      "[price_list_id] IS NOT NULL",
    ],
    [
      "ProductPrice",
      "UX_price_customer",
      "[variant_id], [unit_id], [customer_id]",
      "[customer_id] IS NOT NULL",
    ],
  ])
    index(tables.get(model), name, cols, true, filter);
  for (const [model, field] of [
    ["PricingPolicy", "definition"],
    ["OrderRevision", "snapshot"],
    ["OrderItem", "snapshot"],
    ["Invoice", "snapshot"],
    ["AuthorizationAudit", "safeDelta"],
  ]) {
    const table = tables.get(model);
    const col = column(table, field);
    check(table, field + "_json", "ISJSON(" + col + ") = 1");
  }
}

const seeded = new Map();
const literal = (value) => {
  if (value == null) return "NULL";
  if (typeof value === "boolean") return value ? "1" : "0";
  if (Number.isSafeInteger(value)) return String(value);
  if (typeof value === "string") return text(value);
  if (value.sql) return value.sql;
  throw Error("Invalid SQL seed value.");
};
const integer = (value) => {
  if (!/^\d+$/.test(value) || BigInt(value) > 9223372036854775807n)
    throw Error("Invalid fixture integer.");
  return { sql: String(value) };
};
const utc = (value) => (value == null ? null : new Date(value).toISOString().slice(0, -1));
const lookup = (map, code) => {
  if (!Object.hasOwn(map, code)) throw Error("Unmapped fixture key " + code);
  return map[code];
};

/** Emits identity-preserving rows and verifies that every generated seed field exists. */
function insert(model, rows) {
  if (!rows.length) return;
  const table = tables.get(model);
  if (seeded.has(model)) throw Error("Duplicate seed group " + model);
  const ids = new Set(rows.map(({ id }) => id));
  if (
    ids.size !== rows.length ||
    [...ids].some((id) => !Number.isInteger(id) || id < 1 || id > 2147483647)
  )
    throw Error("Invalid seed IDs for " + model);
  const name = qualified(table);
  write("SET IDENTITY_INSERT " + name + " ON;");
  for (const row of rows) {
    const fields = Object.keys(row);
    for (const [field, metadata] of table.fields)
      if (!metadata.optional && metadata.value === undefined && row[field] == null)
        throw Error("Missing required seed value " + model + "." + field);
    write(
      "INSERT INTO " +
        name +
        " (" +
        fields.map((field) => column(table, field)).join(", ") +
        ") VALUES (" +
        fields.map((field) => literal(row[field])).join(", ") +
        ");",
    );
  }
  write("SET IDENTITY_INSERT " + name + " OFF;");
  seeded.set(model, rows.length);
  // Explicit inserts advance an initially empty SQL Server identity to the largest inserted ID.
}

/** Reconciles the immutable fixture baseline, then projects catalog and authorization seeds. */
// TODO: Fake Data - Replace with SQL Server persistence using Prisma.
// TODO: Fake Data - Replace with real authentication and SQL Server.
function seedFixtures() {
  const manifest = json("docs/database/FIXTURE-IMPORT-MANIFEST.json");
  const fixtures = new Map();
  let total = 0;
  for (const entry of manifest.files) {
    if (!/^data\/mock\/[a-z-]+\.json$/.test(entry.path) || fixtures.has(entry.path))
      throw Error("Unexpected fixture path.");
    const bytes = read(entry.path);
    const rows = JSON.parse(bytes);
    const size = Array.isArray(rows) ? rows.length : 1;
    if (size !== entry.records || createHash("sha256").update(bytes).digest("hex") !== entry.sha256)
      throw Error("Fixture baseline drift: " + entry.path);
    fixtures.set(entry.path, rows);
    total += size;
  }
  if (fixtures.size !== 20 || total !== 232) throw Error("Wrong fixture baseline.");
  const get = (name) => {
    const path = "data/mock/" + name + ".json";
    if (!fixtures.has(path)) throw Error("Missing fixture " + name);
    const rows = fixtures.get(path);
    fixtures.delete(path);
    return rows;
  };
  const map = json("docs/database/FIXTURE-RELATIONAL-MAPPINGS.json");
  const classification = json("docs/database/TYPE-CLASSIFICATION-SEED.json");
  const assignIds = (rows) => rows.map((row, i) => ({ id: i + 1, ...row }));
  const types = get("account-types");
  const typeIds = Object.fromEntries(types.map(({ code, id }) => [code, id]));
  insert(
    "AccountType",
    types.map(({ isActive, ...row }) => ({ ...row, active: isActive })),
  );
  insert("MenuType", classification.referenceRows.menuTypes);
  insert("PermissionType", classification.referenceRows.permissionTypes);
  insert(
    "PriceList",
    Object.entries(map.priceList).map(([code, id]) => ({ code, id })),
  );
  insert(
    "Unit",
    get("units").map(({ id: code, ...row }) => ({ ...row, id: lookup(map.unit, code), code })),
  );
  const categories = get("product-categories");
  const paths = new Map();
  const categoryRows = [];
  while (paths.size < categories.length) {
    const before = paths.size;
    for (const { code, label, parent } of categories) {
      if (paths.has(code) || (parent && !paths.has(parent))) continue;
      const id = lookup(map.category, code);
      const path = (parent ? paths.get(parent) : "/") + id + "/";
      paths.set(code, path);
      categoryRows.push({
        id,
        code,
        label,
        parentId: parent ? lookup(map.category, parent) : null,
        hierarchyPath: { sql: "hierarchyid::Parse(" + text(path) + ")" },
      });
    }
    if (paths.size === before) throw Error("Category tree has unresolved or cyclic parents.");
  }
  insert("Category", categoryRows);
  const customers = get("customers");
  insert(
    "Customer",
    customers.map(({ priceList, debt, creditLimit, ...row }) => ({
      ...row,
      priceListId: lookup(map.priceList, priceList),
      debt: integer(debt),
      creditLimit: integer(creditLimit),
    })),
  );
  const roles = get("roles");
  insert(
    "Role",
    roles.map(({ isActive, ...row }) => ({
      ...row,
      label: row.code,
      normalizedName: row.code.toLowerCase(),
      description: "",
      active: isActive,
    })),
  );
  const users = get("users");
  insert(
    "User",
    users.map((row) => ({
      id: row.id,
      name: row.name,
      mobile: row.mobile,
      accountTypeId: row.accountTypeId,
      isSuperAdmin: row.isSuperAdmin,
      status: row.status,
      ...(row.customerId == null ? {} : { customerId: row.customerId }),
      verifiedMobileAt: utc(row.verifiedMobileAt),
    })),
  );
  insert(
    "Invitation",
    assignIds(
      users
        .filter((row) => row.activationIssuerId != null)
        .map((row) => ({
          userId: row.id,
          issuedBy: row.activationIssuerId,
          revision: 1,
          issuedAt: { sql: "@seed_utc" },
          expiresAt: { sql: "DATEADD(hour, 24, @seed_utc)" },
          state: "CURRENT",
          reservedCustomer: row.customerId != null,
        })),
    ),
  );
  const grantedAt = { sql: "@seed_utc" };
  insert(
    "UserRole",
    assignIds(
      users.flatMap(({ id: userId, roleIds }) =>
        roleIds.map((roleId) => ({ userId, roleId, grantedAt })),
      ),
    ),
  );
  const registry = read(classification.registry).toString();
  const actions = [...registry.matchAll(/^  "([^"]+)": \["([^"]+)", (staff|customer)\],?$/gm)];
  const codes = [...new Set(actions.map(([, , code]) => code))];
  if (actions.length !== 49 || codes.length !== 39) throw Error("Registry baseline drift.");
  const byCode = new Map(
    classification.permissions.map((permission) => [permission.code, permission]),
  );
  const permissionIds = Object.fromEntries(codes.map((code, index) => [code, index + 1]));
  insert(
    "Permission",
    codes.map((code) => ({
      id: lookup(permissionIds, code),
      code,
      label: code,
      description: "",
      permissionTypeId: lookup(classification.permissionTypes, byCode.get(code).type),
    })),
  );
  insert(
    "TrustedAction",
    actions.map(([, code, permission, scope]) => {
      if (!byCode.get(permission).actions.includes(code))
        throw Error("Classification drift " + code);
      return {
        id: lookup(map.trustedAction, code),
        code,
        permissionId: lookup(permissionIds, permission),
        accountTypeId: lookup(typeIds, scope.toUpperCase()),
        registryVersion: createHash("sha256").update(registry).digest("hex"),
      };
    }),
  );
  const grantSource = read(
    "src/infrastructure/persistence/repositories/in-memory/authorization-seed.ts",
  ).toString();
  const staffGrants = [
    ...grantSource.match(/const staffGrants = \[([^\]]+)\]/)[1].matchAll(/"([^"]+)"/g),
  ].map(([, code]) => code);
  const grantBlock = grantSource.split(">([")[1].split("]);")[0];
  const grants = new Map(
    [...grantBlock.matchAll(/\[\s*"(\w+)"\s*,\s*(staffGrants|\[[^\]]+\])/g)].map(
      ([, role, values]) => [
        role,
        [
          ...(values.includes("staffGrants") ? staffGrants : []),
          ...[...values.matchAll(/"([^"]+)"/g)].map(([, code]) => code),
        ],
      ],
    ),
  );
  if (grants.size !== roles.length) throw Error("Default role grant drift.");
  insert(
    "RolePermission",
    assignIds(
      roles.flatMap(({ id: roleId, code }) =>
        grants.get(code).map((permission) => ({
          roleId,
          permissionId: lookup(permissionIds, permission),
          grantedAt,
        })),
      ),
    ),
  );
  insert("AuthorizationAudit", [
    {
      id: 1,
      actionCode: "database.fixtureInitialization",
      outcome: "APPLIED",
      occurredAt: grantedAt,
      safeDelta: JSON.stringify({
        source: "DB-SQL-001 clean fixture bootstrap",
        manifestRecords: total,
      }),
    },
  ]);
  insert(
    "Product",
    get("products").map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      active: row.active,
      published: row.published,
      ...(row.mediaKey == null ? {} : { mediaKey: row.mediaKey }),
      categoryId: lookup(map.category, row.categoryCode),
    })),
  );
  const variants = get("product-variants");
  insert(
    "Variant",
    variants.map((row) => ({
      id: row.id,
      productId: row.productId,
      name: row.name,
      sku: row.sku,
      ...(row.barcode === undefined ? {} : { barcode: row.barcode }),
      active: row.active,
      baseUnitId: lookup(map.unit, row.baseUnit),
    })),
  );
  insert(
    "VariantUnit",
    assignIds(
      variants.flatMap(({ id: variantId, units }) =>
        units.map(({ unitId, baseFactor }) => ({
          variantId,
          unitId: lookup(map.unit, unitId),
          baseFactor,
        })),
      ),
    ),
  );
  const prices = get("product-prices");
  if (
    prices.filter((row) => row.priceList).length !== 68 ||
    prices.filter((row) => row.customerId === 1 && !row.priceList).length !== 1
  )
    throw Error("Price scope drift.");
  insert(
    "ProductPrice",
    assignIds(
      prices.map(({ unitId, priceList, amount, ...row }) => {
        if (
          (priceList != null) === (row.customerId != null) ||
          !variants
            .find((variant) => variant.id === row.variantId)
            ?.units.some((unit) => unit.unitId === unitId)
        )
          throw Error("Invalid price scope or unit.");
        return {
          ...row,
          unitId: lookup(map.unit, unitId),
          priceListId: priceList ? lookup(map.priceList, priceList) : null,
          amount: integer(amount),
        };
      }),
    ),
  );
  insert("PricingPolicy", [{ id: 1, definition: JSON.stringify(get("pricing-policy")) }]);
  insert(
    "Batch",
    get("inventory-batches").map(({ receivedAt, expiresAt, costPerBaseUnit, ...row }) => ({
      ...row,
      receivedAt: utc(receivedAt),
      expiresAt: utc(expiresAt),
      costPerBaseUnit: integer(costPerBaseUnit),
    })),
  );
  insert(
    "Allocation",
    get("seller-allocations").map(({ remainingMilli, ...row }) => ({
      ...row,
      remaining: { sql: "CAST(" + integer(remainingMilli).sql + " AS DECIMAL(19,3)) / 1000" },
    })),
  );
  for (const [path, rows] of fixtures)
    if (!Array.isArray(rows) || rows.length) throw Error("Unmapped nonempty fixture " + path);
}

const database = "ProductFlow_Dev";
const collation = "Latin1_General_100_CI_AS_SC";
const target = [
  "IF DB_NAME() <> N'ProductFlow_Dev' THROW 51000, 'Use ProductFlow_Dev explicitly.', 1;",
  "IF CONVERT(nvarchar(128), DATABASEPROPERTYEX(DB_NAME(), 'Collation')) <> N'" +
    collation +
    "' THROW 51001, 'Unexpected database collation.', 1;",
  "IF TRY_CONVERT(int, SERVERPROPERTY('ProductMajorVersion')) <> 16 OR CONVERT(nvarchar(128), SERVERPROPERTY('Edition')) NOT LIKE N'%Developer%' THROW 51002, 'Use SQL Server 2022 Developer.', 1;",
];
const migrationDir = "docs/database/migrations/20261201000100_db001_initial";
const files = {
  "docs/database/ssms/01-create-development-database.sql": [
    "USE [master];",
    "SET NOCOUNT ON;",
    target[2],
    "IF DB_ID(N'ProductFlow_Dev') IS NOT NULL THROW 51003, 'Database already exists. Stop for review.', 1;",
    "EXEC(N'CREATE DATABASE [" + database + "] COLLATE " + collation + "');",
  ],
};

write(
  "SET NOCOUNT ON;",
  "SET XACT_ABORT ON;",
  "SET ANSI_NULLS ON;",
  "SET ANSI_PADDING ON;",
  "SET ANSI_WARNINGS ON;",
  "SET ARITHABORT ON;",
  "SET CONCAT_NULL_YIELDS_NULL ON;",
  "SET QUOTED_IDENTIFIER ON;",
  "SET NUMERIC_ROUNDABORT OFF;",
  ...target,
  "IF @@TRANCOUNT <> 0 THROW 51004, 'Run with no open transaction.', 1;",
  "BEGIN TRY",
  "BEGIN TRANSACTION;",
  "DECLARE @lock_result int;",
  "EXEC @lock_result = sys.sp_getapplock @Resource = N'product-flow:db001-bootstrap', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 0;",
  "IF @lock_result < 0 THROW 51005, 'Concurrent bootstrap detected.', 1;",
  "IF EXISTS (SELECT 1 FROM sys.objects WHERE is_ms_shipped = 0) THROW 51006, 'Database contains user objects. Stop for review.', 1;",
  "DECLARE @seed_utc datetime2 = SYSUTCDATETIME();",
  "-- Cross-table scope, lifecycle, authorization and concurrency rules remain adapter responsibilities.",
);
physicalSchema();
supplementalConstraints();
seedFixtures();
if (fkCount !== counts.relationships) throw Error("DDL foreign key parity failure.");

const expectedTables = [...tables.values()].map(({ table }) => text(table)).join(", ");
const verify = [
  "IF (SELECT COUNT(*) FROM sys.tables WHERE schema_id = SCHEMA_ID(N'dbo') AND name IN (" +
    expectedTables +
    ")) <> 41 THROW 51010, 'Table count mismatch.', 1;",
  "IF (SELECT COUNT(*) FROM sys.key_constraints WHERE type = 'PK' AND OBJECT_SCHEMA_NAME(parent_object_id) = N'dbo') <> 41 THROW 51011, 'Primary key count mismatch.', 1;",
  "IF (SELECT COUNT(*) FROM sys.identity_columns WHERE OBJECT_SCHEMA_NAME(object_id) = N'dbo' AND system_type_id = TYPE_ID(N'int')) <> 41 THROW 51012, 'Identity count mismatch.', 1;",
  "IF (SELECT COUNT(*) FROM sys.foreign_keys WHERE schema_id = SCHEMA_ID(N'dbo') AND is_disabled = 0 AND is_not_trusted = 0 AND delete_referential_action = 0 AND update_referential_action = 0) <> 72 THROW 51013, 'Foreign key count or trust mismatch.', 1;",
  "IF EXISTS (SELECT 1 FROM sys.foreign_key_columns f JOIN sys.columns p ON p.object_id = f.parent_object_id AND p.column_id = f.parent_column_id JOIN sys.columns r ON r.object_id = f.referenced_object_id AND r.column_id = f.referenced_column_id WHERE p.system_type_id <> TYPE_ID(N'int') OR r.system_type_id <> TYPE_ID(N'int') OR r.is_identity <> 1) THROW 51019, 'Foreign key type mismatch.', 1;",
  "IF (SELECT COUNT(*) FROM sys.check_constraints WHERE schema_id = SCHEMA_ID(N'dbo') AND is_disabled = 0 AND is_not_trusted = 0) <> " +
    checkCount +
    " THROW 51014, 'Check constraint count mismatch.', 1;",
  "IF (SELECT COUNT(*) FROM sys.indexes AS ix JOIN sys.tables AS t ON t.object_id = ix.object_id WHERE t.schema_id = SCHEMA_ID(N'dbo') AND t.name IN (" +
    expectedTables +
    ") AND ix.type = 2 AND ix.is_disabled = 0) <> " +
    indexCount +
    " THROW 51015, 'Nonclustered index count mismatch.', 1;",
  ...[...tables].map(
    ([model, table]) =>
      "IF (SELECT COUNT_BIG(*) FROM " +
      qualified(table) +
      ") <> " +
      (seeded.get(model) ?? 0) +
      " THROW 51016, 'Fixture count mismatch: " +
      table.table +
      ".', 1;",
  ),
  "IF (SELECT COUNT(*) FROM dbo.product_prices WHERE price_list_id IS NOT NULL) <> 68 OR NOT EXISTS (SELECT 1 FROM dbo.product_prices p INNER JOIN dbo.units u ON u.id = p.unit_id WHERE p.customer_id = 1 AND p.variant_id = 101 AND u.code = N'kg' AND p.price_list_id IS NULL AND p.amount = 775000) THROW 51017, 'Price reconciliation failed.', 1;",
  "IF (SELECT COUNT(*) FROM dbo.product_categories WHERE parent_id IS NULL) <> 2 OR EXISTS (SELECT 1 FROM dbo.product_categories c JOIN dbo.product_categories p ON p.id = c.parent_id WHERE c.hierarchy_path.GetAncestor(1) <> p.hierarchy_path) THROW 51018, 'Category reconciliation failed.', 1;",
];
write(
  ...verify,
  "COMMIT TRANSACTION;",
  "END TRY",
  "BEGIN CATCH",
  "IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;",
  "THROW;",
  "END CATCH;",
);
files[migrationDir + "/migration.sql"] = lines;
files["docs/database/ssms/03-verify-clean-baseline.sql"] = [
  "USE [ProductFlow_Dev];",
  ...target,
  ...verify,
  "SELECT 41 AS application_tables, 41 AS identity_primary_keys, 72 AS foreign_keys, " +
    checkCount +
    " AS check_constraints, " +
    indexCount +
    " AS nonclustered_indexes, 232 AS source_fixture_records;",
];

const checking = process.argv.includes("--check");
for (const [file, content] of Object.entries(files)) {
  const output =
    "-- Generated by scripts/generate-db001-sql.cjs. Do not edit by hand.\n" +
    content.join("\n") +
    "\n";
  if (checking) {
    if (read(file).toString().replaceAll("\r\n", "\n") !== output)
      throw Error("Generated SQL drift: " + file);
  } else {
    fs.mkdirSync(join(root, file, ".."), { recursive: true });
    fs.writeFileSync(join(root, file), output);
  }
}
console.log(
  JSON.stringify({
    tables: tables.size,
    primaryKeys: tables.size,
    foreignKeys: fkCount,
    checks: checkCount,
    nonclusteredIndexes: indexCount,
    seedRows: [...seeded.values()].reduce((sum, n) => sum + n, 0),
  }),
);
