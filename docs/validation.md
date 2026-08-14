# Validation

Phase 5 validation is a staged repair verification workflow.

## Stages

- Setup: copy the consumer into an isolated workspace.
- Install: install dependencies inside Docker with lifecycle scripts disabled.
- Baseline: optionally run pre-patch checks inside Docker.
- Patch: validate and apply the approved unified diff to the copied workspace.
- Typecheck: run `typecheck` or local TypeScript when detected.
- Lint: run `lint` when configured.
- Test: run `test` when configured.
- Build: run `build` when configured.
- Contract test: generated OpenAPI-focused schema check.
- Pact test: runs only when Pact is already configured.
- Post-scan: re-check the repaired workspace for the original affected property.
- Verify: compute deterministic pass/partial/fail status and score.

## Reports

`GET /api/repair-runs/:id/report` returns a JSON report containing patch status, validation statuses, post-repair scan status, score, and stage summaries.

## Mock Mode

Tests use `VALIDATION_MOCK_DOCKER=1` and do not require Docker. `VALIDATION_MOCK_MODE` supports deterministic failure cases such as `docker-unavailable`, `timeout`, `test-failure`, `build-failure`, and `contract-failure`.
