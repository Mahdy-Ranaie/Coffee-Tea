# Prompt04 — GitHub workflow

Product Flow | Specification v0.0.1 | 2026-11-28 | Proposed baseline for owner review

## 1. Repository and branches

Repository: https://github.com/Mahdy-Ranaie/Coffee-Tea. Main is stable release branch; develop integrates approved work. Start feature/<description> or fix/<description> from current develop. Hotfix/<description> starts from affected main release and is merged back into develop after approval. Retest repo access and inspect branch/head, working tree and current files before each task. Do not overwrite unrelated changes. Never directly push unreviewed changes to main/develop, force-push release branches or commit credentials. Configure branch protection and required checks separately; document if enforcement unavailable.

## 2. Task and release procedure

Review AGENTS.md and the five prompts, confirm material requirements, implement incrementally, and run the relevant checks. Synchronize the canonical Markdown, generated DOCX copies, CHANGELOG.md and relevant docs. Present the reviewed local diff and actual test results before requesting approval.

Explicit owner approval is required before running git commit or git push, creating remote branches or pull requests, merging, or creating release tags. After approval for the reviewed changes, commit and push the feature branch and open a pull request targeting develop as authorized. Passing required checks and separate owner approval are required before merging. Promote develop to main through review and use an annotated vMAJOR.MINOR.PATCH tag when approved. Preserve existing tags and follow reviewed rollback procedures. Use SemVer, Conventional Commits and the npm-generated package-lock.json. CI installs with npm ci.

## 3. Documentation contract

Canonical paths: docs/master-prompts/Prompt01-Project-initialization.md, Prompt02-Reference-design.md, Prompt03-Homepage.md, Prompt04-GitHub-workflow.md, Prompt05-Codex-development-workflow.md, with matching .docx copies. Root AGENTS.md references all five. Maintain README.md, CHANGELOG.md, docs/MEDIA-FILES.md, and package.json when initialized. Generate Word copies from Markdown; never independently edit generated copies. For every development change review all five prompts, update affected requirements and implementation status, regenerate affected DOCX, record changelog and include them in same PR/commit set. If no specification changed, explicitly document review and why no prompt edit is necessary. Keep implementation status distinct from planned requirements. Validate generated copies and do not claim synchronization if generation fails.

## 4. Quality gates and review

Require format check, lint, TypeScript typecheck, unit and integration tests, production build and E2E where applicable. While the database freeze is in effect, CI and local checks use synthetic data. Future SQL Server tests need explicit database execution approval and an isolated test instance. Use no production secrets. Report exact commands and outcomes. Review includes changed files, requirements, tests, migration and rollback impact, decisions, risks and blockers. Verify actual push, pull request and CI outcomes after authorization.

Architecture changes update the relevant guides in `docs/architecture/` and the affected canonical prompts. JWT verification tests use generated ephemeral keys. Document snapshot rollback coverage and record real database verification only after tests run against the approved database.

Verify direct staff access and the sign-in redirect against the local development server. Verify staff access is denied in a production build with the development flag explicitly set.

When temporary fake business data changes, review the Prompt05 TODO markers and the matching entries in `docs/FAKE-DATA-TRACKING.md` together. Record SQL Server workflow verification in the inventory before removing associated markers or retiring temporary runtime providers.

Verify seller isolation with separate non-admin identities and synthetic runtime files. Exercise confirmation dialogs, cross-session administrator refresh, revision acceptance, FIFO completion, duplicate submission and rollback before handing off order workflow changes.
