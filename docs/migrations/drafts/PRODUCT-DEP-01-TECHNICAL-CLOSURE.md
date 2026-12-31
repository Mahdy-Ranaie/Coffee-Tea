# PRODUCT-DEP-01 technical closure

**Technically closed on December 19, 2026.** Target ProductFlow_Dev on c23018\MYSQL. Owner approved the separately pinned Product SQL and manifest on December 19. Owner UAT remains deferred. Execution performed through the established certificate-validated direct-owner SQL Authentication connection in ordinary T-SQL mode, using a single-connection SQL driver as the equivalent batch runner.

## Target, recovery and migration

| Gate                                                                                                                                                               | Actual result                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Direct owner SQL Authentication, instance, database, SQL version and edition, TCP encryption, certificate validation, sysadmin and ownership chaining restrictions | PASS                                                                                                                                                               |
| Qualifying session before execution                                                                                                                                | SPID 71, transaction count/state 0/0, zero other primary sessions and requests                                                                                     |
| Unit predecessor                                                                                                                                                   | Audit 116 applied, exact Unit manifest SHA-256, backup sets 3007/3008 verified in history                                                                          |
| Read-only PRE verifier                                                                                                                                             | 20 complete grids PASS, 9 baseline conditions, 8 module hashes, 34 exact individual grants, three proposed registry records absent, trusted CHECK zero differences |
| Primary DBCC CHECKDB before backup                                                                                                                                 | PASS                                                                                                                                                               |
| Fresh predeployment full COPY_ONLY, CHECKSUM backup                                                                                                                | Set 3009, RESTORE VERIFYONLY WITH CHECKSUM PASS                                                                                                                    |
| Exact approved SQL                                                                                                                                                 | Applied once, deployment audit 191, trusted receipt constraint with 0 differing SMALLINT values                                                                    |
| Initial POST verifier                                                                                                                                              | 20 complete grids PASS, 9 baseline conditions, 11 module hashes, 37 grants, zero unexpected direct/broad grants and three exact registry rows                      |
| Business data parity immediately POST                                                                                                                              | All 12 counts/digests match PRE                                                                                                                                    |
| Primary DBCC CHECKDB after migration                                                                                                                               | PASS                                                                                                                                                               |
| Final target/quiescence                                                                                                                                            | SPID 55, transaction count/state 0/0, zero other primary sessions/requests                                                                                         |
| Final DBCC CHECKDB                                                                                                                                                 | PASS                                                                                                                                                               |
| Final full COPY_ONLY, CHECKSUM backup                                                                                                                              | Set 3010, RESTORE VERIFYONLY WITH CHECKSUM PASS                                                                                                                    |

Backup files:

- PRE: `C:\Program Files\Microsoft SQL Server\MSSQL16.MYSQL\MSSQL\Backup\ProductFlow_Dev_PRODUCTDEP01_Pre_c6efc807c182445787607a121de669b2.bak`
- Final: `C:\Program Files\Microsoft SQL Server\MSSQL16.MYSQL\MSSQL\Backup\ProductFlow_Dev_PRODUCTDEP01_Final_3860f93761ed4fe8b8d03cb465bb6174.bak`

The migration used the existing serializable transaction, an exclusive guarded authorization boundary, individual grants, trusted receipt CHECK replacement, exact POST checks before COMMIT and TRY/CATCH rollback. Backup file verification passed under DB-SIMPLIFY-002. A recovery restore would require its separately approved procedure.

## Affected database objects

- New procedures GWP-034 `guarded.CreateProduct`, GWP-035 `guarded.EditProductMetadata` and GWP-036 `guarded.SetProductPublication`.
- Altered GWP-024 `guarded.RecordVerifiedRejection` and GWP-025 `guarded.ReadOperationReceipt` to extend existing original-procedure mappings for 34–36.
- Replaced and checked the trusted `dbo.guarded_operation_receipts.CK_guarded_receipt_procedure`. Approved physical IDs are 1–8, 11, 12, 14–23, 26–36. Reconciliation IDs exclude 26 per the previously approved boundary. Full 65,536-value comparison returned zero differences.
- Granted three individual object EXECUTE permissions to ProductFlow_GuardedExecutor. Zero unexpected direct or broad grants.
- Added twelve registry records across permissions, trusted_actions, role_permissions and action_endpoints and recorded deployment audit 191.

