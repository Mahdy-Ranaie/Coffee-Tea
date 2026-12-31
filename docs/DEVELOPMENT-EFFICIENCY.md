# Development efficiency

Generated from the development report and approval indexes.

## Database synchronization

- 1/26 decisions have all applicable layers implemented and verified.
- Pending layers by decision: ADR-01 (8), ADR-02 (7), ADR-03 (10), ADR-04 (17), ADR-05 (17), ADR-06 (17), ADR-07 (3), ADR-08 (15), ADR-09 (15), ADR-10 (17), ADR-11 (17), ADR-12 (1), ADR-13 (2), ADR-14 (7), ADR-15 (10), ADR-16 (14), ADR-17 (10), ADR-18 (8), ADR-19 (10), ADR-20 (9), ADR-21 (17), ADR-22 (15), ADR-23 (14), ADR-24 (17), ADR-26 (5).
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

## ADR-25-editions-offline

- Complexity L2. Approvals ADR-25, OPT-001, OPT-002.
- Compared with DB-EXEC-001-prepared.
- Changes: Allowed SQL Server 2022 Developer and Enterprise on the approved development instance, refreshed generated SQL and checksums, and synchronized the affected prompts and SYNC-001 inventory.
- Evidence: Passed 11 focused Node tests, both SQL generator parity checks and all seven SHA-256 comparisons. Git baseline parity confirmed unchanged physical and seed SQL with 41 tables, 72 foreign keys and 413 rows, unchanged approved ADR and SYNC-001 records, and unchanged QA-002 with all 60 scenarios.
- Previous evidence: Existing migration bytes matched. Offline Prisma validated the execution configuration and schema; focused checks reconcile 413 physical seed rows.
- Traceability: development-workflow, QA-100
- Repeated work: Reused existing application and Prisma schema evidence because only development SQL guards and supporting tooling and documents changed.
- Blockers: SQL Server execution, history registration and runtime QA-002 remain pending separate approval.
- Next action: After separate execution approval, use the DB-EXEC-001 checklist for preflight, backup and runtime verification on the confirmed target.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## ADR-25-pre-commit

- Complexity L2. Approvals ADR-25, OPT-001, OPT-002.
- Compared with ADR-25-editions-offline.
- Changes: Fast-forwarded locally to bc1bb27 with identical tracked trees. Verified the same SHA-256 values for all 35 changed and untracked paths, including six untracked images.
- Evidence: Verified the approved migration guard as the sole migration change, all five target guards, both generators and all seven artifact checksums against the synchronized baseline. Confirmed 41 table definitions, 72 foreign keys, 413 physical seed rows, unchanged fixture inputs, prior ADR and SYNC-001 records, and all 60 QA-002 scenarios. Validated Prompt01 and Prompt05 DOCX generation and OOXML content. Passed isolated offline npm ci, formatting, ESLint, TypeScript, 168 Vitest tests with one worker, QA inventory validation for 120 references and the inward dependency check. Passed the standalone production build and fixture isolation check, then all 30 Chrome Playwright tests with one worker. Stopped the two isolated test listeners after the tests finished so Playwright could exit.
- Previous evidence: Passed 11 focused Node tests, both SQL generator parity checks and all seven SHA-256 comparisons. Git baseline parity confirmed unchanged physical and seed SQL with 41 tables, 72 foreign keys and 413 rows, unchanged approved ADR and SYNC-001 records, and unchanged QA-002 with all 60 scenarios.
- Traceability: development-workflow, QA-008, QA-100
- Repeated work: Reused the 11 passing focused Node tests because the fast-forward preserved all of their inputs.
- Blockers: DOCX visual verification could not complete because the supported renderer dependencies were unavailable. SQL Server execution, history registration, runtime QA-002 and GitHub delivery require separate approval.
- Next action: Review the delivery diff and proposed Conventional Commit message before authorizing any commit.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## EXEC-08-owner-evidence

