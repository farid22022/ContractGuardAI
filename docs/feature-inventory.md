# Feature Inventory

ContractGuard AI v1.0.0 is feature-frozen around REST/OpenAPI, JavaScript/TypeScript consumers, GitHub, Ollama, Pact, Docker, MySQL, NestJS, and Next.js.

## Authentication

- Register
- Login
- Logout
- HTTP-only session cookie
- Password hashing
- Password reset request and reset
- Auth rate limiting

## Project Management

- Create, list, update, and delete projects
- Project dashboard
- Project settings
- Project health status
- Activity trail
- Notifications

## GitHub

- GitHub connection and mock connection
- Repository synchronization
- Repository detail
- Branch listing
- Repository file listing with limits
- Provider/consumer repository linking
- GitHub analysis workflow
- Verified repair branch creation
- Atomic commit creation
- Draft pull request creation
- Duplicate PR prevention
- Webhook signature verification and delivery dedupe
- CI/check status storage

## API Contracts

- OpenAPI JSON/YAML upload
- OpenAPI 3.0 and 3.1 parsing
- External reference blocking
- Contract version management
- Hash-based duplicate detection
- Contract comparison
- Findings for breaking changes

## Breaking Changes

- Removed endpoint or method
- Added required parameter
- Parameter type, nullability, and enum changes
- Request property removal, type change, required change, enum change, and content type change
- Response removal, property removal, type change, nullability change, required change, enum change, and content type change
- Schema property and required-field changes
- Security requirement changes
- Server, operation ID, and tag changes

## Consumer Analysis

- Local directory scan
- ZIP scan with traversal protection
- JavaScript, TypeScript, JSX, and TSX files
- fetch and axios detection
- Custom API client detection
- Endpoint usage detection
- Request property usage detection
- Response property usage detection
- Destructuring, optional chaining, and element access
- Enum usage detection
- File, line, column, snippet, and confidence recording

## AI

- Ollama status check
- Impact explanation
- Repair planning
- Patch proposal
- Test proposal
- Output schema validation
- Prompt injection guardrails
- Patch path, size, scope, context, and secret validation
- Developer approval and rejection

## Validation

- Isolated repair workspace
- Safe patch application
- Docker or mock Docker execution
- Baseline checks
- Typecheck, lint, tests, build, contract test, Pact check, post-repair scan
- Validation result, artifacts, audit logs, and verification score
- Job caps, timeout handling, and startup recovery

## Developer Workflow

- Review proposal
- Approve or reject
- Validate approved proposal
- Review validation result
- Create draft PR
- Export analysis report as JSON or Markdown

## Production Hardening

- Helmet and frontend security headers
- CORS allowlist
- Structured request logs with request IDs
- Redaction of secret-like values
- Rate limiting
- Upload and repository limits
- Health and readiness endpoints
- Metrics endpoint
- Token encryption
- Backup and restore documentation
