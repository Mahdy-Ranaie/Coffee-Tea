# ADR-26 amendment DB-ACCESS-003-FIX

Owner approved the DB-R01 design and legacy grant retirement on 2026-12-02. The additive target for `ProductFlow_Dev` at `c23018\MYSQL` has 42 application tables and 73 foreign keys. The initial migration retains 41 tables, 72 foreign keys, 413 seed rows and its seven frozen execution checksums. [Database closure plan](DATABASE-CLOSURE-001.md) · [ADR-26](ADR-26-GUARDED-WRITES.md) · [Procedure contracts](DB-ACCESS-002-PROCEDURE-CONTRACTS.md) · [Additive package](ssms/guarded/README.md)

## GUARD-F12 recovery grant binding

Add these columns to the existing `dbo.recovery_grants` table in the future additive migration. They have no defaults.

| Column                | Type and nullability | Physical rule                                                                                                                                          |
| --------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `challenge_id`        | `INT NULL`           | Positive for newly issued grants. Trusted FK `FK_recovery_grants_challenge_id` references `dbo.otp_challenges.id` with NO ACTION on update and delete. |
| `binding_hash`        | `BINARY(32) NULL`    | Exactly 32 bytes from the server-controlled recovery-browser HMAC.                                                                                     |
| `binding_key_version` | `SMALLINT NULL`      | Key version 1–32,767. The server issues monotonically increasing IDs and never reuses a retired ID.                                                    |

Use the named check `CK_recovery_grants_binding`. A row has either all three fields present with positive IDs and key version, or all three fields null with `consumed_at` present. Express each null test explicitly so a partially populated row fails the check. Create a unique filtered nonclustered index `UX_recovery_grants_challenge_id` on `challenge_id` for non-null values. It supports the FK lookup and enforces one grant per challenge across live and consumed grants. Retain `UQ_recovery_grants_hash`, `IX_recovery_grants_expires_at` and `IX_recovery_grants_user_id`. No new seed rows are required.

### Browser binding and key lifecycle

At recovery challenge issue, server-only composition generates a 32-byte random browser nonce. Keep the nonce, its version marker and opaque challenge reference in a scoped recovery binding cookie with HttpOnly, Secure and SameSite=Strict attributes and no Domain attribute. The binding cookie persists when OTP verification clears the challenge cookie and issues the recovery token cookie. Expire it at the original challenge deadline and clear it on successful reset or logout. Verification requires the original browser context. The public request and response DTOs retain their existing fields. Cookie flags, cleanup and absence of raw nonce values in diagnostics are acceptance probes.

Derive `binding_hash` as HMAC-SHA-256 using a separate versioned recovery-binding secret. Use the domain `db-access-003/recovery-browser-binding/v1`, a zero-byte separator, then compact UTF-8 JSON with string fields in the order `challengeReference`, `nonce` and `purpose`. Use the original opaque challenge reference, unpadded base64url for the nonce and the literal `recovery` for the purpose. The procedures independently check durable account linkage. GWP-012 stores this digest in the recovery challenge's existing `binding_hash`. GWP-014 matches it before persisting the grant binding and key version. Issue with the current version and use independent secret material for every positive SMALLINT version. Keep these secrets distinct from the OTP HMAC, receipt HMAC and database login secrets. Retain an old key while grants or challenges issued with it can still be valid. An unavailable version fails closed and restarts recovery. At reset, the server derives the candidate digest using the original cookie context and GWP-015 checks the durable version. Raw cookie values and keys stay outside SQL inputs, persistence, audit and logs.

### Issuance, consumption and legacy compatibility