- Complexity L4. Approvals EXEC-08.
- Compared with ADR-25-pre-commit.
- Changes: Recorded the owner-operated SSMS results, the separate Prisma registration approval, and the secure connection and history checks.
- Evidence: The owner reported successful physical verification, 413 matched seed rows, 104 constraint expression comparisons, 41 identity checks, backup verification, a restore rehearsal and DBCC CHECKDB. Verified Git baseline 6515855a604d20b4848873af7b16f953761598df and the frozen migration SHA-256 offline.
- Previous evidence: Verified the approved migration guard as the sole migration change, all five target guards, both generators and all seven artifact checksums against the synchronized baseline. Confirmed 41 table definitions, 72 foreign keys, 413 physical seed rows, unchanged fixture inputs, prior ADR and SYNC-001 records, and all 60 QA-002 scenarios. Validated Prompt01 and Prompt05 DOCX generation and OOXML content. Passed isolated offline npm ci, formatting, ESLint, TypeScript, 168 Vitest tests with one worker, QA inventory validation for 120 references and the inward dependency check. Passed the standalone production build and fixture isolation check, then all 30 Chrome Playwright tests with one worker. Stopped the two isolated test listeners after the tests finished so Playwright could exit.
- Traceability: development-workflow, QA-100
- Repeated work: Reused the approved ADR-25 and DB-EXEC-001 baseline evidence.
- Blockers: PRODUCT_FLOW_DB_EXEC_URL is unavailable in the execution session. Live target, certificate and migration history remain unverified.
- Next action: No actionable item recorded.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## DB-FIX-001-offline

- Complexity L2. Approvals DB-FIX-001, OPT-001, OPT-002.
- Compared with EXEC-08-owner-evidence.
- Changes: Corrected the Prisma 7.8.0 migration lock provider to mssql and updated its execution checksum, regression assertion and runbook.
- Evidence: Confirmed the provider against Prisma 7.8.0 engine revision 3c6e192761c0362d496ed980de936e2f3cebcd3a. The cached CLI reported the same revision and passed offline schema validation. Eight focused tests and both generator checks passed. Verified all seven checksums and byte parity for the frozen migration, Prisma schema, fixture manifests and all 60 QA-002 scenarios.
- Previous evidence: The owner reported successful physical verification, 413 matched seed rows, 104 constraint expression comparisons, 41 identity checks, backup verification, a restore rehearsal and DBCC CHECKDB. Verified Git baseline 6515855a604d20b4848873af7b16f953761598df and the frozen migration SHA-256 offline.
- Traceability: development-workflow, QA-100
- Repeated work: Reused unaffected application and ADR verification.
- Blockers: Live Prisma migration history and the result of a registration retry remain unverified.
- Next action: Inspect the approved target's migration history read-only before any further history operation.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## DB-FIX-001-pre-commit

- Complexity L2. Approvals DB-FIX-001, OPT-001, OPT-002.
- Compared with DB-FIX-001-offline.
- Changes: Recorded the owner-reported live Prisma status check and synchronized the execution documentation, project report and changelog.
- Evidence: The owner reported that Prisma 7.8.0 migrate status passed the provider check without P3019, connected over TLS, authenticated and found the single unapplied migration 20261201000100_db001_initial. Verified all seven checksums and compared the frozen migration, Prisma schema, fixture inputs and all 60 QA-002 scenarios against Git baseline 6515855.
- Previous evidence: Confirmed the provider against Prisma 7.8.0 engine revision 3c6e192761c0362d496ed980de936e2f3cebcd3a. The cached CLI reported the same revision and passed offline schema validation. Eight focused tests and both generator checks passed. Verified all seven checksums and byte parity for the frozen migration, Prisma schema, fixture manifests and all 60 QA-002 scenarios.
- Traceability: development-workflow, QA-100
- Repeated work: Reused all eight passing focused tests and earlier verification evidence.
- Blockers: Prisma history registration and verification of the recorded checksum remain pending.
- Next action: Review the delivery diff and proposed Conventional Commit message before authorizing staging or commit.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## DB-ACCESS-001-offline

