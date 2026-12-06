import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Prisma, type PrismaClient } from "@prisma/client";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { authorizationMutationSchemas } from "@/application/validation/authorization";
import { AccountType } from "@/domain/entities/account";
import { DefinitionForm } from "@/features/authorization/forms";
import { getAuthorizationLabels } from "@/features/authorization/messages";
import { RoleDetails } from "@/features/authorization/role-details";
import { changedLocalizedTitles } from "@/lib/localized-title";
import { GuardedAdministration } from "@/server/composition/guarded-administration";
import manifest from "../../docs/database/ssms/multilingual-role-writes/CHECKSUMS.json";

const metadata = { label: "Legacy role", description: "" };

it("renders role details with independent directions, restricted counts and safe recovery", () => {
  const markup = renderToStaticMarkup(
    createElement(RoleDetails, {
      locale: "en",
      canListRoles: true,
      result: {
        role: {
          id: 21,
          code: "RoleCase",
          label: "Name",
          classification: AccountType.STAFF,
          isActive: false,
          roleTitles: { titleFa: "عنوان", titleEn: null },
        },
        permissionCount: 0,
        accountCount: null,
      },
    }),
  );
  expect(markup).toContain('lang="fa" dir="rtl">عنوان');
  expect(markup).toContain('lang="en" dir="ltr">—');
  expect(markup).toContain("RoleCase");
  expect(markup).toContain(">0</dd>");
  expect(markup).toContain(">Access required</dd>");
  expect(markup).not.toContain("<button");
  const unavailable = renderToStaticMarkup(
    createElement(RoleDetails, {
      locale: "en",
      canListRoles: true,
      result: "missingRole",
    }),
  );
  expect(unavailable).toContain("Select an existing role from Roles");
  expect(unavailable).toContain('href="/staff/settings/roles"');
});

it("renders independent localized fields on role create and edit with exact stored defaults", () => {
  const props = {
    kind: "role" as const,
    locale: "fa" as const,
    labels: getAuthorizationLabels("fa"),
    roleTitleEditing: true,
    types: [
      {
        id: 101,
        code: AccountType.STAFF,
        isActive: true,
        isSystem: true as const,
        titles: { titleFa: "عنوان کارمند", titleEn: "staff" },
      },
    ],
    review: vi.fn(),
  };
  const create = renderToStaticMarkup(createElement(DefinitionForm, props));
  expect(create).toContain('name="titleFa"');
  expect(create).toContain('name="titleEn"');
  expect(create).toContain('dir="rtl" lang="fa"');
  expect(create).toContain('dir="ltr" lang="en"');
  expect(create).toContain('<option value="101">عنوان کارمند</option>');
  const row = { id: 1, code: "ExampleRole", isActive: true, ...metadata };
  const edit = renderToStaticMarkup(
    createElement(DefinitionForm, {
      ...props,
      row: { ...row, roleTitles: { titleFa: "فارسی", titleEn: "english" } },
    }),
  );
  expect(edit).toMatch(/name="titleFa"[^>]+value="فارسی"/);
  expect(edit).toMatch(/name="titleEn"[^>]+value="english"/);
  expect(edit).toContain('value="Legacy role"');
  expect(renderToStaticMarkup(createElement(DefinitionForm, { ...props, row }))).not.toContain(
    'name="titleFa"',
  );
  expect(
    renderToStaticMarkup(createElement(DefinitionForm, { ...props, roleTitleEditing: false })),
  ).not.toContain('name="titleEn"');
});

it("normalizes title edits independently and leaves equivalent values out of the patch", () => {
  const stored = { titleFa: "ي ك", titleEn: "current" };
  expect(
    changedLocalizedTitles((key) => (key === "titleEn" ? " CURRENT " : undefined), stored),
  ).toEqual({});
  expect(
    changedLocalizedTitles((key) => (key === "titleEn" ? "\u00a0 " : undefined), stored),
  ).toEqual({ titleEn: null });
  expect(changedLocalizedTitles((key) => (key === "titleFa" ? " ي ك " : " NEW "))).toEqual({
    titleFa: "ي ك",
    titleEn: "new",
  });
});

