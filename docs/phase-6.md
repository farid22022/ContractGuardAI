# Phase 6 - GitHub Integration

Phase 6 connects verified ContractGuard repairs to GitHub repositories through a GitHub App.

The workflow is:

```text
breaking API change
-> consumer impact
-> repair proposal
-> developer approval
-> Phase 5 validation
-> VERIFIED repair
-> developer clicks Create Draft PR
-> GitHub branch
-> atomic commit
-> draft pull request
-> GitHub checks
-> developer review
-> manual merge only
```

## Safety Rules

ContractGuard does not:

- merge pull requests
- write to the base branch
- overwrite existing repair branches
- create duplicate pull requests
- create PRs for failed, partial, unvalidated, or stale repairs
- modify `.github/workflows` in Phase 6
- expose GitHub tokens or private keys to the frontend
- store installation access tokens permanently
- run AI-generated GitHub commands

## Backend

The `github` NestJS module owns:

- GitHub App status and connection state
- repository discovery and sync
- repository/project configuration
- source commit and file freshness checks
- validated patch hash checks
- repair branch creation
- atomic commit creation
- draft PR creation
- PR and CI check tracking
- webhook signature verification and delivery dedupe
- audit operation storage

Important endpoints:

- `GET /api/github/status`
- `GET /api/github/connect-url`
- `GET /api/github/callback`
- `POST /api/github/mock/connect`
- `GET /api/github/connection`
- `DELETE /api/github/connection`
- `POST /api/github/sync`
- `GET /api/github/repositories`
- `POST /api/github/repositories/:repositoryId/connect`
- `GET /api/projects/:projectId/github`
- `POST /api/repair-runs/:repairRunId/github/draft-pr`
- `GET /api/github/pull-requests`
- `POST /api/github/webhook`

## Database

Phase 6 adds:

- `GitHubConnection`
- `GitHubRepository`
- `RepositoryConfiguration`
- `GitHubRepairBranch`
- `GitHubRepairCommit`
- `GitHubPullRequest`
- `GitHubCheckStatus`
- `GitHubWebhookEvent`
- `GitHubOperation`

Phase 5 repair validation also records:

- `RepairRun.validatedPatchHash`
- `RepairRun.validatedContractVersionId`
- `PatchApplication.patchHash`

These fields prove that Phase 6 is replaying the same patch that Phase 5 validated.

## Frontend

The GitHub UI is available at:

- `/github`
- `/settings/integrations/github`
- `/projects/[projectId]/github`
- verified repair detail pages through `Create Draft PR`

The screens show connection state, synced repositories, project linking, draft PR URLs, branch names, CI checks, and the manual-merge boundary.

The public connect button starts the GitHub App installation flow. ContractGuard stores the returned `installation_id`, syncs the repositories selected by that GitHub user, and never asks the user for a personal access token.

Required backend variables for real GitHub App mode:

```env
GITHUB_APP_ID=
GITHUB_APP_NAME=contractguard-ai
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
GITHUB_WEBHOOK_SECRET=
GITHUB_CALLBACK_URL=http://localhost:4000/api/github/callback
```

## Local Mock Mode

Set this for deterministic local testing without live GitHub credentials:

```bash
GITHUB_MOCK=1
```

Mock mode supplies a repository named `contractguard-demo/consumer`, creates deterministic repair branches and draft PR URLs, and returns a passing mock CI check.

## Verification

Phase 6 is covered by mocked API tests for:

- GitHub connection
- repository sync
- repository/project linking
- draft PR creation from a verified repair
- duplicate PR protection
- stale repository blocking
- failed repair blocking
- webhook signature verification
- webhook delivery dedupe
