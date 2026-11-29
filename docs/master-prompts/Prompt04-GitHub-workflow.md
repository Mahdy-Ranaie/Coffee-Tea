# Prompt04 — GitHub workflow

Product Flow | Specification v0.0.1 | 2026-11-28 | Proposed baseline for owner review

## 1. Repository and branches

Repository: https://github.com/Mahdy-Ranaie/Coffee-Tea. Main is stable release branch; develop integrates approved work. Start feature/<description> or fix/<description> from current develop. Hotfix/<description> starts from affected main release and is merged back into develop after approval. Retest repo access and inspect branch/head, working tree and current files before each task. Do not overwrite unrelated changes. Never directly push unreviewed changes to main/develop, force-push release branches or commit credentials. Configure branch protection and required checks separately; document if enforcement unavailable.

## 2. Task and release procedure

Review AGENTS.md and use PROJECT-INDEX.json to locate the applicable canonical requirements. Confirm material requirements, implement incrementally, and run the relevant checks. Before requesting commit and push approval for any branch, complete the consolidated documentation and quality gates in Prompt05. Present the reviewed local diff, actual test results and proposed Conventional Commit message.

Explicit owner approval is required before running git commit or git push, creating remote branches or pull requests, merging, or creating release tags. After approval for the reviewed changes, commit and push the feature branch and open a pull request targeting develop as authorized. Passing required checks and separate owner approval are required before merging. Promote develop to main through review and use an annotated vMAJOR.MINOR.PATCH tag when approved. Preserve existing tags and follow reviewed rollback procedures. Use SemVer, Conventional Commits and the npm-generated package-lock.json. CI installs with npm ci.

## 3. Documentation contract

The five approved Markdown master prompts identified in PROJECT-INDEX.json are canonical. Generate their matching DOCX copies from Markdown during the consolidated pre-commit review. Commit implementation changes, the synchronized index and synchronized documentation together. Report the actual validation result.

## 4. Quality gates and review

Run the source documentation ESLint rules and `npm run docs:code:check` with the other local and CI gates. Generate code reference HTML with `npm run docs:code` when needed. Keep generated HTML under the ignored `docs/api-reference/` path.

Require format check, lint, TypeScript typecheck, unit and integration tests, production build and E2E where applicable. While the database freeze is in effect, CI and local checks use synthetic data. Future SQL Server tests need explicit database execution approval and an isolated test instance. Use no production secrets. Report exact commands and outcomes. Review includes changed files, requirements, tests, migration and rollback impact, decisions, risks and blockers. Verify actual push, pull request and CI outcomes after authorization.

Architecture changes update the relevant guides in `docs/architecture/` and the affected canonical prompts. JWT verification tests use generated ephemeral keys. Document snapshot rollback coverage and record real database verification only after tests run against the approved database.

Verify independent staff and customer browser sessions, role and ownership boundaries, and production denial with the development flag set.

When temporary fake business data changes, review the Prompt05 TODO markers and the matching entries in `docs/FAKE-DATA-TRACKING.md` together. Record SQL Server workflow verification in the inventory before removing associated markers or retiring temporary runtime providers.

Verify seller isolation with separate non-admin identities and synthetic runtime files. Exercise confirmation dialogs, cross-session administrator refresh, revision acceptance, FIFO completion, duplicate submission and rollback before handing off order workflow changes.
