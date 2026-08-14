# Changelog

## v1.0.0 - 2026-08-14

### Added

- Final ContractGuard AI workflow from OpenAPI comparison to GitHub draft PR.
- Authentication, password reset, project management, provider and consumer management.
- OpenAPI parsing, versioning, comparison, breaking-change persistence, and findings.
- JavaScript/TypeScript consumer scanner with impact reports.
- Local Ollama agent for impact explanation, repair plan, patch proposal, and test proposal.
- Safe repair validation with isolated workspaces, Docker stages, contract checks, Pact status, and verification.
- GitHub connection, repository sync, analysis workflow, safe branch/commit creation, draft PR creation, webhooks, and check status tracking.
- Dashboard, notifications, activity trail, system health, metrics, and analysis report export.
- Final documentation, demo fixtures, evaluation dataset, release checklist, and local security scan.

### Security

- GitHub token encryption at rest.
- Request IDs, structured logs, and secret redaction.
- Rate limits, upload limits, repository limits, and job caps.
- Path traversal, patch scope, prompt injection, and secret-like patch checks.
- Docker sandbox limits and no automatic production changes.

### Notes

- ContractGuard AI remains local-first and human-controlled.
- The AI layer proposes; deterministic validation and developer review decide.