| Inventory                               | PRE | POST and final |
| --------------------------------------- | --: | -------------: |
| Permissions                             |  49 |             52 |
| Trusted actions                         |  60 |             63 |
| Role permissions                        |  73 |             76 |
| Endpoints                               |  26 |             29 |
| Exact individual guarded EXECUTE grants |  34 |             37 |
| Business tables                         |  42 |             42 |
| Foreign keys                            |  72 |             72 |

## Live technical verification

83/83 targeted assertions passed. Actual authenticated API checks used existing synthetic Admin 1002, protected Super Admin 1001, Seller 2, Accountant 6 and Customer 1006. Anonymous and ungranted roles were denied. Product requests passed strict payload, text and byte-limit validation and independent action checks. Competing state-token writes returned one 200 and one 409. Precommit injection preserved complete data, audit and receipt state. Lost-acknowledgment injection reconciled its original committed result with one audit and receipt.

A rollback-only, newly created Product fixture exercised legacy 16,001-unit descriptions and inactive metadata/publication rules. The priced, active existing synthetic seed Product 10 was unpublished and republished inside the same rollback-only probe. The actual SQL catalog page excluded all three eligible Variant rows while unpublished and restored the original page on republish. An HTTP-visible newly published Product without any Variant remained absent from public catalog results. Neither rollback-only probe persisted business changes, receipts or audits.

The real loopback browser confirmed create, edit, publish and unpublish, with grid and detail refresh after each command. New disposable Product IDs 31 and 33 were both unpublished and had zero incoming Variant or OrderItem references when individually cleaned within serializable test-fixture transactions. The rollback-only Product consumed an identity sequence value with no persisted row. All six synthetic browser/API sign-in sessions were signed out. Zero synthetic Product rows remain.

18/18 original bound receipt reconciliations matched actual outcome, reason and resource ID. Altered digest requests for 34, 35 and 36 each returned CONFLICT. There are exactly 13 applied and 5 rejected Product operation audits, matching all receipt groups. Audit IDs range from 192 through 215 with normal gaps for rolled-back operations. The exact deployed Product audit is 191.

## Final preserved business state

The original 12 business table counts and redacted SHA-256 row digests match PRE, immediate POST and final recovery. The empty inventory_movements table returns a NULL digest with zero rows in all phases. Product/Variant associations, prices, allocations, inventory, order history, Unit and Category values passed parity. No Variant receipt, dependent permission or deferred compatibility/metadata object exists.

## Executed commands and retained evidence

All deployment SQL ran through the qualifying direct-owner connection using the documented ordinary T-SQL batch. The exact pinned migration and read-only verifier bytes were read from their reviewed paths. The local execution harness and redacted result logs preserve every SQL diagnostic and backup command, exact session context, all result grids, hashes and outcomes. Detailed HTTP calls and scoped fixture commands are retained in the live test source and results. Credential values and token/digest binding material are excluded from reports. Temporary test entry files were removed after use.

