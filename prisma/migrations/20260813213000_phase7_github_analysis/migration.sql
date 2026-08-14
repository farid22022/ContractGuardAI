-- AlterTable
ALTER TABLE `GitHubOperation` MODIFY `type` ENUM('CONNECT', 'DISCONNECT', 'SYNC_REPOSITORIES', 'CONNECT_REPOSITORY', 'ANALYSIS_STARTED', 'ANALYSIS_COMPLETED', 'ANALYSIS_FAILED', 'CREATE_BRANCH', 'CREATE_COMMIT', 'CREATE_DRAFT_PR', 'SYNC_PR', 'WEBHOOK_RECEIVED', 'WEBHOOK_PROCESSED') NOT NULL;

-- AlterTable
ALTER TABLE `RepairProposal` ADD COLUMN `githubAnalysisId` VARCHAR(191) NULL;
CREATE INDEX `RepairProposal_githubAnalysisId_idx` ON `RepairProposal`(`githubAnalysisId`);

-- CreateTable
CREATE TABLE `GitHubAnalysis` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `providerRepositoryId` VARCHAR(191) NOT NULL,
    `providerBranch` VARCHAR(160) NOT NULL,
    `providerBaseCommitSha` VARCHAR(100) NULL,
    `providerTargetCommitSha` VARCHAR(100) NULL,
    `consumerRepositoryIds` JSON NOT NULL,
    `consumerBranches` JSON NULL,
    `status` ENUM('QUEUED', 'CLONING', 'PARSING', 'COMPARING', 'SCANNING', 'AI_ANALYSIS', 'PATCH_GENERATION', 'VALIDATING', 'READY_FOR_REVIEW', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'QUEUED',
    `summary` TEXT NULL,
    `errorMessage` TEXT NULL,
    `workspacePath` VARCHAR(1000) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `durationMs` INTEGER NULL,

    INDEX `GitHubAnalysis_userId_idx`(`userId`),
    INDEX `GitHubAnalysis_projectId_idx`(`projectId`),
    INDEX `GitHubAnalysis_providerRepositoryId_idx`(`providerRepositoryId`),
    INDEX `GitHubAnalysis_status_idx`(`status`),
    INDEX `GitHubAnalysis_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `GitHubAnalysisStep` (
    `id` VARCHAR(191) NOT NULL,
    `analysisId` VARCHAR(191) NOT NULL,
    `name` ENUM('REPOSITORY_FETCHED', 'OPENAPI_FOUND', 'CONTRACT_COMPARED', 'BREAKING_CHANGES_DETECTED', 'CONSUMER_SCANNED', 'IMPACT_IDENTIFIED', 'AI_ANALYSIS_COMPLETED', 'REPAIR_GENERATED', 'VALIDATION_READY') NOT NULL,
    `status` ENUM('PENDING', 'RUNNING', 'PASSED', 'SKIPPED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `summary` TEXT NULL,
    `metadata` JSON NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `GitHubAnalysisStep_analysisId_name_key`(`analysisId`, `name`),
    INDEX `GitHubAnalysisStep_analysisId_idx`(`analysisId`),
    INDEX `GitHubAnalysisStep_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `RepairProposal` ADD CONSTRAINT `RepairProposal_githubAnalysisId_fkey` FOREIGN KEY (`githubAnalysisId`) REFERENCES `GitHubAnalysis`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubAnalysis` ADD CONSTRAINT `GitHubAnalysis_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubAnalysis` ADD CONSTRAINT `GitHubAnalysis_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubAnalysis` ADD CONSTRAINT `GitHubAnalysis_providerRepositoryId_fkey` FOREIGN KEY (`providerRepositoryId`) REFERENCES `GitHubRepository`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `GitHubAnalysisStep` ADD CONSTRAINT `GitHubAnalysisStep_analysisId_fkey` FOREIGN KEY (`analysisId`) REFERENCES `GitHubAnalysis`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
