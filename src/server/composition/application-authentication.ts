import "server-only";

import { join } from "node:path";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { AuthorizationDirectory } from "@/application/services/authorization-directory";
import { AuthorizationService } from "@/application/services/authorization-service";
import { AuthorizationQueries } from "@/application/services/authorization-queries";
import { ProvisioningQueries } from "@/application/services/provisioning-queries";
import { authorizationGrid } from "@/infrastructure/persistence/repositories/in-memory/authorization-grid";
import { provisioningGrid } from "@/infrastructure/persistence/repositories/in-memory/provisioning-grid";
import type { AuthenticationOtpPurpose } from "@/application/interfaces/session-repository";
import type { ProvisioningPurpose } from "@/application/interfaces/account-provisioning-repository";
import { otpRequestSchema } from "@/application/validation/authentication";
import type { AuthenticationContext, OtpLoginInput } from "@/application/dto/authentication";
import { createAuthenticationSecrets } from "@/infrastructure/authentication/authentication-secrets";
import { loadJoseJwtTokenService } from "@/infrastructure/authentication/jwt/jose-jwt-token-service";
import { createLocalOtpMailbox } from "@/infrastructure/authentication/local-otp-mailbox";
import { SqlServerAccountTypeRepository } from "@/infrastructure/persistence/repositories/sql-server/account-type-repository";
import { SqlServerAuthorizationReader } from "@/infrastructure/persistence/repositories/sql-server/authorization-reader";
import { createSqlAuthorizationPage } from "@/infrastructure/persistence/repositories/sql-server/authorization-page";
import { createSqlAssignmentPage } from "@/infrastructure/persistence/repositories/sql-server/assignment-page";
import {
  createSqlProvisioningPage,
  createSqlStaffRolePage,
} from "@/infrastructure/persistence/repositories/sql-server/provisioning-page";
import { allowsDevelopmentAuthentication, localMailboxName } from "@/server/config/authentication";
import { isolatedSqlSelected } from "@/server/config/isolated-sql-server";
import { readJwtConfiguration } from "@/server/config/jwt";
import { GuardedCredentials } from "./guarded-credentials";
import { GuardedAdministration } from "./guarded-administration";
import { getIsolatedGuardedSql, getIsolatedRuntimeSql } from "./isolated-sql-server";
import { getLocalizedTitleLocale } from "./preferences";
import { getCredentialAuthentication } from "./session-authentication";

const key = z.string().regex(/^[a-fA-F0-9]{64}$/);
const keyVersion = z.coerce.number().int().min(1).max(32767);
const custodySchema = z.object({
  PRODUCT_FLOW_AUTH_RATE_KEY: key,
  PRODUCT_FLOW_AUTH_OTP_KEY: key,
  PRODUCT_FLOW_AUTH_OTP_KEY_ID: z.string().regex(/^[A-Za-z0-9._-]{1,100}$/),
  PRODUCT_FLOW_AUTH_RECEIPT_KEY: key,
  PRODUCT_FLOW_AUTH_RECEIPT_KEY_VERSION: keyVersion,
  PRODUCT_FLOW_AUTH_RECOVERY_KEY: key,
  PRODUCT_FLOW_AUTH_RECOVERY_KEY_VERSION: keyVersion,
});
let isolatedAuthentication:
  Promise<Awaited<ReturnType<typeof assembleGuardedAuthentication>> | null> | undefined;

/** Composes current authority and role classification from SQL Server. */
export async function getIsolatedAuthorization() {
  const client = await getIsolatedRuntimeSql();
  const reader = new SqlServerAuthorizationReader(client, new Set());
  const types = new SqlServerAccountTypeRepository(client);
  const directory = new AuthorizationDirectory(types);
  const service = new AuthorizationService(reader, directory);
  return {
    reader,
    directory,
    service,
    types,
    queries: new AuthorizationQueries(
      reader,
      types,
      service,
      authorizationGrid,
      createSqlAuthorizationPage(client, reader, getLocalizedTitleLocale),
      createSqlAssignmentPage(client, reader),
    ),
  };
}