- Complexity L4. Approvals DB-ACCESS-001, OPT-001, OPT-002.
- Compared with DB-FIX-001-pre-commit.
- Changes: Prepared explicit table and column grants for the isolated development runtime identity and generated separate login, role assignment and effective permission verification batches.
- Evidence: The owner confirmed successful migration reconciliation, final backup verification and administrator password rotation. Four focused offline access tests passed for reproducibility, physical table and column scope, protected objects and read-only verification. SQL Server 2022 ScriptDom parsed all three batches and the nested system database probe offline.
- Previous evidence: The owner reported that Prisma 7.8.0 migrate status passed the provider check without P3019, connected over TLS, authenticated and found the single unapplied migration 20261201000100_db001_initial. Verified all seven checksums and compared the frozen migration, Prisma schema, fixture inputs and all 60 QA-002 scenarios against Git baseline 6515855.
- Traceability: development-workflow, repository-unit-of-work, session-authentication, dynamic-authorization, account-provisioning, seller-orders, QA-100
- Repeated work: Reused approved physical schema, frozen execution artifacts and service contract evidence.
- Blockers: Runtime login provisioning, certificate and effective permission checks, enablement and adapter parity remain pending separate approval.
- Next action: Review the permission matrix and resolve the runtime password lifecycle and permission-definition management boundary before authorization.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## DB-ACCESS-001-corrections-offline

- Complexity L4. Approvals DB-ACCESS-001-CORRECTIONS, OPT-001, OPT-002.
- Compared with DB-ACCESS-001-offline.
- Changes: Regenerated access scripts for explicit login policy, dormant maintenance principals, stricter inherited access and database checks, and reduced direct runtime grants. Documented guarded transaction and audit requirements for authority changes, separate maintenance workflows and the controlled password rotation procedure.
- Evidence: Five focused offline access tests passed. SQL Server 2022 ScriptDom parsed all generated batches and the nested probe. The seven frozen checksums, frozen file bytes, prior ADRs and all 60 QA-002 scenario entries matched the baseline.
- Previous evidence: The owner confirmed successful migration reconciliation, final backup verification and administrator password rotation. Four focused offline access tests passed for reproducibility, physical table and column scope, protected objects and read-only verification. SQL Server 2022 ScriptDom parsed all three batches and the nested system database probe offline.
- Traceability: development-workflow, repository-unit-of-work, session-authentication, dynamic-authorization, account-provisioning, seller-orders, QA-100
- Repeated work: Reused approved physical schema, frozen execution artifacts and service contract evidence.
- Blockers: Guarded authority and maintenance operations, live permissions and TLS evidence, password rotation ownership and schedule, and runtime enablement remain pending.
- Next action: Review the corrected offline package and the remaining transaction and isolation gates before runtime provisioning.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## ADR-26-physical-design

- Complexity L4. Approvals ADR-26, OPT-001, OPT-002.
- Compared with DB-ACCESS-001-corrections-offline.
- Changes: Recorded the approved 42-table guarded write target, exact grant delta, deterministic receipt design, transaction and Prisma contracts, and acceptance gates.
- Evidence: The focused synchronization tests passed with 26 ADR records. The offline frozen execution check still reconciles the initial 41 tables, 72 foreign keys and 413 seed rows.
- Previous evidence: Five focused offline access tests passed. SQL Server 2022 ScriptDom parsed all generated batches and the nested probe. The seven frozen checksums, frozen file bytes, prior ADRs and all 60 QA-002 scenario entries matched the baseline.
- Traceability: development-workflow, repository-unit-of-work, session-authentication, dynamic-authorization, account-provisioning, QA-100
- Repeated work: Reused DB-ACCESS-001 offline access and SQL syntax evidence.
- Blockers: Additive migration implementation, adapter integration and live acceptance require separate authorization.
- Next action: Use the approved physical design for the separately authorized implementation.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## DB-R01-final-design

- Complexity L4. Approvals DATABASE-CLOSURE-001, ADR-26, OPT-001, OPT-002.
- Compared with ADR-26-physical-design.
- Changes: DATABASE-CLOSURE-001 freezes work to approved scope across future milestones unless the owner explicitly approves a change. Resolve demonstrated security, integrity and functional blockers, defer nonessential improvements, review affected dependencies and reuse valid evidence. Consolidate documentation and DOCX synchronization at DB-R03. Registered DB-R01 through DB-R08 in the [database closure record](database/DATABASE-CLOSURE-001.md). Finalized the proposed ADR-26 amendment covering F12 through F14 for owner approval.
- Evidence: Focused offline checks verified the project indexes, all seven frozen execution checksums, byte-identical initial migration, 25 GWP IDs, 42-table target and all 60 original QA-002 scenarios.
- Previous evidence: The focused synchronization tests passed with 26 ADR records. The offline frozen execution check still reconciles the initial 41 tables, 72 foreign keys and 413 seed rows.
- Traceability: development-workflow, session-authentication, QA-002, QA-100
- Repeated work: Reused valid ADR-26 and unaffected application verification evidence.
- Blockers: Physical design approval is pending for DB-R01.
- Next action: Obtain owner approval of the ADR-26 amendment, then proceed directly to DB-R02 offline implementation.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## DB-R02-R03-offline