- **GWP-014** verifies the current recovery challenge, checks its persisted browser binding, and consumes it before inserting the bound grant in the same transaction. It persists the challenge ID and verified binding digest and version. Enforce recovery purpose, matching account and grant expiry at the original challenge deadline. Unique challenge and token-hash constraints guard concurrent issue.
- **GWP-015** requires the token digest and verified original browser context digest and key version. Under the shared lock order, match the persisted challenge reference, account, purpose, binding digest and version. Require a consumed, unsuperseded recovery challenge and an active, unexpired, unconsumed grant for the eligible account and expected credential version. Replacement hash, one-way proof consumption, session and outstanding proof revocation, approved counter reset, receipt and redacted audit commit together. Existing failed-proof security audit behavior and public error mapping apply.
- **Legacy rows** retain their IDs and historical fields. The additive cutover closes any still-unconsumed legacy rows at the database UTC cutover time before validating the check constraint and enabling the guarded procedures. Record the affected count in the secured deployment record. Their binding fields stay null and remain ineligible for reset. The original browser binding cannot be inferred from a mobile match. An interrupted legacy recovery, including an unbound challenge, requires a fresh challenge. Later retention must delete eligible recovery grants before the referenced challenges.

### Prisma and inventory mapping

The future Prisma model maps optional `challengeId` to `challenge_id`, optional binary `bindingHash` to `binding_hash`, and optional small-integer `bindingKeyVersion` to `binding_key_version`. Add the optional relation to `OtpChallenge.id` and its reverse collection. Keep filtered uniqueness and the complete-or-retired check in the reviewed physical migration. The additive inventory records these three columns, one FK and one filtered index on the existing table. Synchronize the Prisma schema and inventory at implementation and compare both with SQL Server catalog evidence before runtime enablement.

## GUARD-F13 refresh-only logout

GWP-017 accepts either a server-derived digest for a presented refresh token or verified access-session evidence. Refresh-only logout requires a well-formed opaque refresh token and a matching persisted hash. Resolve the session and account from that stored binding. An access token is optional for this branch. A known current or previously consumed hash is recognized for revocation only, as in UC-006. It conveys no sign-in, rotation or other write authority. A matching refresh proof takes precedence if both forms of evidence are present. When no refresh proof resolves, the existing verified access-token subject and session binding remains the fallback.

Lock and recheck the resolved session and its token family. Revoke only that session and its family by setting `auth_sessions.revoked_at` once. Every refresh hash in the family resolves by `refresh_token_hashes.session_id`, and rotation rechecks the parent session marker under the same locks. Retain refresh rows and their consumption timestamps as replay evidence. An already revoked or expired bound session remains safe to log out idempotently. Unknown evidence preserves the existing generic logout response and redacted audit handling without changing session state. Session revocation, audit and the receipt commit together. The HTTP handler clears the browser authentication cookies after commit and returns the existing generic success. Receipt retries return a redacted outcome without repeating audit or revocation.

## GUARD-F14 authoritative mappings

The [ADR-26 crosswalk](ADR-26-GUARDED-WRITES.md#finding-and-decision-traceability) carries the authoritative F01–F11 and D01–D08 labels alongside F12–F14. GUARD-01–08 remain the primary acceptance requirements. DB-R02 synchronizes the Prisma model and physical inventory after the owner approves this amendment.

## Acceptance additions within existing QA-002 scenarios

| Existing scenarios           | Amendment probes                                                                                                                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| QA2-04–07 and QA2-58         | Verify the trusted INT FK, complete-or-retired binding check, filtered uniqueness, key-version type, Prisma field mapping and 42-table, 73-FK target.                                                                     |
| QA2-14, QA2-19 and QA2-52    | Race challenge consumption, reject wrong browser, challenge, account, key version or replay, and prove atomic reset rollback. Exercise legacy retirement and a fresh recovery restart.                                    |
| QA2-17–20 and QA2-56         | Exercise refresh-only logout including a consumed hash, access-token fallback, legacy precedence when both credentials are present, unknown proof, revocation racing with refresh and preservation of unrelated sessions. |
| QA2-38, QA2-54 and QA2-57–60 | Verify atomic redacted audit, receipt retry behavior, exact grants, authoritative mapping coverage and cutover gates.                                                                                                     |

[Existing QA-002 scenarios](QA-002-SQL-SERVER.md) · [GUARD-01–08 acceptance](../migrations/drafts/DB-ACCESS-002-ADDITIVE-DESIGN.md#guard-01-through-guard-08-acceptance)