/** Provides isolated account administration reads without touching protected proof data. */
export async function getIsolatedProvisioningQueries() {
  const [client, authority] = await Promise.all([
    getIsolatedRuntimeSql(),
    getIsolatedAuthorization(),
  ]);
  const readInvitations = async (transaction: Prisma.TransactionClient, ids?: number[]) => {
    if (ids?.length === 0) return [];
    // Prisma's model query implicitly selects the protected invitation ID.
    const rows = await transaction.$queryRaw<
      {
        userId: number;
        issuedBy: number;
        revision: number;
        expiresAt: Date;
        reservedCustomer: boolean;
      }[]
    >`
                SELECT user_id AS userId, issued_by AS issuedBy, revision,
                  expires_at AS expiresAt, reserved_customer AS reservedCustomer
                FROM dbo.account_invitations WHERE state = N'CURRENT'
                  ${ids ? Prisma.sql`AND user_id IN (${Prisma.join(ids)})` : Prisma.empty};
              `;
    return rows.map(({ userId, expiresAt, ...row }) => ({
      ...row,
      accountId: userId,
      expiresAt: expiresAt.getTime(),
    }));
  };
  const readAuthority = async (transaction: Prisma.TransactionClient) => ({
    authorization: await authority.reader.readOnTransaction(transaction, undefined, false),
    invitations: [],
  });
  return new ProvisioningQueries(
    {
      readProvisioningDirectory: (id) =>
        client.$transaction(
          async (transaction) => {
            const snapshot = await readAuthority(transaction);
            return {
              ...snapshot,
              invitations: await readInvitations(transaction, id === undefined ? undefined : [id]),
            };
          },
          { isolationLevel: "Serializable" },
        ),
    },
    authority.service,
    authority.types,
    provisioningGrid,
    Date.now,
    createSqlProvisioningPage(client, readAuthority, getLocalizedTitleLocale, readInvitations),
    createSqlStaffRolePage(client, getLocalizedTitleLocale),
  );
}