it("dispatches normalized create and clear requests through the unchanged guarded contracts", async () => {
  vi.stubEnv("PRODUCT_FLOW_MULTILINGUAL_TITLES", "1");
  vi.stubEnv("PRODUCT_FLOW_MULTILINGUAL_ROLE_WRITES", "1");
  try {
    const calls: Prisma.Sql[] = [];
    const transaction = {
      $queryRaw: vi.fn((strings: TemplateStringsArray, ...values: unknown[]) => {
        const sql = Prisma.sql(strings, ...values);
        if (sql.sql.includes("SYSUTCDATETIME()")) return [{ utc: "2026-12-06T00:00:00.0000000" }];
        calls.push(sql);
        return [{ contract_version: 1, outcome: 1, reason: "OK", resource_id: 1 }];
      }),
    };
    const client = {
      role: {
        findUnique: vi.fn().mockResolvedValue({
          active: true,
          label: metadata.label,
          normalizedName: "legacy role",
          description: "",
        }),
      },
      $transaction: (work: (tx: typeof transaction) => Promise<unknown>) => work(transaction),
    } as unknown as PrismaClient;
    const service = new GuardedAdministration(client, client, new Uint8Array(32), 1);
    const actor = { accountId: 1, sessionReference: "verified-session" };
    await expect(
      service.execute(actor, "role.create", {
        ...metadata,
        code: "ExampleRole",
        accountTypeId: 101,
        titleFa: " ي ك ",
        titleEn: " ENGLISH ",
      }),
    ).resolves.toEqual({ id: 1 });
    await expect(
      service.execute(actor, "role.update", {
        ...metadata,
        id: 1,
        titleEn: " ",
        expectedTitles: { titleFa: "ي ك", titleEn: "english" },
      }),
    ).resolves.toEqual({ id: 1 });
    expect(calls[0].sql).toContain("EXEC guarded.CreateRole");
    expect(calls[0].values.slice(-7, -2)).toEqual([
      "ExampleRole",
      101,
      "legacy role",
      "legacy role",
      "",
    ]);
    expect(calls[0].values.slice(-2)).toEqual(["ي ك", "english"]);
    expect(calls[1].sql).toContain("EXEC guarded.EditRoleMetadata");
    expect(calls[1].values.slice(-6)).toEqual([false, null, "ي ك", true, null, "english"]);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("preserves the legacy request and distinguishes an omitted title from a clear", () => {
  expect(authorizationMutationSchemas["role.update"].parse({ id: 1, ...metadata })).toEqual({
    id: 1,
    ...metadata,
    label: "legacy role",
  });
  const request = {
    id: 1,
    ...metadata,
    titleEn: " ",
    expectedTitles: { titleFa: null, titleEn: "Current" },
  };
  expect(authorizationMutationSchemas["role.update"].parse(request)).toEqual({
    ...request,
    label: "legacy role",
    titleEn: null,
  });
  expect(
    authorizationMutationSchemas["role.update"].safeParse({ id: 1, ...metadata, titleEn: "new" })
      .success,
  ).toBe(false);
  expect(
    authorizationMutationSchemas["role.create"].parse({
      ...metadata,
      code: "ExampleRole",
      accountTypeId: 101,
      titleEn: " NEW ",
    }),
  ).toMatchObject({ label: "legacy role", code: "ExampleRole", titleEn: "new" });
});

it("packages only the two compatible guarded extensions under the existing receipt and role locks", () => {
  const [artifact] = manifest.files;
  const bytes = readFileSync(artifact.path);
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(artifact.sha256);
  const sql = bytes.toString("utf8");
  expect(
    [...sql.matchAll(/^ALTER PROCEDURE guarded\.(\w+)/gm)].map(([, procedure]) => procedure),
  ).toEqual(["CreateRole", "EditRoleMetadata"]);
  expect(sql.match(/EXEC guarded\.LockBoundary 1;/g)).toHaveLength(2);
  for (const id of [18, 19]) {
    expect(sql).toContain(`EXEC guarded.ClaimReceipt ${id},`);
    expect(sql).toContain(`EXEC guarded.WriteReceipt ${id},`);
  }
  expect(sql).toContain("WITH (UPDLOCK,HOLDLOCK)");
  expect(sql).toContain("@set_en bit = 0");
  expect(sql).toContain("INCLUDE_NULL_VALUES");
  expect(sql).not.toMatch(/^\s*(GRANT|DENY|REVOKE)\b/im);
});