- `node node_modules/vitest/vitest.mjs run tests/unit/product-dep-01-execution.tmp.test.ts` (two harness-only PRE stops and final successful approved execution).
- `node node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 3022` (temporary hidden process, Product enabled only in its environment, Variant disabled, preview false).
- GET `http://127.0.0.1:3022/api/v1/catalog?page=1&pageSize=10` returned HTTP 200.
- `node node_modules/vitest/vitest.mjs run tests/unit/product-dep-01-live.tmp.test.ts` passed the 83 targeted assertions including the real browser and actual receipt/rollback probes.
- `node node_modules/vitest/vitest.mjs run tests/unit/product-variant-management.test.ts tests/unit/unit-management.test.ts tests/unit/category-management.test.ts tests/unit/catalog-management-read.test.ts tests/unit/catalog-management-preview.test.ts tests/unit/authorization-registry.test.ts tests/unit/guarded-receipt-repository.test.ts tests/unit/guarded-request-digests.test.ts tests/unit/order-catalog-projection.test.ts tests/unit/server-data-grid-refresh.test.ts tests/integration/product-catalog.test.ts` passed 82/82 tests across 11 files.
- Temporary listener closure: checked known launch PID 33548. CIM and taskkill process-tree inspection/termination were denied by the local environment, then Ctrl-C and a targeted Stop-Process on the known review PID closed the listener. Final owner gate observed zero other primary sessions/requests.
- `node node_modules/vitest/vitest.mjs run tests/unit/product-dep-01-final-recovery.tmp.test.ts` passed final digest parity, scope reconciliation, CHECKDB, backup and VERIFYONLY.
- `node node_modules/typescript/bin/tsc --noEmit` passed after removing transient harness files. The earlier parallel TypeScript invocation included the transient live harness and reported two harness-only typing errors. No tracked application source was changed.
- `node scripts/test-report.cjs` validated all 120 QA task references. `node --test scripts/development-efficiency.test.cjs` passed 8/8 tests.
- `npm.cmd run docs:status`, `npm.cmd run docs:code:check`, `node scripts/development-efficiency.cjs --write`, and `node scripts/development-efficiency.cjs --check` synchronize/validate the closure records.

Redacted local evidence paths (ignored under data/local):

- `product-dep-01-execution-20261219.json`, `product-dep-01-execution-20261219.test-source.ts`, and the two preserved PRE harness-stop reports.
- `product-dep-01-live-20261219.json`, `product-dep-01-live-20261219.test-source.ts`, and review listener output/error logs.
- `product-dep-01-final-recovery-20261219.json`, `product-dep-01-final-recovery-20261219.test-source.ts`.
- `product-dep-01-capability-20261219.json`, showing only verified capability and preview flags.

## Deviations, remaining risks and next gate

Two initial client-side PRE assertions treated a SQL BIT as integer 1 and required a nonempty digest for an empty table. Both stopped before backups or migration execution. Actual SQL PRE conditions were passing. Corrected the verification harness to require boolean true and exact zero-count/NULL digest, then ran PRE in the qualifying fresh direct-owner session. The exact SQL, manifest, verifier and mandatory conditions were preserved. The direct driver ordinary T-SQL batch is the established equivalent to manual SSMS, with the same target, recovery, transaction and approval gates. The temporary review listener was closed after successful technical checks.

Verified backup files supply the approved recovery-file evidence under DB-SIMPLIFY-002. A restore would require separate authorization. The existing ignored development configuration now enables PRODUCT_FLOW_PRODUCT_WRITES_ENABLED=1 and keeps PRODUCT_FLOW_VARIANT_METADATA_WRITES_ENABLED=0. Explicit CATALOG_MANAGEMENT_PREVIEW=true and the verified Unit capability are preserved. Live Product capability is available when live mode is selected. Owner UAT remains deferred.

**Next owner gate: VARIANT-DEP-01.** The reviewed Variant metadata execution package remains pending separate authorization. Variant creation/conversion and Product/Variant lifecycle remain gated on their authoritative prerequisites and Unit compatibility maintenance. No Variant execution, additional database creation, Git commit, push, PR, merge or staging/production deployment occurred.

## Recorded artifact checksums

All ten local Product, historical Category and Unit artifact hashes matched before the migration, immediately after POST and at final recovery.

