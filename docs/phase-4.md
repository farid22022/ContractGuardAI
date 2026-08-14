# Phase 4 - Local AI Repair Proposal

Phase 4 adds a local Ollama agent that explains deterministic consumer impacts and prepares repair proposals for developer review.

## Features

- Local Ollama status detection through `GET /api/ai/status`.
- Configurable model, base URL, timeout, temperature, max agent steps, context size, patch file count, and patch line count.
- Bounded AI workflow with `AiRun` and `AgentTask` records.
- Context collection for contract changes, impacted source snippets, consumer metadata, nearby imports, nearby tests, and project profile.
- Structured AI outputs for impact analysis, repair planning, patch proposal, and test proposal.
- One retry for malformed AI JSON.
- Patch validation for unified diff format, relative paths, affected-file scope, unsafe directories, secret-like files, and original source context.
- Developer approval and rejection workflow with stale proposal detection.
- Read-only proposal UI with diff viewer and test proposals.
- AI run polling and history.

## Database Models

Phase 4 adds:

- `AiRun`
- `AgentTask`
- `RepairProposal`
- `TestProposal`
- `RepairReview`
- `RepairAuditLog`
- `ConsumerProjectProfile`

AI records attach below the existing ownership graph. They do not overwrite `ContractChange`, `ApiUsage`, or `ConsumerImpact`.

## API Endpoints

```text
GET  /api/ai/status
GET  /api/ai/summary
POST /api/impacts/:impactId/ai-analyze
GET  /api/ai-runs/:id
GET  /api/impacts/:impactId/ai-runs
GET  /api/repair-proposals
GET  /api/repair-proposals/:id
POST /api/repair-proposals/:id/approve
POST /api/repair-proposals/:id/reject
GET  /api/repair-proposals/:id/tests
```

All protected resource reads resolve through the authenticated user's project ownership.

## UI

- Dashboard and project dashboard show local AI availability and proposal counts.
- Impact detail pages distinguish Static Analysis from AI Analysis.
- Impact detail pages can start local AI analysis and show run history.
- `/ai-runs/[id]` shows status, model, task results, errors, token metadata, and reproducibility hashes.
- `/repair-proposals/[id]` shows the breaking change, static evidence, AI reasoning, proposed diff, suggested tests, and review controls.
- `/repairs` lists repair proposals.

## AI Workflow

1. Analyze impact.
2. Plan repair.
3. Generate patch.
4. Validate patch.
5. Generate tests.
6. Store proposal.
7. Stop for developer review.

The agent does not run commands and does not modify source files.

## Final Architecture

```text
                ContractGuard
                     |
    ---------------------------------
    |               |               |
  Phase 2         Phase 3         Phase 4
    |               |               |
Contract Diff   AST Scanner     Local Agent
    |               |               |
    |               |         Ollama + Context
    |               |               |
    ------------------- Impact Context
                    |
             AI Agent Workflow
                    |
          Explain | Plan | Patch
                    |
              Test Proposal
                    |
             Developer Review
                Approve/Reject
                    |
              Stored Proposal
                    |
              Future Phase 5
```

Phase 4 keeps three intelligence layers separate:

- Deterministic contract analysis compares OpenAPI versions and identifies breaking contract changes.
- Deterministic code impact analysis uses the TypeScript Compiler API to find consumer files, symbols, properties, and lines.
- Local AI reasoning uses Ollama to explain the known impact and propose repair/test text from bounded context.

The local agent is never asked to detect whether a contract changed or search the repository for usages. It receives the deterministic findings as facts.

## Developer Review Boundary

After approval, the UI displays:

```text
Repair proposal approved.

Patch application and validation are not yet enabled.
```

Approval stores the decision and audit log only. It does not modify the consumer project.

## Acceptance Checklist

- Ollama status handles available, unavailable, model missing, and timeout cases.
- Agent workflow is bounded by max steps and stores task state, errors, hashes, and retry outcomes.
- Context includes contract data, impact data, code snippet, limited related files/tests, profile data, secret filtering, and context size limits.
- Patch proposals must be unified diffs with safe relative paths, matching source context, limited files, limited changed lines, and no secret or traversal paths.
- Review UI shows diff, suggested tests, approve/reject actions, stale warnings, and audit-backed decisions.
- Security boundary is local-only: no cloud AI, commands, automatic patching, git operations, merges, or prompt-injection trust.
- Tests cover mocked AI, structured output failure, malicious patch paths, approval ownership, stale detection, timeout handling, and the read-only approval boundary.

## Testing

The API tests use `MockOllamaClient` fixtures. Covered paths include:

- AI status.
- Unavailable and model-missing status.
- Successful repair proposal generation.
- Approval without source modification.
- Stale proposal detection.
- Timeout persistence.
- Unsafe patch rejection.
- Invalid JSON retry failure.
- Owner-only access for AI runs and repair proposals.

## Known Limitations

- Patch application is not implemented.
- Build and test execution are not implemented.
- Docker validation is not implemented.
- Pact validation is not implemented.
- GitHub PR creation is not implemented.
- AI jobs use a simple in-process queue for the MVP.