- Complexity L4. Approvals DATABASE-CLOSURE-001, DB-ACCESS-003-FIX, ADR-26, OPT-001, OPT-002.
- Compared with DB-R01-final-design.
- Changes: Completed DB-R01 approval and prepared the 25 guarded procedures, additive schema, permission cutover, and isolated verification scripts. Synchronized Prompt01, Prompt05, the project indexes and the Word copies at the consolidated review boundary.
- Evidence: Focused offline package and regression checks, SQL Server 2022 syntax, Prisma 7.8.0 validation, and Markdown-to-DOCX synchronization passed. The frozen migration and seven hashes, 42-table target and all 60 QA-002 scenarios were verified. Word page-level visual verification was unavailable due to the renderer dependency. The owner accepted the limitation and authorized the reviewed local commit on 2026-12-02.
- Previous evidence: Focused offline checks verified the project indexes, all seven frozen execution checksums, byte-identical initial migration, 25 GWP IDs, 42-table target and all 60 original QA-002 scenarios.
- Traceability: development-workflow, session-authentication, dynamic-authorization, account-provisioning, QA-002, QA-100
- Repeated work: Reused unaffected application and baseline SQL evidence.
- Blockers: Remote Git delivery and DB-R04 isolated deployment require separate approvals.
- Next action: Obtain separate remote Git delivery and DB-R04 execution approvals.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## DB-R04-restore-and-offline-handoff

- Complexity L4. Approvals DATABASE-CLOSURE-001, ADR-26, OPT-001, OPT-002.
- Compared with DB-R02-R03-offline.
- Changes: Recorded the blocked DB-R04 deployment and prepared the independent DB-R05 permission prerequisites and DB-R06 adapter handoff in the [closure record](database/DATABASE-CLOSURE-001.md).
- Evidence: The initialized backup passed RESTORE VERIFYONLY WITH CHECKSUM and was restored into the dedicated isolated database with separate data and log paths. The original database was untouched. The restored database retained all 413 baseline records, with matching per-table counts and digests before and after the rejected migration attempt. DBCC CHECKDB returned no errors. Offline review matched all 25 guarded contracts, procedures and individual grants to the verification script. All seven frozen and six additive checksums match, and all 60 QA-002 scenarios are unchanged.
- Previous evidence: Focused offline package and regression checks, SQL Server 2022 syntax, Prisma 7.8.0 validation, and Markdown-to-DOCX synchronization passed. The frozen migration and seven hashes, 42-table target and all 60 QA-002 scenarios were verified. Word page-level visual verification was unavailable due to the renderer dependency. The owner accepted the limitation and authorized the reviewed local commit on 2026-12-02.
- Traceability: development-workflow, repository-unit-of-work, account-provisioning, session-authentication, dynamic-authorization, QA-002
- Repeated work: Reused completed execution evidence and the approved QA-002 scenarios.
- Blockers: The certificate-validated TCP session failed the original-login guard with error 51300 before the additive transaction. The owner deferred connection troubleshooting to the next execution cycle.
- Next action: No actionable item recorded.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## ADR-26-connection-policy-offline

