# Phase 5 - Safe Repair Validation

Phase 5 turns an approved repair proposal into an isolated validation run. It does not modify the original consumer project, commit, push, merge, deploy, or create pull requests.

## Workflow

```text
Approved proposal
Temporary workspace
Patch validation
Patch application
Docker sandbox
Typecheck / lint / tests / build
Contract test / Pact test
Post-repair scan
Repair verification
Developer review
```

Only `RepairProposal.status = APPROVED` can start validation. Proposed, rejected, stale, invalid, and superseded proposals are rejected.

## Database Models

Phase 5 adds:

- `RepairRun`
- `ValidationRun`
- `ValidationResult`
- `ValidationArtifact`
- `PatchApplication`
- `BaselineValidation`
- `PactValidation`
- `RepairVerification`
- `RepairImpactResult`
- `ValidationAuditLog`

Every validation record resolves through project ownership.

## Safety

- The original repository is never patched.
- `.git`, `node_modules`, `.env`, keys, credentials, Dockerfiles, Compose files, and build directories are excluded from workspaces.
- Patches are parsed and applied by controlled TypeScript code, not by `git apply`.
- Docker containers are created with labels, non-root user, memory/CPU/PID limits, no privileged mode, and no Docker socket mount.
- Commands are allowlisted by stage: install, typecheck, lint, test, build, contract test, Pact test.
- Logs are size-limited and secret-redacted before storage.

## Verification

Verification is deterministic. AI does not decide whether validation passed.

Default required checks:

- Typecheck
- Build
- Contract test

Tests are optional by default. Pact is optional and skipped unless the consumer already configures Pact dependencies and a `pact:test` script.

## API

```text
GET  /api/validation/docker/status
POST /api/repair-proposals/:id/validate
GET  /api/repair-proposals/:id/repair-runs
GET  /api/repair-runs
GET  /api/projects/:projectId/repair-runs
GET  /api/repair-runs/:id
GET  /api/repair-runs/:id/report
POST /api/repair-runs/:id/cancel
```

## UI

- `/validation` lists all repair validation runs with filters and search.
- `/repair-runs/[id]` shows stage progress, logs, patch result, post-scan result, score, and JSON report.
- `/repair-proposals/[id]` can start validation after approval.
- `/projects/[projectId]/repairs` shows project repair history.

## Final Architecture

```text
Breaking Change
Consumer Impact
Local AI Agent
Repair Proposal
Developer Approval
Safe Repair Engine
  Workspace
  Patch Validation
  Patch Application
Docker Sandbox
  Typecheck
  Tests
  Build
Contract Testing
Pact Test
Post-Repair AST Scan
Repair Verification
  VERIFIED / PARTIALLY_VERIFIED / FAILED
```

## Limitations

GitHub branch creation, commits, draft pull requests, automatic PR updates, merge protection, and production deployment belong to later phases.
