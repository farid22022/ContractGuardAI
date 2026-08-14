# ContractGuard AI

ContractGuard AI is a local-first developer platform that detects breaking REST/OpenAPI contract changes, traces the impact into JavaScript/TypeScript consumers, asks a local Ollama coding agent to propose a repair, validates the proposal in an isolated Docker workflow, and lets the developer create a controlled GitHub draft pull request.

The central rule is:

```text
AI proposes -> System validates -> Developer approves -> GitHub PR -> Human merges
```

ContractGuard never automatically merges or deploys production changes.

## Problem

API providers often evolve faster than their consumers. A removed field, stricter request body, changed enum, or renamed endpoint can break a frontend or service after deployment. Manual review of OpenAPI diffs and downstream code usage is slow and easy to miss.

## Solution

ContractGuard combines deterministic analysis with a bounded local AI workflow:

- OpenAPI parsing and version comparison find contract changes.
- A TypeScript/JavaScript scanner finds affected consumer files and lines.
- Ollama explains the impact and proposes a focused patch and contract test.
- Docker validation checks the approved proposal in an isolated workspace.
- GitHub integration creates a draft PR only after validation and developer approval.

## Features

- Email/password authentication with HTTP-only sessions and password reset flow.
- Project, provider, consumer, contract, finding, analysis, repair, validation, and pull request dashboards.
- OpenAPI 3.0/3.1 upload, normalization, hashing, versioning, and comparison.
- Breaking-change rules for endpoints, methods, parameters, request bodies, responses, schemas, enums, security, and servers.
- JavaScript/TypeScript scanner for fetch, axios, custom clients, property usage, destructuring, optional chaining, request bodies, and enum usage.
- Local Ollama agent for impact explanation, repair planning, patch proposal, and test proposal.
- Patch safety validation with path, scope, size, context, and secret checks.
- Docker validation workflow with typecheck, lint, tests, build, contract test, Pact detection, post-repair scan, and verification records.
- GitHub App style connection, repository sync, branch selection, safe repair branch creation, atomic commit creation, draft PR creation, webhook signature verification, CI status tracking, and audit records.
- System health, metrics, notifications, activity trail, and exportable analysis reports.

## Architecture

```text
Next.js UI
   |
NestJS API
   |
MySQL + Prisma
   |
OpenAPI diff + TS scanner + Ollama agent + Docker validation + GitHub workflow
```

The deterministic core owns contract detection, source scanning, patch validation, sandbox validation, and ownership checks. The AI layer only explains known facts and drafts candidate repairs.

## Tech Stack

- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS, TanStack Query, Axios, Lucide React.
- Backend: NestJS, TypeScript, Prisma, MySQL, js-yaml, TypeScript Compiler API.
- AI: Local Ollama, default model `qwen2.5-coder:3b`.
- Validation: Docker, Node validator image, TypeScript/build/test/Pact stages.
- GitHub: GitHub App style installation flow and mock mode for local demos.

## Installation

Requirements:

- Node.js 22 or newer
- pnpm 10 or newer
- MySQL 8 or compatible
- Docker Desktop for real validation
- Ollama for real local AI analysis

Set up:

```bash
pnpm install
cp .env.example .env
pnpm db:migrate
pnpm db:seed
```

Update `.env` with your local database password, a long `JWT_SECRET`, and a long `ENCRYPTION_KEY`.

## Running Locally

```bash
pnpm dev
```

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:4000`
- API base: `http://localhost:4000/api`
- Health: `http://localhost:4000/api/health`

Seeded local account:

- Email: `demo@contractguard.local`
- Password: `demo-password`

## Demo

The stable local demo uses:

- Provider specs: `fixtures/demo/provider/openapi-v1.yaml` and `fixtures/demo/provider/openapi-v2.yaml`
- Consumer code: `fixtures/demo/consumer/src/components/Profile.tsx`

Scenario:

```diff
- user.email
+ user.primaryEmail
```

ContractGuard should detect the removed `email` property, identify the consumer file, generate an AI repair proposal, validate the approved repair, and prepare a draft PR in mock GitHub mode.

## Useful Commands

```bash
pnpm dev
pnpm build
pnpm lint
pnpm test
pnpm check
pnpm security:scan
pnpm evaluate
pnpm release:audit
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

## Evaluation

Phase 10 includes a controlled evaluation dataset at `fixtures/evaluation/phase10-scenarios.json`.

Run:

```bash
pnpm evaluate
```

The script validates the dataset and writes `docs/generated/phase10-evaluation-results.md`. Live AI accuracy, Docker validation time, and large-repository benchmarks should be measured on the target machine and recorded without fabricated values.

## Documentation

Start with:

- `docs/setup.md`
- `docs/architecture.md`
- `docs/api.md`
- `docs/database.md`
- `docs/security.md`
- `docs/testing.md`
- `docs/evaluation.md`
- `docs/deployment.md`
- `docs/demo.md`
- `docs/final-report.md`
- `docs/presentation.md`
- `docs/limitations.md`
- `docs/future-work.md`

## Security

ContractGuard uses local-first AI, HTTP-only cookies, bcrypt password hashes, scoped backend ownership checks, encrypted GitHub tokens, signed GitHub webhooks, rate limits, upload limits, secret redaction, path traversal protections, patch policy checks, and Docker sandbox constraints.

Run the local repository secret scan:

```bash
pnpm security:scan
```

## Limitations

ContractGuard supports REST/OpenAPI and JavaScript/TypeScript consumers. Highly dynamic endpoint construction, runtime-generated clients, semantic renames, and broad multi-language support are documented as future work.

## Release

Version: `1.0.0`

Final release readiness command:

```bash
pnpm release:audit
```

## License

MIT. See `LICENSE`.