- Complexity L2. Approvals ADR-26-CONNECTION-POLICY, ADR-26, DATABASE-CLOSURE-001, OPT-001.
- Compared with DB-R04-restore-and-offline-handoff.
- Changes: Aligns ADR-26 and the DB-ACCESS-001 generator and generated owner scripts on local Shared Memory or encrypted TCP. Retains certificate-validated TCP for applications and remote administration, and existing authorization, original-login and isolation checks. Synchronizes Prompt01 and Prompt05 and their Word copies.
- Evidence: Twelve focused tests passed. SQL Server 2022 ScriptDom parsed all nine package SQL files. A transport truth table passed all 64 in-memory cases across eight guards. All seven frozen and six additive checksums match. The 42-table target, 73 foreign keys, 25 procedures and 60 original QA-002 scenarios are preserved.
- Previous evidence: The initialized backup passed RESTORE VERIFYONLY WITH CHECKSUM and was restored into the dedicated isolated database with separate data and log paths. The original database was untouched. The restored database retained all 413 baseline records, with matching per-table counts and digests before and after the rejected migration attempt. DBCC CHECKDB returned no errors. Offline review matched all 25 guarded contracts, procedures and individual grants to the verification script. All seven frozen and six additive checksums match, and all 60 QA-002 scenarios are unchanged.
- Traceability: development-workflow, QA-002
- Repeated work: Reused completed DB-R04 restore and baseline evidence.
- Blockers: The revised package has no live execution evidence. The owner-session check and isolated deployment remain pending. Word page-level rendering is unavailable because the bundled renderer lacks pdf2image. The owner accepted this limitation for the current delivery.
- Next action: Review the connection-policy delivery before the next approved DB-R04 execution cycle.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## GIT-DECOMPOSE-001-delivery-1-preparation-20261221

- Complexity L4. Approvals GIT-DECOMPOSE-001, DB-SIMPLIFY-002, DB-QUERY-001, OPT-001, OPT-002.
- Compared with ADR-26-connection-policy-offline.
- Changes: Preserved original working tree and history; prepared isolated first delivery with recommended strict primary runtime and guarded executor identities, sole development database and query policy and exact migration integrity safeguards.
- Evidence: December 21, 2026: GIT-DECOMPOSE-001 Delivery 1 prepared on feature/db-development-policy at live remote develop d516006, confirmed using git ls-remote without fetch. Full original 330-path snapshot (139 modified, 191 untracked, zero staged), eight separately held files, 263 private ignored paths, 23 committed-history refs verified and original HEAD/index/status unchanged. All 25 preserved SHA-256 pins and non-writing proposed Git filtered blob hashes match; two exact Category attributes and seven exact-path manifest exclusions PASS, all seven JSON parses PASS, adjacent Unit manifest remains checked. Primary ProductFlow_App runtime and ProductFlow_GuardedWriter executor are strictly separated; owner sa rejected through both role URLs and runtime alias; the existing owner administration path remains separate. No DB access. Offline npm ci initially hit Windows ampersand-path lifecycle failure; retry npm ci --offline --ignore-scripts installed 634 packages, direct Prisma 7.8 client generation PASS. 36/36 affected tests across five suites PASS (config, separate pool, receipt, authorization, authentication), 24/24 offline Node tooling tests PASS including seven ADR-26 package assertions on this reconstructed develop baseline. Historical two later-branch ADR-26 failures remain preserved. ESLint, full Prettier, Next typegen, TypeScript, TypeDoc, 15 technical entries/33 use cases and 120 QA references PASS. Production Next build PASS; synthetic fixture isolation checked 66 traces and 1200 artifacts PASS. No live verification or Git commit; original ignored configuration remains unchanged.
- Previous evidence: Twelve focused tests passed. SQL Server 2022 ScriptDom parsed all nine package SQL files. A transport truth table passed all 64 in-memory cases across eight guards. All seven frozen and six additive checksums match. The 42-table target, 73 foreign keys, 25 procedures and 60 original QA-002 scenarios are preserved.
- Traceability: development-workflow, QA-002, QA-047
- Repeated work: Reused completed backlog classification and existing closed database deployment evidence; no live deployment re-verification.
- Blockers: First commit owner approval required. Original owner edits and later feature changes remain preserved. Normal live application operation needs the existing restricted credentials configured privately; no runtime connection attempted. Third historical Category owner-verify-primary SQL has unpinned CRLF bytes and will need an exact-path rule at its own delivery gate; original bytes preserved.
- Next action: Review actual first-delivery diff and focused verification, then obtain explicit commit approval.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## GIT-DELIVERY-007-governance-20261227

