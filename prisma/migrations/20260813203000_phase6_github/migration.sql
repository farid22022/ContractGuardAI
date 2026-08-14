-- AlterTable
ALTER TABLE `Project` ADD COLUMN `githubRepositoryId` VARCHAR(191) NULL;
CREATE INDEX `Project_githubRepositoryId_idx` ON `Project`(`githubRepositoryId`);

-- AlterTable
ALTER TABLE `Consumer` ADD COLUMN `githubRepositoryId` VARCHAR(191) NULL;
CREATE INDEX `Consumer_githubRepositoryId_idx` ON `Consumer`(`githubRepositoryId`);

-- AlterTable
ALTER TABLE `RepairRun` ADD COLUMN `validatedSourceCommitSha` VARCHAR(100) NULL,
    ADD COLUMN `validatedPatchHash` CHAR(64) NULL,
    ADD COLUMN `validatedContractVersionId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `PatchApplication` ADD COLUMN `patchHash` CHAR(64) NULL;

-- CreateTable
CREATE TABLE `GitHubConnection` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `githubUserId` VARCHAR(100) NULL,
    `githubUsername` VARCHAR(120) NOT NULL,
    `installationId` VARCHAR(100) NOT NULL,
    `status` ENUM('ACTIVE', 'DISCONNECTED', 'ERROR', 'REVOKED') NOT NULL DEFAULT 'ACTIVE',
    `connectedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastSyncedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `GitHubConnection_userId_installationId_key`(`userId`, `installationId`),
    INDEX `GitHubConnection_userId_idx`(`userId`),
    INDEX `GitHubConnection_installationId_idx`(`installationId`),
    INDEX `GitHubConnection_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GitHubRepository` (
    `id` VARCHAR(191) NOT NULL,
    `connectionId` VARCHAR(191) NOT NULL,
    `githubRepositoryId` VARCHAR(100) NOT NULL,
    `owner` VARCHAR(120) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `fullName` VARCHAR(300) NOT NULL,
    `htmlUrl` VARCHAR(500) NOT NULL,
    `cloneUrl` VARCHAR(500) NULL,
    `defaultBranch` VARCHAR(160) NOT NULL,
    `private` BOOLEAN NOT NULL DEFAULT false,
    `visibility` VARCHAR(40) NOT NULL,
    `language` VARCHAR(120) NULL,
    `description` TEXT NULL,
    `installationId` VARCHAR(100) NOT NULL,
    `status` ENUM('CONNECTED', 'SYNCING', 'SYNCED', 'ERROR', 'DISCONNECTED') NOT NULL DEFAULT 'SYNCED',
    `lastSyncedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `GitHubRepository_connectionId_githubRepositoryId_key`(`connectionId`, `githubRepositoryId`),
    INDEX `GitHubRepository_connectionId_idx`(`connectionId`),
    INDEX `GitHubRepository_fullName_idx`(`fullName`),
    INDEX `GitHubRepository_installationId_idx`(`installationId`),
    INDEX `GitHubRepository_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RepositoryConfiguration` (
    `id` VARCHAR(191) NOT NULL,
    `githubRepositoryId` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `role` ENUM('PROVIDER', 'CONSUMER', 'BOTH') NOT NULL,
    `contractPath` VARCHAR(1000) NULL,
    `sourceDirectory` VARCHAR(1000) NULL,
    `packageManager` VARCHAR(40) NULL,
    `baseBranch` VARCHAR(160) NOT NULL,
    `validationConfig` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `RepositoryConfiguration_githubRepositoryId_projectId_role_key`(`githubRepositoryId`, `projectId`, `role`),
    INDEX `RepositoryConfiguration_projectId_idx`(`projectId`),
    INDEX `RepositoryConfiguration_role_idx`(`role`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GitHubRepairBranch` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `repositoryId` VARCHAR(191) NOT NULL,
    `branchName` VARCHAR(255) NOT NULL,
    `baseBranch` VARCHAR(160) NOT NULL,
    `baseCommitSha` VARCHAR(100) NOT NULL,
    `headCommitSha` VARCHAR(100) NULL,
    `status` ENUM('CREATING', 'CREATED', 'PUSHED', 'STALE', 'FAILED', 'DELETED') NOT NULL DEFAULT 'CREATING',
    `errorMessage` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `GitHubRepairBranch_repositoryId_branchName_key`(`repositoryId`, `branchName`),
    INDEX `GitHubRepairBranch_repairRunId_idx`(`repairRunId`),
    INDEX `GitHubRepairBranch_repositoryId_idx`(`repositoryId`),
    INDEX `GitHubRepairBranch_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GitHubRepairCommit` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `branchId` VARCHAR(191) NOT NULL,
    `commitSha` VARCHAR(100) NOT NULL,
    `message` VARCHAR(500) NOT NULL,
    `filesChanged` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `GitHubRepairCommit_repairRunId_idx`(`repairRunId`),
    INDEX `GitHubRepairCommit_branchId_idx`(`branchId`),
    INDEX `GitHubRepairCommit_commitSha_idx`(`commitSha`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GitHubPullRequest` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `repositoryId` VARCHAR(191) NOT NULL,
    `branchId` VARCHAR(191) NOT NULL,
    `githubPrNumber` INTEGER NOT NULL,
    `title` VARCHAR(500) NOT NULL,
    `body` LONGTEXT NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `baseBranch` VARCHAR(160) NOT NULL,
    `headBranch` VARCHAR(255) NOT NULL,
    `state` ENUM('OPEN', 'CLOSED', 'MERGED', 'DRAFT', 'ERROR') NOT NULL DEFAULT 'DRAFT',
    `draft` BOOLEAN NOT NULL DEFAULT true,
    `mergeable` BOOLEAN NULL,
    `mergeState` VARCHAR(120) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `closedAt` DATETIME(3) NULL,
    `mergedAt` DATETIME(3) NULL,

    UNIQUE INDEX `GitHubPullRequest_repositoryId_githubPrNumber_key`(`repositoryId`, `githubPrNumber`),
    UNIQUE INDEX `GitHubPullRequest_repairRunId_key`(`repairRunId`),
    INDEX `GitHubPullRequest_repositoryId_idx`(`repositoryId`),
    INDEX `GitHubPullRequest_branchId_idx`(`branchId`),
    INDEX `GitHubPullRequest_state_idx`(`state`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GitHubCheckStatus` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `prId` VARCHAR(191) NOT NULL,
    `checkName` VARCHAR(255) NOT NULL,
    `status` ENUM('QUEUED', 'IN_PROGRESS', 'COMPLETED', 'UNKNOWN') NOT NULL DEFAULT 'UNKNOWN',
    `conclusion` ENUM('SUCCESS', 'FAILURE', 'NEUTRAL', 'CANCELLED', 'SKIPPED', 'TIMED_OUT', 'ACTION_REQUIRED', 'UNKNOWN') NOT NULL DEFAULT 'UNKNOWN',
    `url` VARCHAR(500) NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `GitHubCheckStatus_prId_checkName_key`(`prId`, `checkName`),
    INDEX `GitHubCheckStatus_repairRunId_idx`(`repairRunId`),
    INDEX `GitHubCheckStatus_status_idx`(`status`),
    INDEX `GitHubCheckStatus_conclusion_idx`(`conclusion`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GitHubWebhookEvent` (
    `id` VARCHAR(191) NOT NULL,
    `deliveryId` VARCHAR(120) NOT NULL,
    `eventName` VARCHAR(120) NOT NULL,
    `action` VARCHAR(120) NULL,
    `installationId` VARCHAR(100) NULL,
    `repositoryFullName` VARCHAR(300) NULL,
    `status` ENUM('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED') NOT NULL DEFAULT 'RECEIVED',
    `payload` JSON NULL,
    `errorMessage` TEXT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `processedAt` DATETIME(3) NULL,

    UNIQUE INDEX `GitHubWebhookEvent_deliveryId_key`(`deliveryId`),
    INDEX `GitHubWebhookEvent_eventName_idx`(`eventName`),
    INDEX `GitHubWebhookEvent_installationId_idx`(`installationId`),
    INDEX `GitHubWebhookEvent_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GitHubOperation` (
    `id` VARCHAR(191) NOT NULL,
    `type` ENUM('CONNECT', 'DISCONNECT', 'SYNC_REPOSITORIES', 'CONNECT_REPOSITORY', 'CREATE_BRANCH', 'CREATE_COMMIT', 'CREATE_DRAFT_PR', 'SYNC_PR', 'WEBHOOK_RECEIVED', 'WEBHOOK_PROCESSED') NOT NULL,
    `status` ENUM('PENDING', 'SUCCESS', 'BLOCKED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `userId` VARCHAR(191) NULL,
    `projectId` VARCHAR(191) NULL,
    `connectionId` VARCHAR(191) NULL,
    `repositoryId` VARCHAR(191) NULL,
    `repairRunId` VARCHAR(191) NULL,
    `message` VARCHAR(1000) NOT NULL,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `GitHubOperation_type_idx`(`type`),
    INDEX `GitHubOperation_status_idx`(`status`),
    INDEX `GitHubOperation_userId_idx`(`userId`),
    INDEX `GitHubOperation_projectId_idx`(`projectId`),
    INDEX `GitHubOperation_connectionId_idx`(`connectionId`),
    INDEX `GitHubOperation_repositoryId_idx`(`repositoryId`),
    INDEX `GitHubOperation_repairRunId_idx`(`repairRunId`),
    INDEX `GitHubOperation_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Project` ADD CONSTRAINT `Project_githubRepositoryId_fkey` FOREIGN KEY (`githubRepositoryId`) REFERENCES `GitHubRepository`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Consumer` ADD CONSTRAINT `Consumer_githubRepositoryId_fkey` FOREIGN KEY (`githubRepositoryId`) REFERENCES `GitHubRepository`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubConnection` ADD CONSTRAINT `GitHubConnection_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubRepository` ADD CONSTRAINT `GitHubRepository_connectionId_fkey` FOREIGN KEY (`connectionId`) REFERENCES `GitHubConnection`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RepositoryConfiguration` ADD CONSTRAINT `RepositoryConfiguration_githubRepositoryId_fkey` FOREIGN KEY (`githubRepositoryId`) REFERENCES `GitHubRepository`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RepositoryConfiguration` ADD CONSTRAINT `RepositoryConfiguration_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubRepairBranch` ADD CONSTRAINT `GitHubRepairBranch_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubRepairBranch` ADD CONSTRAINT `GitHubRepairBranch_repositoryId_fkey` FOREIGN KEY (`repositoryId`) REFERENCES `GitHubRepository`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubRepairCommit` ADD CONSTRAINT `GitHubRepairCommit_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubRepairCommit` ADD CONSTRAINT `GitHubRepairCommit_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `GitHubRepairBranch`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubPullRequest` ADD CONSTRAINT `GitHubPullRequest_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubPullRequest` ADD CONSTRAINT `GitHubPullRequest_repositoryId_fkey` FOREIGN KEY (`repositoryId`) REFERENCES `GitHubRepository`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubPullRequest` ADD CONSTRAINT `GitHubPullRequest_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `GitHubRepairBranch`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubCheckStatus` ADD CONSTRAINT `GitHubCheckStatus_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubCheckStatus` ADD CONSTRAINT `GitHubCheckStatus_prId_fkey` FOREIGN KEY (`prId`) REFERENCES `GitHubPullRequest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubOperation` ADD CONSTRAINT `GitHubOperation_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubOperation` ADD CONSTRAINT `GitHubOperation_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubOperation` ADD CONSTRAINT `GitHubOperation_connectionId_fkey` FOREIGN KEY (`connectionId`) REFERENCES `GitHubConnection`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubOperation` ADD CONSTRAINT `GitHubOperation_repositoryId_fkey` FOREIGN KEY (`repositoryId`) REFERENCES `GitHubRepository`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubOperation` ADD CONSTRAINT `GitHubOperation_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
