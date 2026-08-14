# Architecture

ContractGuard AI v1.0.0 is a pnpm monorepo with a Next.js frontend, NestJS backend, shared TypeScript package, Prisma-managed MySQL database, deterministic OpenAPI comparison, JavaScript/TypeScript scanner, local Ollama agent, Docker validation workflow, and GitHub draft PR automation.

## System View

```mermaid
flowchart TD
  Dev[Developer] --> Web[Next.js Frontend]
  Web --> Api[NestJS API]
  Api --> Db[(MySQL)]
  Api --> Diff[OpenAPI Diff Engine]
  Api --> Scan[JS/TS Consumer Scanner]
  Api --> Agent[Local Ollama Agent]
  Api --> Validation[Docker Validation]
  Api --> GitHub[GitHub Integration]
  Diff --> Context[Impact Context]
  Scan --> Context
  Context --> Agent
  Agent --> Proposal[Repair Proposal + Test Proposal]
  Proposal --> Validation
  Validation --> Approval[Developer Approval]
  Approval --> GitHub
```

## Layers

```text
Presentation: Next.js App Router, Tailwind, TanStack Query
API: NestJS modules, DTO validation, guards, filters, request logging
Data: Prisma and MySQL
Deterministic core: OpenAPI parser, comparator, scanner, patch validator
Agentic layer: Ollama explanation, plan, patch, test proposal
Validation layer: Docker sandbox, typecheck, tests, build, contract checks, Pact
Repository layer: GitHub connection, branches, commits, draft PRs, webhooks
Operations layer: health, metrics, notifications, activity, reports
```

## Deterministic Core

The deterministic core never uses AI. It:

- Parses OpenAPI JSON/YAML.
- Normalizes and hashes specifications.
- Compares versions.
- Classifies breaking and non-breaking changes.
- Scans JS/TS consumer code without executing it.
- Finds endpoint, request property, response property, and enum usages.
- Validates proposed patches before any workspace modification.

## Agentic Layer

The AI agent receives bounded context produced by deterministic systems:

```text
Contract change facts
+ Consumer impact facts
+ Relevant source snippet
+ Project profile
= Local AI explanation, repair plan, patch proposal, test proposal
```

The agent never runs shell commands, writes files, creates commits, pushes branches, opens PRs, merges PRs, or deploys code.

## Validation Layer

Validation starts only after developer approval. The original consumer project is not modified.

```text
Approved proposal -> copied workspace -> patch policy -> patch apply -> Docker stages -> post-scan -> verification
```

Validation stages include baseline, install, lint, typecheck, tests, build, contract test, optional Pact, post-repair scan, and cleanup.

## GitHub Workflow

```text
Verified repair
  -> active GitHub connection
  -> connected consumer repository
  -> current source still matches validated source
  -> safe repair branch
  -> atomic commit
  -> draft pull request
```

ContractGuard never writes to the base branch and never merges pull requests.

## Security Boundaries

- Browser never receives password hashes, raw GitHub tokens, or JWT secrets.
- Cookies are HTTP-only and secure in production.
- CORS is allowlisted.
- GitHub tokens are encrypted at rest.
- Webhooks are signed and deduplicated.
- AI output is untrusted text.
- Patch paths and repository paths are revalidated.
- Docker validation uses resource limits and isolated workspaces.

## Final Product Workflow

```mermaid
flowchart TD
  A[Login] --> B[Connect GitHub or Local Project]
  B --> C[Register API Provider]
  C --> D[Register Consumer]
  D --> E[Upload or Detect OpenAPI Contract]
  E --> F[Compare API Versions]
  F --> G[Detect Breaking Changes]
  G --> H[Find Affected Consumer Code]
  H --> I[AI Impact Analysis]
  I --> J[AI Repair Proposal]
  J --> K[Generate Contract Test]
  K --> L[Run Validation in Docker]
  L --> M[Show Results]
  M --> N[Developer Approval]
  N --> O[Create Draft GitHub PR]
  O --> P[Human Review]
  P --> Q[Merge Outside ContractGuard]
```