- Complexity L2. Approvals GIT-DECOMPOSE-001-PARALLEL, OPT-001, OPT-002, OPT-003, OPT-004.
- Compared with GIT-DECOMPOSE-001-delivery-1-preparation-20261221.
- Changes: Registered independent PR delivery in Prompt04 and permanent minimum functional delivery in Prompt05. Updated the policy references and delivery plan.
- Evidence: GitHub confirmed develop at the PR #26 merge. The isolated worktree uses the same commit. All 385 saved files matched their recorded hashes and 48 active migration pins matched. docs/GIT-DECOMPOSE-001.md
- Previous evidence: December 21, 2026: GIT-DECOMPOSE-001 Delivery 1 prepared on feature/db-development-policy at live remote develop d516006, confirmed using git ls-remote without fetch. Full original 330-path snapshot (139 modified, 191 untracked, zero staged), eight separately held files, 263 private ignored paths, 23 committed-history refs verified and original HEAD/index/status unchanged. All 25 preserved SHA-256 pins and non-writing proposed Git filtered blob hashes match; two exact Category attributes and seven exact-path manifest exclusions PASS, all seven JSON parses PASS, adjacent Unit manifest remains checked. Primary ProductFlow_App runtime and ProductFlow_GuardedWriter executor are strictly separated; owner sa rejected through both role URLs and runtime alias; the existing owner administration path remains separate. No DB access. Offline npm ci initially hit Windows ampersand-path lifecycle failure; retry npm ci --offline --ignore-scripts installed 634 packages, direct Prisma 7.8 client generation PASS. 36/36 affected tests across five suites PASS (config, separate pool, receipt, authorization, authentication), 24/24 offline Node tooling tests PASS including seven ADR-26 package assertions on this reconstructed develop baseline. Historical two later-branch ADR-26 failures remain preserved. ESLint, full Prettier, Next typegen, TypeScript, TypeDoc, 15 technical entries/33 use cases and 120 QA references PASS. Production Next build PASS; synthetic fixture isolation checked 66 traces and 1200 artifacts PASS. No live verification or Git commit; original ignored configuration remains unchanged.
- Traceability: development-workflow, QA-002
- Repeated work: Reused the approved delivery allocation and prior application evidence.
- Blockers: The governance commit needs separate owner approval. Live verification requires restricted runtime settings.
- Next action: Review the staged policy package and obtain local commit approval.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## GIT-DELIVERY-011-20261228

- Complexity L2. Approvals GIT-DELIVERY-011, STATUS-0022-PRIMARY-EXECUTION, OPT-001, OPT-002, OPT-003, OPT-004.
- Compared with GIT-DELIVERY-007-governance-20261227.
- Changes: Closed PROJECT-ISOLATION-001 as contextual contamination only. Three unrelated prompts had no attributable Coffee-Tea technical impact. Preserved all 447 local paths. Reconciled the governance merge and isolated the Customer status contract from subsequent changes.
- Evidence: The isolated branch passed 13 focused tests and two physical key tests, scoped ESLint, TypeScript, TypeDoc, index validation and prompt synchronization. The Windows path interrupted the npm hook. The locked install with scripts disabled, direct Argon2 binding load and Prisma generation passed. The original 0020, 0021 and 0022 hashes matched. The first type check identified three raw label lookups. The corrected provisioning views passed the affected checks. PR #27 matched the approved 14-file tree and Foundation quality checks passed. GIT-DELIVERY-010 approved PR creation only. GIT-DELIVERY-011 records retrospective merge acceptance. docs/GIT-DECOMPOSE-001.md docs/database/STATUS-001-004.md
- Previous evidence: GitHub confirmed develop at the PR #26 merge. The isolated worktree uses the same commit. All 385 saved files matched their recorded hashes and 48 active migration pins matched. docs/GIT-DECOMPOSE-001.md
- Traceability: development-workflow, QA-002
- Repeated work: Reused the accepted deployment and regression evidence. No database or live application execution.
- Blockers: Restricted runtime verification and owner UAT remain pending.
- Next action: Obtain separate owner approval for the local Customer status commit.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## GIT-DELIVERY-019-20261229

