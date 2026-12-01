# Development efficiency

Generated from the development report and approval indexes.

## Database synchronization

- 0/24 decisions have all applicable layers implemented and verified.
- Pending layers by decision: ADR-01 (10), ADR-02 (10), ADR-03 (10), ADR-04 (17), ADR-05 (17), ADR-06 (17), ADR-07 (13), ADR-08 (15), ADR-09 (15), ADR-10 (17), ADR-11 (17), ADR-12 (3), ADR-13 (3), ADR-14 (10), ADR-15 (10), ADR-16 (14), ADR-17 (10), ADR-18 (10), ADR-19 (10), ADR-20 (9), ADR-21 (17), ADR-22 (15), ADR-23 (14), ADR-24 (17).
- Layer status, baseline evidence and deferred actions are recorded in [the project index](../PROJECT-INDEX.json).
- Pending milestones: DB-002, QA-002, NAV-001, PROFILE-001, RBAC-002, UC-008, UC-009.

## CR-001-focused

- Complexity L2. Approvals CR-001.
- Compared with no earlier recorded execution.
- Changes: Updated sign-in navigation, identified three primary synthetic credentials and made coverage optional.
- Evidence: 23 integration tests, 2 provisioning browser scenarios, 3 browser credential checks and 9 tooling tests passed. See docs/TEST-STATUS.md.
- Traceability: staff-authentication, FIXAUTH-17
- Repeated work: Prior CI ran Playwright directly and repeated it during mandatory coverage collection.
- Blockers: Manual owner acceptance is pending.
- Next action: Implement the remaining OPT-001 reporting and approval requirements.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## OPT-001-focused

- Complexity L2. Approvals OPT-001, CR-001.
- Compared with CR-001-focused.
- Changes: Added centralized approvals, execution comparison, inventory validation and focused recommendations.
- Evidence: Three efficiency tooling tests and four QA reporting tests passed. Documentation validation passed and all 120 approved QA task references resolved.
- Previous evidence: 23 integration tests, 2 provisioning browser scenarios, 3 browser credential checks and 9 tooling tests passed. See docs/TEST-STATUS.md.
- Traceability: development-workflow, QA-100
- Repeated work: Reuse CR-001 browser evidence and defer comprehensive regression to the delivery gate.
- Blockers: Manual owner acceptance and the consolidated delivery gate remain pending.
- Next action: Complete manual authentication acceptance using docs/MANUAL-AUTHENTICATION-TESTING.md.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## DB-SQL-001-offline

- Complexity L4. Approvals DB-SCHEMA-001, DB-SQL-001.
- Compared with OPT-001-focused.
- Changes: Generated the initial migration and SSMS bootstrap and verification scripts.
- Evidence: Offline checker verified 41 tables, 41 integer identity PKs, 72 integer FKs and the clean fixture checksums.
- Previous evidence: Three efficiency tooling tests and four QA reporting tests passed. Documentation validation passed and all 120 approved QA task references resolved.
- Traceability: repository-unit-of-work, development-workflow, QA-100
- Repeated work: Reused accepted DBF-001 through DBF-007 design review.
- Blockers: Database execution approval and isolated SQL Server verification remain pending.
- Next action: For the next authorized Prompt05 documentation update, record OPT-002 Adaptive Thinking Selection.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## DB-SQL-001-pre-commit

- Complexity L2. Approvals DB-SQL-001, OPT-002.
- Compared with DB-SQL-001-offline.
- Changes: Synchronized Prompt05 Adaptive Thinking Selection and reconciled physical seed counts and Prisma history instructions.
- Evidence: Generated migration parity and 232 source plus 181 derived seed rows verified offline.
- Previous evidence: Offline checker verified 41 tables, 41 integer identity PKs, 72 integer FKs and the clean fixture checksums.
- Traceability: development-workflow, QA-100
- Repeated work: Reused accepted DB-SQL-001 design and runtime baseline evidence.
- Blockers: SQL Server execution and GitHub delivery approvals remain separate.
- Next action: Review the offline delivery set before separately authorizing staging and commit.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## DB-EXEC-001-prepared

- Complexity L4. Approvals DB-EXEC-001.
- Compared with DB-SQL-001-pre-commit.
- Changes: Froze SQL checksums and prepared an offline-checked execution configuration, read-only catalog and seed checks, and owner recovery checklist.
- Evidence: Existing migration bytes matched. Offline Prisma validated the execution configuration and schema; focused checks reconcile 413 physical seed rows.
- Previous evidence: Generated migration parity and 232 source plus 181 derived seed rows verified offline.
- Traceability: repository-unit-of-work, development-workflow, QA-100
- Repeated work: Reused PR #13 offline and application verification rather than rerunning comprehensive review.
- Blockers: SQL Server execution, history registration and isolated recovery evidence remain pending separate approval.
- Next action: Review the DB-EXEC-001 owner checklist and approve the isolated target, execution scope and recovery checkpoints.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable
