# ContractGuard AI Production Hardening

Phase 9 hardens the MVP around the core production boundary: repository code and AI output are untrusted until deterministic policy and sandbox validation pass.

## Security Controls

- Application sessions use HttpOnly cookies with Secure enabled in production.
- Login, registration, password reset, GitHub actions, AI analysis, validation, and PR creation are throttled.
- Password reset stores only SHA-256 token digests with expiry and one-time-use timestamps.
- GitHub token fields are encrypted at rest with `ENCRYPTION_KEY` and are never returned by connection APIs.
- Webhook signatures are verified with `GITHUB_WEBHOOK_SECRET`, and delivery IDs are deduplicated.
- API errors include safe error codes and request IDs, without leaking stack traces to users.
- Request logs are structured JSON and redact password, token, secret, private-key, and database URL patterns.
- AI prompts label repository code as untrusted data, and AI patches are rejected for traversal, protected paths, unsupported file types, oversized diffs, and secret-like content.

## Reliability Controls

- GitHub analyses and validation runs enforce per-user and per-project active job limits.
- In-process validation queue exposes active/queued/concurrency metrics.
- Startup recovery marks stale validation runs and timed-out GitHub analyses as failed instead of leaving them active forever.
- Draft PR creation is idempotent per repair run and is allowed only from verified sandbox validation.
- Validation cleanup removes Docker containers and temporary workspaces in a `finally` path.

## Sandbox Controls

- Validation runs in Docker, not the API process.
- Containers use configurable memory, CPU, process, timeout, and network settings.
- Default validation network is disabled with `VALIDATION_ALLOW_INSTALL_NETWORK=false`.
- Dependency installation runs inside the sandbox with `--ignore-scripts`.
- Workspaces exclude `.git`, `node_modules`, build outputs, caches, Dockerfiles, compose files, and secret-like files.

## Performance Controls

- Workflow list endpoints use `limit` and `offset` pagination with safe defaults.
- Scanner ignores heavy directories and only scans supported JS/TS source extensions.
- Scanner file count, file size, archive size, archive entry count, and uncompressed archive size are bounded.
- GitHub repository file listing is capped with `MAX_REPOSITORY_FILES`.
- Dashboard queries use targeted `take` limits and database indexes for common status/project/history lookups.

## Observability

- `GET /api/health` reports liveness.
- `GET /api/health/ready` verifies database readiness and queue availability.
- `GET /api/health/system` is authenticated and reports backend, database, queue, Docker, Ollama, GitHub, and storage status.
- `GET /api/metrics` is authenticated and reports analysis success rate, repair validation success rate, average durations, breaking changes, PR success, and queue length.
- The web dashboard includes `/system` for developer diagnostics.

## Deployment Notes

- Set `NODE_ENV=production`, `JWT_SECRET`, `ENCRYPTION_KEY`, `DATABASE_URL`, and `FRONTEND_URL` through your deployment secret manager.
- Keep MySQL, Redis or future queue services, Ollama, and Docker access internal-only.
- Terminate HTTPS at a reverse proxy and forward only the frontend and API ports.
- Do not expose Ollama or the database to the public Internet.
- Run `pnpm db:migrate`, `pnpm --filter api build`, and `pnpm --filter web build` before promotion.
- Keep `pnpm-lock.yaml` committed and avoid regenerating dependencies during production deployment.