- Complexity L2. Approvals GIT-DELIVERY-019, RBAC-BUG-001, RBAC-BUG-001-0023-PRIMARY-EXECUTION, OPT-001, OPT-002, OPT-003, OPT-004.
- Compared with GIT-DELIVERY-011-20261228.
- Changes: Prepared Delivery 04 on fix/rbac-role-regrant from the PR #28 merge. Included historical 0019, applied 0023, the existing regrant tests and related evidence. The existing application adapter uses GWP-021 for grant and revoke.
- Evidence: Five regrant, ten dynamic authorization, seven receipt and thirteen restricted connection and pool tests passed. TypeScript, scoped ESLint, formatting, documentation and existing DOCX synchronization passed. Verified the 0019 and 0023 artifact hashes and retained the 0022 Customer dependency. The locked install used disabled lifecycle scripts for the Windows path. Direct Argon2 binding and Prisma generation passed. docs/database/ADR-24-TYPE-CLASSIFICATION.md docs/GIT-DECOMPOSE-001.md
- Previous evidence: The isolated branch passed 13 focused tests and two physical key tests, scoped ESLint, TypeScript, TypeDoc, index validation and prompt synchronization. The Windows path interrupted the npm hook. The locked install with scripts disabled, direct Argon2 binding load and Prisma generation passed. The original 0020, 0021 and 0022 hashes matched. The first type check identified three raw label lookups. The corrected provisioning views passed the affected checks. PR #27 matched the approved 14-file tree and Foundation quality checks passed. GIT-DELIVERY-010 approved PR creation only. GIT-DELIVERY-011 records retrospective merge acceptance. docs/GIT-DECOMPOSE-001.md docs/database/STATUS-001-004.md
- Traceability: dynamic-authorization, QA-031
- Repeated work: Reused the deployed 0023 and owner-accepted ASN-UAT-05 evidence. No live SQL verification or migration replay.
- Blockers: Restricted runtime verification, broader owner UAT and separate delivery approvals remain pending.
- Next action: Obtain separate owner approval for the local role regrant commit.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable

## GIT-DELIVERY-024-20261231

- Complexity L2. Approvals GIT-DELIVERY-024, ACC-D01, NAV-DEP-06, NAV-DEP-07, OPT-001, OPT-002, OPT-003, OPT-004.
- Compared with GIT-DELIVERY-019-20261229.
- Changes: Prepared Delivery 05 from the PR #29 merge. Preserved the existing account implementation and included the historical 0024 and applied 0027 artifacts, shared deployment record and batch-boundary test.
- Evidence: Seven focused suites passed 55/55. TypeScript, scoped ESLint, formatting and documentation checks passed. The locked offline install used disabled lifecycle scripts for the Windows path. Direct Argon2 binding and Prisma generation passed. Nine SQL and catalog fingerprints matched. The 0027 static review confirmed role eligibility, verified mobile proof boundaries, guarded pending restoration, audit and receipt handling. The approved 0024 replacement differs only by one GO separator. docs/use-cases/UC-005-account-provisioning.md docs/migrations/drafts/0024-0025-PRIMARY-DEPLOYMENT.md
- Previous evidence: Five regrant, ten dynamic authorization, seven receipt and thirteen restricted connection and pool tests passed. TypeScript, scoped ESLint, formatting, documentation and existing DOCX synchronization passed. Verified the 0019 and 0023 artifact hashes and retained the 0022 Customer dependency. The locked install used disabled lifecycle scripts for the Windows path. Direct Argon2 binding and Prisma generation passed. docs/database/ADR-24-TYPE-CLASSIFICATION.md docs/GIT-DECOMPOSE-001.md
- Traceability: account-provisioning, QA-062
- Repeated work: Reused NAV-DEP-07 deployment and recovery evidence. No SQL execution or live application verification.
- Blockers: The next navigation delivery owns 0025 and 0026 and the catalog payload. Assisted activation stays disabled. Restricted runtime verification and broader owner UAT remain pending.
- Next action: Obtain separate local commit approval for the account lifecycle package.
- Measurement source: Unavailable
- input tokens: Unavailable
- output tokens: Unavailable
- cachedInput tokens: Unavailable
- Actual cost: Unavailable