| Artifact                                                                                                         | SHA-256                                                            | Result |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------ |
| [PRODUCT-API-001.sql](PRODUCT-API-001.sql)                                                                       | `aa1f12d13bdb2fd02f120270def80c44d244116a4704edc50e20d4370e1a699c` | PASS   |
| [PRODUCT-API-001.manifest.json](PRODUCT-API-001.manifest.json)                                                   | `120299a83e128f1a31fd6626eca996fb71e6c756bf0bef937d7d655f845726f8` | PASS   |
| [PRODUCT-API-001.owner-verify.sql](PRODUCT-API-001.owner-verify.sql)                                             | `49d56fbf68d4d2298c58f3320fee4aac2607eef18e73a6da018c38e20d486ff7` | PASS   |
| [CATEGORY-API-001.sql](CATEGORY-API-001.sql)                                                                     | `16930544a3eb5dd6bf2385a02ecaa7748edcf1165acb18ea287944eee14092d9` | PASS   |
| [CATEGORY-API-001.manifest.json](CATEGORY-API-001.manifest.json)                                                 | `7825cadab8877f6a5d1eba45a98c7d7f2baac537ae1e7af9b40eed38a64407e5` | PASS   |
| [CATEGORY-API-001.primary-preflight-fix.sql](CATEGORY-API-001.primary-preflight-fix.sql)                         | `98e898977c9d8e40974610a3ef415237511b4001a309dde09cfdc8fd586f090f` | PASS   |
| [CATEGORY-API-001.receipt-constraint-fix-standalone.sql](CATEGORY-API-001.receipt-constraint-fix-standalone.sql) | `d2e4576b913802a7b2406d9af960c02765349a4f497ac0ddbb658e1dfcdc3a40` | PASS   |
| [UNIT-API-001.sql](UNIT-API-001.sql)                                                                             | `3f70b94b4448d84018afcfe99a769d85f59da3109fed313fe22e8c58e4d3d103` | PASS   |
| [UNIT-API-001.manifest.json](UNIT-API-001.manifest.json)                                                         | `7372efd62353f349be95f733392dc9100c230369dc9254c1235d2bda16bbb4c8` | PASS   |
| [UNIT-API-001.owner-verify.sql](UNIT-API-001.owner-verify.sql)                                                   | `97f0267aca1e97e0b1ef5529d384bc7894390e3cba1a2b9f932002124e884732` | PASS   |

## Exact inserted registry IDs

| Operation                  | Permission ID | Action ID | Role-permission ID | Endpoint ID | Result |
| -------------------------- | ------------: | --------: | -----------------: | ----------: | ------ |
| `catalog.products.create`  |            51 |        61 |                 75 |          27 | PASS   |
| `catalog.products.update`  |            53 |        63 |                 77 |          29 | PASS   |
| `catalog.products.publish` |            52 |        62 |                 76 |          28 | PASS   |

## Actual receipt outcome counts

| Procedure ID | Outcome  | Reason    | Count |
| ------------ | -------- | --------- | ----: |
| 34           | applied  | OK        |     2 |
| 34           | rejected | NOT_FOUND |     1 |
| 35           | applied  | OK        |     7 |
| 35           | rejected | CONFLICT  |     2 |
| 35           | rejected | NOT_FOUND |     1 |
| 36           | applied  | OK        |     4 |
| 36           | rejected | CONFLICT  |     1 |

## Final business table digests

| Table               | Final count | Digest                                                             | PRE parity |
| ------------------- | ----------: | ------------------------------------------------------------------ | ---------- |
| products            |           5 | `14DC24B71D00C36003C73C1E3617B37D2CB5A5EC07F67F345BA2CAFCEFF43133` | PASS       |
| product_variants    |          12 | `5FC9EB8D960E6FDB2E99725F377C811B847496DE917520A22D46B249DDC28502` | PASS       |
| variant_units       |          34 | `5A00024953DEC543EE3D734F9A99311EA01EFFD940BF8163CD4473F225E41145` | PASS       |
| product_prices      |          69 | `2EC43824E9545923A1E311B7287A518BF3FF86CD8B91827818AB29043A489566` | PASS       |
| inventory_batches   |          24 | `2C2377E5733E574466D62E90D20C15C5FE3AC838B398A72940471404A6F41D8D` | PASS       |
| inventory_movements |           0 | NULL (empty table)                                                 | PASS       |
| seller_allocations  |          72 | `9B4615A596C1229374B5BD33D81FD78530F989B30BB051DF11F35EDF603987D9` | PASS       |
| orders              |           3 | `77B26708C9C4F22E092112317327D22258D745EBDA83F0815B3D513E9815B517` | PASS       |
| order_revisions     |           4 | `F158D3F0F22C59CCA4A61C0826930EEC799C56DEE6959C0487B7DAEFD3E1E0CA` | PASS       |
| order_items         |          18 | `729289E17383CA94F408E597709CB5D4CA46F73F01F1499BDA329457E4DAAA32` | PASS       |
| units               |           4 | `7661CF6F87971AEA5A6FBA96D7FFDC2D73FD5B30407B692D7074357510E7423C` | PASS       |
| product_categories  |          10 | `33626FC242863B89F5052C9EF903C5B15D8852C812DF87D245A08CFFA9297010` | PASS       |

