import type { AuthenticatedIdentity, AuthenticationResult } from "@/application/dto/authentication";
import { InvalidAccessTokenError } from "@/application/errors/invalid-access-token";
import type {
  AuthenticationPolicy,
  IAuthenticationAccounts,
  IAuthenticationSecrets,
} from "@/application/interfaces/authentication-security";
import type { IJwtTokenService } from "@/application/interfaces/jwt-token-service";
import type {
  IAuthenticationRepository,
  IAuthenticationTransaction,
  SessionRecord,
} from "@/application/interfaces/session-repository";

const invalid = { ok: false, code: "INVALID_CREDENTIALS" } as const;

/** Active session material consumed only by the HTTP adapter. */
export type IssuedSession = Extract<AuthenticationResult, { ok: true }> & {
  sessionExpiresAt: number;
  user: AuthenticatedIdentity["user"];
};

/** Result used server-side to preserve the verified account scope across a transition. */
export type SessionOutcome = IssuedSession | Extract<AuthenticationResult, { ok: false }>;

/** Rejects malformed opaque credentials before looking them up. */
export function isOpaqueAuthenticationToken(value?: string): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}

/** Issues and rotates session credentials and resolves current account permissions on protected requests. */
export class AuthenticationSessions {
  constructor(
    private readonly repository: IAuthenticationRepository,
    private readonly accounts: IAuthenticationAccounts,
    private readonly secrets: IAuthenticationSecrets,
    private readonly jwt: IJwtTokenService,
    private readonly policy: AuthenticationPolicy,
    private readonly clock: () => number,
  ) {}

  /** Creates a fresh independent session inside the successful sign-in transaction. */
  async issue(tx: IAuthenticationTransaction, user: AuthenticatedIdentity["user"]) {
    const now = this.clock();
    const session = {
      id: this.secrets.opaqueToken(),
      accountId: user.id,
      expiresAt: now + this.policy.sessionMs,
      revoked: false,
    };
    const result = await this.credentials(session, user);
    await tx.createSession(session, this.secrets.tokenHash(result.refreshToken));
    return result;
  }

  /** Atomically rotates an active refresh token. Replay revokes the affected session only. */
  async rotate(token?: string): Promise<SessionOutcome> {
    return this.repository.execute(this.clock(), async (tx) => {
      const hash = isOpaqueAuthenticationToken(token) ? this.secrets.tokenHash(token) : undefined;
      const match = hash ? await tx.refresh(hash) : undefined;
      const at = this.clock();
      if (!match || !hash || match.session.expiresAt <= at || match.session.revoked) {
        await tx.audit({ kind: "session.refresh", result: "failed", at, reason: "invalid" });
        return invalid;
      }
      const { session } = match;
      if (match.consumed) {
        await tx.revokeSession(session.id);
        await tx.audit({
          kind: "session.replay",
          result: "failed",
          accountId: session.accountId,
          at,
        });
        await tx.audit({
          kind: "session.revoke",
          result: "success",
          accountId: session.accountId,
          at,
        });
        return invalid;
      }
      const user = await this.accounts.byId(session.accountId);
      if (!user || session.expiresAt <= this.clock()) {
        await tx.revokeSession(session.id);
        await tx.audit({
          kind: "session.refresh",
          result: "failed",
          accountId: session.accountId,
          at,
        });
        await tx.audit({
          kind: "session.revoke",
          result: "success",
          accountId: session.accountId,
          at,
        });
        return invalid;
      }
      const result = await this.credentials(session, user);
      if (session.expiresAt <= this.clock()) return invalid;
      await tx.rotateRefresh(hash, this.secrets.tokenHash(result.refreshToken));
      await tx.audit({ kind: "session.refresh", result: "success", accountId: user.id, at });
      return result;
    });
  }

  /** Resolves the principal only if the RS256 token, server session and current account agree. */
  async resolve(access?: string): Promise<AuthenticatedIdentity | null> {
    const claims = await this.verify(access);
    if (!claims) return null;
    const session = await this.repository.readSession(claims.sid);
    if (!session || session.revoked || String(session.accountId) !== claims.sub) return null;
    const user = await this.accounts.byId(session.accountId);
    const current = await this.repository.readSession(claims.sid);
    const at = this.clock();
    if (!user || !current || current.revoked || current.expiresAt <= at || claims.exp * 1000 <= at)
      return null;
    return { source: "session", user };
  }

  /** Rechecks an access token and its active session within a caller's authentication transaction. */
  async resolveForMutation(tx: IAuthenticationTransaction, access?: string) {
    const claims = await this.verify(access);
    if (!claims) return null;
    const session = await tx.session(claims.sid);
    if (!session || session.revoked || String(session.accountId) !== claims.sub) return null;
    const user = await this.accounts.byId(session.accountId);
    const expiresAt = Math.min(session.expiresAt, claims.exp * 1000);
    return user && expiresAt > this.clock() ? { user, expiresAt } : null;
  }

  /**
   * Revokes the current browser's server session before acknowledging logout or identity switching.
   * An expired access token can be accompanied by a still-recognized refresh credential.
   */
  async revoke(
    access?: string,
    refresh?: string,
    kind: "session.logout" | "session.revoke" = "session.logout",
  ) {
    const claims = await this.verify(access);
    const hash = isOpaqueAuthenticationToken(refresh) ? this.secrets.tokenHash(refresh) : undefined;
    await this.repository.execute(this.clock(), async (tx) => {
      const proof = hash ? (await tx.refresh(hash))?.session : undefined;
      const signed = claims ? await tx.session(claims.sid) : undefined;
      const session = proof ?? (String(signed?.accountId) === claims?.sub ? signed : undefined);
      if (session) await tx.revokeSession(session.id);
      await tx.audit({ kind, result: "success", accountId: session?.accountId, at: this.clock() });
    });
  }

  /** Produces a new opaque credential and signs claims within the unchanged absolute boundary. */
  private async credentials(
    session: SessionRecord,
    user: AuthenticatedIdentity["user"],
  ): Promise<IssuedSession> {
    const refreshToken = this.secrets.opaqueToken();
    const at = Math.floor(this.clock() / 1000) * 1000;
    const accessToken = await this.jwt.signAccessToken({ sub: String(user.id), sid: session.id });
    return {
      ok: true,
      user,
      accessToken,
      refreshToken,
      sessionId: session.id,
      accessTokenExpiresAt: Math.min(at + this.policy.accessSeconds * 1000, session.expiresAt),
      sessionExpiresAt: session.expiresAt,
    };
  }

  /** Translates declared JWT verification failures to an absent proof. */
  private async verify(access?: string) {
    if (!access) return undefined;
    try {
      return await this.jwt.verifyAccessToken(access);
    } catch (error) {
      if (error instanceof InvalidAccessTokenError) return undefined;
      throw error;
    }
  }
}
