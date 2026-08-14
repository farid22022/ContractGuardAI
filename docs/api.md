# API Documentation

The backend runs under the `/api` prefix. Authenticated endpoints require the `contractguard_session` HTTP-only cookie.

## Auth

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/auth/register` | Create a user and session. |
| POST | `/api/auth/login` | Start a session. |
| POST | `/api/auth/logout` | Clear the session cookie. |
| GET | `/api/auth/me` | Return the current user. |
| POST | `/api/auth/forgot-password` | Create a password reset token. |
| POST | `/api/auth/reset-password` | Reset a password with a token. |

## Projects

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/projects` | List owned projects with pagination. |
| POST | `/api/projects` | Create a project. |
| GET | `/api/projects/:id` | Get project dashboard data. |
| PATCH | `/api/projects/:id` | Update a project. |
| DELETE | `/api/projects/:id` | Delete a project. |

## Providers, Consumers, And Contracts

| Method | Path | Description |
| --- | --- | --- |
| POST | `/api/projects/:projectId/providers` | Create provider. |
| GET | `/api/projects/:projectId/providers` | List providers. |
| POST | `/api/projects/:projectId/consumers` | Create consumer. |
| GET | `/api/projects/:projectId/consumers` | List consumers. |
| POST | `/api/projects/:projectId/contracts` | Create contract with optional first version. |
| GET | `/api/projects/:projectId/contracts` | List contracts. |
| POST | `/api/contracts/validate` | Validate uploaded OpenAPI text. |
| POST | `/api/contracts/:contractId/versions` | Add a contract version. |
| POST | `/api/contracts/:contractId/compare` | Compare two versions and persist changes. |

## Findings And Scanner

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/findings` | List breaking-change findings. |
| GET | `/api/findings/:id` | Get finding detail. |
| PATCH | `/api/findings/:id/status` | Update finding status. |
| POST | `/api/consumers/:consumerId/scans` | Scan a local consumer path. |
| POST | `/api/consumers/:consumerId/scans/archive` | Scan uploaded ZIP. |
| GET | `/api/scans/:scanId/report` | Return scan report. |
| PATCH | `/api/impacts/:impactId/status` | Update impact status. |

## AI And Validation

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/ai/status` | Check local Ollama availability. |
| POST | `/api/impacts/:impactId/ai-analyze` | Start AI impact and repair workflow. |
| GET | `/api/ai-runs/:aiRunId` | Get AI run detail. |
| POST | `/api/repair-proposals/:proposalId/approve` | Approve a repair proposal. |
| POST | `/api/repair-proposals/:proposalId/reject` | Reject a repair proposal. |
| POST | `/api/repair-proposals/:proposalId/validate` | Start Docker validation. |
| GET | `/api/repair-runs/:runId` | Get validation run detail. |
| GET | `/api/repair-runs/:runId/report` | Get validation JSON report. |

## GitHub

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/github/status` | GitHub integration status. |
| GET | `/api/github/connect-url` | Return the signed GitHub App installation URL for the current user. |
| GET | `/api/github/callback` | Complete GitHub App installation callback and sync authorized repositories. |
| POST | `/api/github/mock/connect` | Create local mock connection. |
| GET | `/api/github/repositories` | List repositories. |
| GET | `/api/github/repositories/:id/branches` | List branches. |
| GET | `/api/github/repositories/:id/files` | List files with size cap. |
| POST | `/api/github/repositories/:id/connect` | Link repository to a project. |
| POST | `/api/github/analyze` | Start provider/consumer GitHub analysis. |
| GET | `/api/github/analysis` | List analyses. |
| GET | `/api/github/analysis/:id` | Analysis detail. |
| GET | `/api/github/analysis/:id/report` | Export JSON or Markdown report. |
| POST | `/api/github/pull-requests` | Create draft PR from a verified repair. |
| POST | `/api/github/webhook` | GitHub webhook receiver. |

## Health And Metrics

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Public liveness check. |
| GET | `/api/health/ready` | Public readiness check with database probe. |
| GET | `/api/health/system` | Authenticated component health. |
| GET | `/api/metrics` | Authenticated operational metrics. |