/** Constructs the isolated account, credential, session and OTP services from trusted keys. */
async function assembleGuardedAuthentication() {
  const parsed = custodySchema.safeParse(process.env);
  if (!parsed.success)
    throw new Error("Missing or invalid isolated authentication key configuration.");
  const settings = parsed.data;
  if (
    new Set(
      [
        settings.PRODUCT_FLOW_AUTH_RATE_KEY,
        settings.PRODUCT_FLOW_AUTH_OTP_KEY,
        settings.PRODUCT_FLOW_AUTH_RECEIPT_KEY,
        settings.PRODUCT_FLOW_AUTH_RECOVERY_KEY,
      ].map((value) => value.toLowerCase()),
    ).size !== 4
  ) {
    throw new Error("Isolated authentication keys must have distinct custody.");
  }
  const [writer, runtime, authority, jwt] = await Promise.all([
    getIsolatedGuardedSql(),
    getIsolatedRuntimeSql(),
    getIsolatedAuthorization(),
    loadJoseJwtTokenService(readJwtConfiguration(process.env)),
  ]);
  const secrets = createAuthenticationSecrets(
    Buffer.from(settings.PRODUCT_FLOW_AUTH_RATE_KEY, "hex"),
  );
  const credentials = new GuardedCredentials({
    writer,
    jwt,
    secrets,
    findAccount: async (id) =>
      (await authority.directory.classify(await authority.reader.read(undefined, false))).find(
        (user) => user.id === id,
      ),
    receiptKey: Buffer.from(settings.PRODUCT_FLOW_AUTH_RECEIPT_KEY, "hex"),
    receiptKeyVersion: settings.PRODUCT_FLOW_AUTH_RECEIPT_KEY_VERSION,
    dummyPasswordHash: await secrets.hashPassword(secrets.opaqueToken()),
  });
  const otp = {
    activeKeyId: settings.PRODUCT_FLOW_AUTH_OTP_KEY_ID,
    keys: new Map([
      [
        settings.PRODUCT_FLOW_AUTH_OTP_KEY_ID,
        createAuthenticationSecrets(Buffer.from(settings.PRODUCT_FLOW_AUTH_OTP_KEY, "hex")),
      ],
    ]),
    bindingVersion: settings.PRODUCT_FLOW_AUTH_RECOVERY_KEY_VERSION,
    bindingKeys: new Map([
      [
        settings.PRODUCT_FLOW_AUTH_RECOVERY_KEY_VERSION,
        Buffer.from(settings.PRODUCT_FLOW_AUTH_RECOVERY_KEY, "hex"),
      ],
    ]),
    delivery: createLocalOtpMailbox(
      join(
        process.cwd(),
        "data",
        "runtime",
        "auth-otp",
        localMailboxName.parse(process.env.DEV_AUTH_MAILBOX),
      ),
    ),
  };
  return {
    sessions: credentials,
    guardedAdministration: new GuardedAdministration(
      runtime,
      writer,
      Buffer.from(settings.PRODUCT_FLOW_AUTH_RECEIPT_KEY, "hex"),
      settings.PRODUCT_FLOW_AUTH_RECEIPT_KEY_VERSION,
    ),
    provisioningQueries: await getIsolatedProvisioningQueries(),
    verification: {
      request: (purpose: ProvisioningPurpose, body: unknown, source: string) => {
        const parsed = otpRequestSchema.safeParse(body);
        return parsed.success
          ? credentials.requestProvisioningOtp(purpose, parsed.data.mobile, source, otp)
          : Promise.resolve({ ok: false, code: "INVALID_CREDENTIALS" } as const);
      },
      verify: (purpose: ProvisioningPurpose, input: unknown, context: AuthenticationContext) =>
        credentials.verifyProvisioningOtp(purpose, input, context, otp),
    },
    provisioning: {
      complete: (
        purpose: ProvisioningPurpose,
        input: unknown,
        context: { challengeId?: string; token?: string },
      ) => credentials.completeProvisioning(purpose, input, context, otp),
    },
    challenges: {
      request: (mobile: string, purpose: AuthenticationOtpPurpose, source: string) =>
        purpose === "login"
          ? credentials.requestLoginOtp(mobile, source, otp)
          : credentials.requestRecoveryOtp(mobile, source, otp),
    },
    credentials: {
      loginWithPassword: credentials.loginWithPassword.bind(credentials),
      loginWithOtp: (input: OtpLoginInput, context: AuthenticationContext) =>
        credentials.loginWithOtp(input, context, otp),
      verifyRecovery: (input: OtpLoginInput, context: AuthenticationContext) =>
        credentials.verifyRecovery(input, context, otp),
      resetPassword: (cookie: string | undefined, input: unknown) =>
        credentials.resetPassword(cookie, input, otp),
      changeOwnPassword: credentials.changeOwnPassword.bind(credentials),
    },
  };
}

/** Resolves the selected local auth runtime and fails closed on SQL initialization failure. */
export async function getApplicationAuthentication(host: string | null) {
  if (!isolatedSqlSelected()) return getCredentialAuthentication(host);
  if (!allowsDevelopmentAuthentication(host) || process.env.DEV_CREDENTIAL_AUTH_ENABLED !== "true")
    return null;
  return (isolatedAuthentication ??= assembleGuardedAuthentication().catch(() => {
    isolatedAuthentication = undefined;
    return null;
  }));
}

/** Provides isolated administration through the verified staff session only. */
export async function getGuardedAdministration(host: string | null) {
  const authentication = await getApplicationAuthentication(host);
  return authentication && "guardedAdministration" in authentication ? authentication : null;
}
