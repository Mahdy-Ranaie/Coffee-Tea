# Product Flow — agent instructions
Read all five canonical Markdown master prompts in docs/master-prompts before any task:
- Prompt01-Project-initialization.md (business, data, architecture)
- Prompt02-Reference-design.md (UI, performance, media)
- Prompt03-Homepage.md (routes, layouts, workflows)
- Prompt04-GitHub-workflow.md (branch, CI, release, documentation)
- Prompt05-Codex-development-workflow.md (engineering and tests)

Implement incrementally. Ask about material ambiguities; disclose independent choices. All mutations require reusable confirmation, schema-aligned server validation and authorization. Do not reload the whole page or trust client permission decisions. Review all prompts for every change; update affected canonical Markdown, regenerate matching Word files (`node scripts/generate-master-prompts.cjs`), verify with `--check`, update CHANGELOG.md and relevant docs, run applicable quality gates, commit and push feature branch, and open PR to develop for owner review. Never merge without owner approval; no secrets or real customer data in repository. Specifications are planned, not evidence of implementation.
