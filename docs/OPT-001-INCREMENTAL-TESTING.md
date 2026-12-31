# OPT-001 incremental testing

The [approval index](APPROVAL-INDEX.json) records the sixteen owner-approved OPT-001 tasks and CR-001. CR-001 keeps public registration and initial activation independent of sign-in, puts account management behind current permissions, keeps three verified primary accounts and all seventeen local scenarios, and supersedes previous numeric coverage gates.

| Level | Scope                      |
| ----- | -------------------------- |
| L1    | Small correction           |
| L2    | Component or service       |
| L3    | Business use case          |
| L4    | Integrated milestone       |
| L5    | Comprehensive verification |

[OPT-004 minimum functional delivery](master-prompts/Prompt05-Codex-development-workflow.md#opt-004--minimum-functional-delivery) limits individual checks to the affected approved workflow. Carry forward valid results, keep outstanding live gates open and run release-wide regression and build at the release-candidate checkpoint.

## Incremental prompts and reports

Under SYNC-001, refer to the database synchronization records in `PROJECT-INDEX.json` for affected layers, independent implementation and verification outcomes, and deferred work. The development efficiency report summarizes those records directly.

Reference approval and inventory IDs. State only new changes, constraints and acceptance checks. Retrieve the minimum sufficient requirements, contracts, implementation and verified evidence. Reopen evidence affected by a change.

Record complexity, changes since the linked prior execution, actual evidence, remaining blockers, avoidable repeated work and the next actionable step in the [execution index](DEVELOPMENT-REPORT-INDEX.json). Record input, output and cached input tokens and actual cost only from a named measurement source. Use null for unavailable values. Costs require a currency. Compare costs only when currencies match.

Run `node scripts/development-efficiency.cjs --write` to update the report and `node scripts/development-efficiency.cjs --check` to verify it. Run `node --test scripts/development-efficiency.test.cjs` after changing the report tooling.

The approved incremental testing policy applies to QA-001 and Prompt05. For the remaining v0.1.0-pre.1 delivery, [OPT-005](master-prompts/Prompt04-GitHub-workflow.md#opt-005--consolidated-release-delivery) consolidates verification and delivery. Outside that exception, delivery follows [OPT-003](master-prompts/Prompt04-GitHub-workflow.md#opt-003--parallel-incremental-git-delivery): each independent feature receives its own PR and evidence, with shared prerequisites and valid prior test results reused under OPT-001 and OPT-002.

Under DB-SIMPLIFY-002, reuse verified historical recovery and isolated evidence where applicable. Perform authorized live development checks directly on ProductFlow_Dev with the current backup-file, transaction, rollback and approval safeguards. Additional development databases are no longer a prerequisite to verification.

- Run focused tests during ordinary development. Reuse verified evidence for unaffected behavior and reopen affected cases when their implementation changes.
- Run comprehensive applicable regression at milestone and consolidated delivery gates.
- Measure code coverage when it helps identify verification gaps. Coverage percentages are informational. Add tests for meaningful behavior and regressions, including domain invariants, authentication, authorization and ownership.
- Require passing evidence for 100% of applicable security acceptance criteria and traceable verification for 100% of implemented technical entries.
- Retain useful tests, optional coverage tooling and centralized evidence. Record remaining manual and production verification separately.