## Individual live assertion results

|   # | Live assertion                                                                 | Result | HTTP status, where applicable |
| --: | ------------------------------------------------------------------------------ | ------ | ----------------------------- |
|   1 | anonymous Product create denial                                                | PASS   | 401                           |
|   2 | synthetic login 1002                                                           | PASS   | 200                           |
|   3 | normal Admin create                                                            | PASS   | 201                           |
|   4 | fresh stable identity and normalized active unpublished state                  | PASS   | -                             |
|   5 | new Product media key null                                                     | PASS   | -                             |
|   6 | missing Category                                                               | PASS   | 404                           |
|   7 | invalid Category zero                                                          | PASS   | 400                           |
|   8 | empty normalized name                                                          | PASS   | 400                           |
|   9 | overlong normalized name                                                       | PASS   | 400                           |
|  10 | overlong normalized description                                                | PASS   | 400                           |
|  11 | unsupported field active                                                       | PASS   | 400                           |
|  12 | unsupported localized field                                                    | PASS   | 400                           |
|  13 | cross-origin mutation denied                                                   | PASS   | 403                           |
|  14 | client-provided identity denied                                                | PASS   | 400                           |
|  15 | invalid route ID alias                                                         | PASS   | 400                           |
|  16 | missing Product metadata target                                                | PASS   | 404                           |
|  17 | 160 code-unit name and 16000 description accepted                              | PASS   | 200                           |
|  18 | lengths and Category change persisted                                          | PASS   | -                             |
|  19 | omitted description preserved                                                  | PASS   | 200                           |
|  20 | omission retains entire 16000-unit description                                 | PASS   | -                             |
|  21 | stale metadata conflict                                                        | PASS   | 409                           |
|  22 | 128 KiB UTF-8 envelope accepted                                                | PASS   | 200                           |
|  23 | explicit empty description clears text                                         | PASS   | -                             |
|  24 | 128 KiB plus one byte rejected                                                 | PASS   | 400                           |
|  25 | two live competing expected-state writes serialize                             | PASS   | 200, 409                      |
|  26 | publish confirmation endpoint                                                  | PASS   | 200                           |
|  27 | publication toggles only intended field                                        | PASS   | -                             |
|  28 | published Product without sellable Variant remains invisible                   | PASS   | -                             |
|  29 | stale publication conflict                                                     | PASS   | 409                           |
|  30 | unpublish                                                                      | PASS   | 200                           |
|  31 | unpublished persisted                                                          | PASS   | -                             |
|  32 | synthetic login 2                                                              | PASS   | 200                           |
|  33 | Seller create denied                                                           | PASS   | 403                           |
|  34 | Seller metadata denied                                                         | PASS   | 403                           |
|  35 | Seller publication denied                                                      | PASS   | 403                           |
|  36 | synthetic login 6                                                              | PASS   | 200                           |
|  37 | Accountant create denied                                                       | PASS   | 403                           |
|  38 | Accountant metadata denied                                                     | PASS   | 403                           |
|  39 | Accountant publication denied                                                  | PASS   | 403                           |
|  40 | synthetic login 1006                                                           | PASS   | 200                           |
|  41 | Customer create denied                                                         | PASS   | 403                           |
|  42 | Customer metadata denied                                                       | PASS   | 403                           |
|  43 | Customer publication denied                                                    | PASS   | 403                           |
|  44 | synthetic login 1001                                                           | PASS   | 200                           |
|  45 | verified Super Admin metadata authority                                        | PASS   | 200                           |
|  46 | gated POST variants                                                            | PASS   | 404                           |
|  47 | gated PATCH variants/1                                                         | PASS   | 404                           |
|  48 | gated PATCH variants/1/units                                                   | PASS   | 404                           |
|  49 | gated POST variants/1/archive                                                  | PASS   | 404                           |
|  50 | gated POST variants/1/restore                                                  | PASS   | 404                           |
|  51 | gated POST products/31/archive                                                 | PASS   | 404                           |
|  52 | gated POST products/31/restore                                                 | PASS   | 404                           |
|  53 | injected precommit rollback returned failure                                   | PASS   | -                             |
|  54 | rollback preserved complete Product snapshot                                   | PASS   | -                             |
|  55 | rollback preserved exact receipt/audit counts                                  | PASS   | -                             |
|  56 | lost commit acknowledgement reconciles original receipt                        | PASS   | -                             |
|  57 | exactly one committed audit and receipt after lost acknowledgement             | PASS   | -                             |
|  58 | rollback-only legacy description and inactive metadata preserved               | PASS   | -                             |
|  59 | inactive Product publication rejected by actual guarded SQL                    | PASS   | -                             |
|  60 | inactive published Product can be unpublished without restore                  | PASS   | -                             |
|  61 | known synthetic seed provenance confirmed                                      | PASS   | -                             |
|  62 | actual priced/sellable catalog query excludes unpublished synthetic Product    | PASS   | -                             |
|  63 | republish restores same eligible catalog page and price/availability predicate | PASS   | -                             |
|  64 | rollback-only fixture transaction completed                                    | PASS   | -                             |
|  65 | no temporary legacy/publication probe receipts or audits persisted             | PASS   | -                             |
|  66 | synthetic login 1002                                                           | PASS   | 200                           |
|  67 | browser confirmed creation                                                     | PASS   | -                             |
|  68 | browser grid targeted refresh after create                                     | PASS   | -                             |
|  69 | browser confirmed metadata save                                                | PASS   | -                             |
|  70 | browser grid targeted refresh after edit                                       | PASS   | -                             |
|  71 | browser confirmed Publish                                                      | PASS   | -                             |
|  72 | browser detail targeted refresh after Publish                                  | PASS   | -                             |
|  73 | browser confirmed Unpublish                                                    | PASS   | -                             |
|  74 | browser detail targeted refresh after Unpublish                                | PASS   | -                             |
|  75 | browser Product persisted as unpublished                                       | PASS   | -                             |
|  76 | browser sign out                                                               | PASS   | -                             |
|  77 | all committed disposable Products cleaned with zero dependent references       | PASS   | -                             |
|  78 | all actual Product receipts reconcile and altered digests conflict             | PASS   | -                             |
|  79 | synthetic session sign out                                                     | PASS   | -                             |
|  80 | synthetic session sign out                                                     | PASS   | -                             |
|  81 | synthetic session sign out                                                     | PASS   | -                             |
|  82 | synthetic session sign out                                                     | PASS   | -                             |
|  83 | synthetic session sign out                                                     | PASS   | -                             |

## SQL execution and recovery command sequence

### Deployment

Full statements in the redacted execution JSON. The approved SQL and verifier commands refer to their pinned artifact files.

1. Direct owner, target and quiescence
2. Approved predecessor audit and recovery history
3. Read-only PRODUCT-API-001.owner-verify.sql PRE
4. Primary integrity before backup
5. Fresh COPY_ONLY CHECKSUM full backup
6. Backup-file verification
7. Reconcile verified backup history
8. Reconfirm same current quiesced owner session
9. Approved Product session context
10. Execute exact approved PRODUCT-API-001.sql once
11. Select POST verification phase
12. Read-only PRODUCT-API-001.owner-verify.sql POST
13. Primary integrity after migration
14. Verify closed owner transaction

### Final recovery

Full statements in the redacted final recovery JSON.

1. Current final owner gate
2. Final 12 business table counts/digests
3. Final affected audit, receipt and deferred capability inventory
4. Final primary integrity
5. Final COPY_ONLY CHECKSUM full backup
6. Final backup-file VERIFYONLY
7. Final backup history
