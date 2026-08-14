# Database

ContractGuard AI uses MySQL through Prisma.

## Main Entity Groups

- Identity: `User`, `PasswordResetToken`
- Project structure: `Project`, `ApiProvider`, `Consumer`
- Contracts: `Contract`, `ContractVersion`, `ContractChange`, `Finding`
- Scanner: `Scan`, `ScanFile`, `ApiUsage`, `ConsumerImpact`, `ConsumerProjectProfile`
- AI: `AiRun`, `AgentTask`, `RepairProposal`, `TestProposal`, `RepairReview`, `RepairAuditLog`
- Validation: `RepairRun`, `ValidationRun`, `ValidationResult`, `ValidationArtifact`, `PatchApplication`, `BaselineValidation`, `PactValidation`, `RepairVerification`, `RepairImpactResult`, `ValidationAuditLog`
- GitHub: `GitHubConnection`, `GitHubRepository`, `RepositoryConfiguration`, `GitHubRepairBranch`, `GitHubRepairCommit`, `GitHubPullRequest`, `GitHubCheckStatus`, `GitHubWebhookEvent`, `GitHubOperation`, `GitHubAnalysis`, `GitHubAnalysisStep`
- Operations: `Notification`, `ActivityLog`

## Ownership Model

All user-facing resources resolve through `Project.ownerId` or `GitHubConnection.userId`. Cross-user reads return not found or empty lists.

## Migration Flow

```bash
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

For a fresh installation:

```text
empty MySQL database -> Prisma migrations -> seed data -> app start -> health check
```

## ER Diagram

```mermaid
erDiagram
  User ||--o{ Project : owns
  User ||--o{ GitHubConnection : connects
  User ||--o{ PasswordResetToken : resets
  Project ||--o{ ApiProvider : contains
  Project ||--o{ Consumer : contains
  ApiProvider ||--o{ Contract : publishes
  Contract ||--o{ ContractVersion : versions
  Contract ||--o{ ContractChange : changes
  ContractChange ||--o{ Finding : creates
  Consumer ||--o{ Scan : scanned_by
  Scan ||--o{ ApiUsage : discovers
  Scan ||--o{ ConsumerImpact : produces
  ConsumerImpact ||--o{ AiRun : analyzed_by
  AiRun ||--o{ RepairProposal : creates
  RepairProposal ||--o{ RepairRun : validates
  RepairRun ||--o{ ValidationRun : stages
  RepairRun ||--o{ GitHubPullRequest : creates
  GitHubConnection ||--o{ GitHubRepository : syncs
  GitHubRepository ||--o{ RepositoryConfiguration : configures
  GitHubAnalysis ||--o{ GitHubAnalysisStep : records
  GitHubAnalysis ||--o{ RepairProposal : links
```
