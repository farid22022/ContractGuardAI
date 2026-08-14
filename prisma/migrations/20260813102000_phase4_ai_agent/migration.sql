-- CreateTable
CREATE TABLE `ConsumerProjectProfile` (
    `id` VARCHAR(191) NOT NULL,
    `consumerId` VARCHAR(191) NOT NULL,
    `language` VARCHAR(120) NOT NULL,
    `framework` VARCHAR(120) NULL,
    `apiClient` VARCHAR(120) NULL,
    `testFramework` VARCHAR(120) NULL,
    `packageManager` VARCHAR(40) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ConsumerProjectProfile_consumerId_key`(`consumerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AiRun` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `consumerId` VARCHAR(191) NOT NULL,
    `contractChangeId` VARCHAR(191) NOT NULL,
    `impactId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'TIMEOUT', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `model` VARCHAR(120) NOT NULL,
    `promptVersion` VARCHAR(60) NOT NULL DEFAULT 'phase4-v1',
    `temperature` DOUBLE NULL,
    `inputHash` CHAR(64) NULL,
    `outputHash` CHAR(64) NULL,
    `promptTokens` INTEGER NULL,
    `completionTokens` INTEGER NULL,
    `totalTokens` INTEGER NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `durationMs` INTEGER NULL,
    `errorMessage` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AiRun_projectId_idx`(`projectId`),
    INDEX `AiRun_consumerId_idx`(`consumerId`),
    INDEX `AiRun_contractChangeId_idx`(`contractChangeId`),
    INDEX `AiRun_impactId_idx`(`impactId`),
    INDEX `AiRun_status_idx`(`status`),
    INDEX `AiRun_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AgentTask` (
    `id` VARCHAR(191) NOT NULL,
    `aiRunId` VARCHAR(191) NOT NULL,
    `taskType` ENUM('IMPACT_ANALYSIS', 'REPAIR_PLANNING', 'PATCH_PROPOSAL', 'TEST_PROPOSAL', 'VALIDATION_ANALYSIS') NOT NULL,
    `status` ENUM('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'TIMEOUT', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `promptVersion` VARCHAR(60) NOT NULL DEFAULT 'phase4-v1',
    `inputSummary` TEXT NULL,
    `outputSummary` TEXT NULL,
    `promptTokens` INTEGER NULL,
    `completionTokens` INTEGER NULL,
    `totalTokens` INTEGER NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `durationMs` INTEGER NULL,
    `errorMessage` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `AgentTask_aiRunId_taskType_key`(`aiRunId`, `taskType`),
    INDEX `AgentTask_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RepairProposal` (
    `id` VARCHAR(191) NOT NULL,
    `aiRunId` VARCHAR(191) NOT NULL,
    `impactId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `summary` TEXT NOT NULL,
    `reasoning` TEXT NOT NULL,
    `confidence` ENUM('HIGH', 'MEDIUM', 'LOW') NOT NULL,
    `risk` ENUM('LOW', 'MEDIUM', 'HIGH') NOT NULL,
    `status` ENUM('PROPOSED', 'APPROVED', 'REJECTED', 'SUPERSEDED', 'STALE', 'INVALID') NOT NULL DEFAULT 'PROPOSED',
    `originalFilePath` VARCHAR(1000) NOT NULL,
    `originalCode` LONGTEXT NOT NULL,
    `proposedCode` LONGTEXT NOT NULL,
    `diff` LONGTEXT NOT NULL,
    `validationMessage` TEXT NULL,
    `originalCodeHash` CHAR(64) NOT NULL,
    `proposalHash` CHAR(64) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `RepairProposal_aiRunId_idx`(`aiRunId`),
    INDEX `RepairProposal_impactId_idx`(`impactId`),
    INDEX `RepairProposal_status_idx`(`status`),
    INDEX `RepairProposal_risk_idx`(`risk`),
    INDEX `RepairProposal_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TestProposal` (
    `id` VARCHAR(191) NOT NULL,
    `repairProposalId` VARCHAR(191) NOT NULL,
    `framework` VARCHAR(120) NOT NULL,
    `testType` VARCHAR(120) NOT NULL,
    `filePath` VARCHAR(1000) NOT NULL,
    `testCode` LONGTEXT NOT NULL,
    `reason` TEXT NOT NULL,
    `status` ENUM('PROPOSED', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PROPOSED',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TestProposal_repairProposalId_idx`(`repairProposalId`),
    INDEX `TestProposal_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RepairReview` (
    `id` VARCHAR(191) NOT NULL,
    `repairProposalId` VARCHAR(191) NOT NULL,
    `reviewerId` VARCHAR(191) NOT NULL,
    `decision` ENUM('APPROVED', 'REJECTED') NOT NULL,
    `reason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `RepairReview_repairProposalId_idx`(`repairProposalId`),
    INDEX `RepairReview_reviewerId_idx`(`reviewerId`),
    INDEX `RepairReview_decision_idx`(`decision`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RepairAuditLog` (
    `id` VARCHAR(191) NOT NULL,
    `repairProposalId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `action` ENUM('AI_GENERATED', 'REVIEWED', 'APPROVED', 'REJECTED') NOT NULL,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `RepairAuditLog_repairProposalId_idx`(`repairProposalId`),
    INDEX `RepairAuditLog_userId_idx`(`userId`),
    INDEX `RepairAuditLog_action_idx`(`action`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ConsumerProjectProfile` ADD CONSTRAINT `ConsumerProjectProfile_consumerId_fkey` FOREIGN KEY (`consumerId`) REFERENCES `Consumer`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AiRun` ADD CONSTRAINT `AiRun_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AiRun` ADD CONSTRAINT `AiRun_consumerId_fkey` FOREIGN KEY (`consumerId`) REFERENCES `Consumer`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AiRun` ADD CONSTRAINT `AiRun_contractChangeId_fkey` FOREIGN KEY (`contractChangeId`) REFERENCES `ContractChange`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AiRun` ADD CONSTRAINT `AiRun_impactId_fkey` FOREIGN KEY (`impactId`) REFERENCES `ConsumerImpact`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AgentTask` ADD CONSTRAINT `AgentTask_aiRunId_fkey` FOREIGN KEY (`aiRunId`) REFERENCES `AiRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RepairProposal` ADD CONSTRAINT `RepairProposal_aiRunId_fkey` FOREIGN KEY (`aiRunId`) REFERENCES `AiRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RepairProposal` ADD CONSTRAINT `RepairProposal_impactId_fkey` FOREIGN KEY (`impactId`) REFERENCES `ConsumerImpact`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TestProposal` ADD CONSTRAINT `TestProposal_repairProposalId_fkey` FOREIGN KEY (`repairProposalId`) REFERENCES `RepairProposal`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RepairReview` ADD CONSTRAINT `RepairReview_repairProposalId_fkey` FOREIGN KEY (`repairProposalId`) REFERENCES `RepairProposal`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RepairReview` ADD CONSTRAINT `RepairReview_reviewerId_fkey` FOREIGN KEY (`reviewerId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RepairAuditLog` ADD CONSTRAINT `RepairAuditLog_repairProposalId_fkey` FOREIGN KEY (`repairProposalId`) REFERENCES `RepairProposal`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RepairAuditLog` ADD CONSTRAINT `RepairAuditLog_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
