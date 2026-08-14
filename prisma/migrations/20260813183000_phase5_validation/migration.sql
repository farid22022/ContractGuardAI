-- CreateTable
CREATE TABLE `RepairRun` (
    `id` VARCHAR(191) NOT NULL,
    `repairProposalId` VARCHAR(191) NOT NULL,
    `consumerId` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'PREPARING', 'PATCHING', 'INSTALLING', 'TYPECHECKING', 'LINTING', 'TESTING', 'BUILDING', 'CONTRACT_TESTING', 'PACT_TESTING', 'SCANNING', 'VERIFYING', 'COMPLETED', 'FAILED', 'TIMEOUT', 'CANCELLED', 'CLEANUP_FAILED') NOT NULL DEFAULT 'PENDING',
    `workspacePath` VARCHAR(1000) NULL,
    `containerId` VARCHAR(255) NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `durationMs` INTEGER NULL,
    `errorMessage` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `RepairRun_repairProposalId_idx`(`repairProposalId`),
    INDEX `RepairRun_consumerId_idx`(`consumerId`),
    INDEX `RepairRun_projectId_idx`(`projectId`),
    INDEX `RepairRun_status_idx`(`status`),
    INDEX `RepairRun_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ValidationRun` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `stage` ENUM('SETUP', 'BASELINE', 'PATCH', 'INSTALL', 'LINT', 'TYPECHECK', 'TEST', 'BUILD', 'CONTRACT_TEST', 'PACT_TEST', 'POST_SCAN', 'VERIFY', 'CLEANUP') NOT NULL,
    `status` ENUM('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED', 'TIMEOUT') NOT NULL DEFAULT 'PENDING',
    `command` VARCHAR(255) NULL,
    `exitCode` INTEGER NULL,
    `durationMs` INTEGER NULL,
    `stdout` LONGTEXT NULL,
    `stderr` LONGTEXT NULL,
    `summary` TEXT NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ValidationRun_repairRunId_idx`(`repairRunId`),
    INDEX `ValidationRun_stage_idx`(`stage`),
    INDEX `ValidationRun_status_idx`(`status`),
    INDEX `ValidationRun_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ValidationResult` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `overallStatus` ENUM('PASSED', 'FAILED', 'PARTIAL', 'NOT_VALIDATED') NOT NULL,
    `buildStatus` ENUM('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED', 'TIMEOUT') NOT NULL,
    `testStatus` ENUM('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED', 'TIMEOUT') NOT NULL,
    `contractStatus` ENUM('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED', 'TIMEOUT') NOT NULL,
    `typecheckStatus` ENUM('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED', 'TIMEOUT') NOT NULL,
    `lintStatus` ENUM('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED', 'TIMEOUT') NOT NULL,
    `pactStatus` ENUM('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED', 'TIMEOUT') NOT NULL,
    `summary` TEXT NOT NULL,
    `score` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ValidationResult_repairRunId_key`(`repairRunId`),
    INDEX `ValidationResult_overallStatus_idx`(`overallStatus`),
    INDEX `ValidationResult_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ValidationArtifact` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `validationRunId` VARCHAR(191) NULL,
    `type` ENUM('LOG', 'TEST_REPORT', 'BUILD_REPORT', 'COVERAGE_REPORT', 'PACT_RESULT', 'DIFF', 'ERROR_REPORT', 'CONTRACT_REPORT', 'SCAN_REPORT', 'JSON_REPORT') NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `path` VARCHAR(1000) NULL,
    `size` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ValidationArtifact_repairRunId_idx`(`repairRunId`),
    INDEX `ValidationArtifact_validationRunId_idx`(`validationRunId`),
    INDEX `ValidationArtifact_type_idx`(`type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PatchApplication` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `repairProposalId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'APPLIED', 'FAILED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `filesChanged` INTEGER NOT NULL DEFAULT 0,
    `linesAdded` INTEGER NOT NULL DEFAULT 0,
    `linesRemoved` INTEGER NOT NULL DEFAULT 0,
    `originalHash` CHAR(64) NULL,
    `resultHash` CHAR(64) NULL,
    `errorMessage` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `PatchApplication_repairRunId_key`(`repairRunId`),
    INDEX `PatchApplication_repairProposalId_idx`(`repairProposalId`),
    INDEX `PatchApplication_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BaselineValidation` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `status` ENUM('PASSED', 'FAILED', 'PARTIAL', 'NOT_VALIDATED') NOT NULL DEFAULT 'NOT_VALIDATED',
    `typecheck` ENUM('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED', 'TIMEOUT') NOT NULL DEFAULT 'SKIPPED',
    `lint` ENUM('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED', 'TIMEOUT') NOT NULL DEFAULT 'SKIPPED',
    `test` ENUM('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED', 'TIMEOUT') NOT NULL DEFAULT 'SKIPPED',
    `build` ENUM('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED', 'TIMEOUT') NOT NULL DEFAULT 'SKIPPED',
    `contract` ENUM('PENDING', 'RUNNING', 'PASSED', 'FAILED', 'SKIPPED', 'TIMEOUT') NOT NULL DEFAULT 'SKIPPED',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `BaselineValidation_repairRunId_key`(`repairRunId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PactValidation` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `consumerName` VARCHAR(120) NOT NULL,
    `providerName` VARCHAR(120) NOT NULL,
    `status` ENUM('PASSED', 'FAILED', 'SKIPPED', 'NOT_CONFIGURED') NOT NULL DEFAULT 'NOT_CONFIGURED',
    `result` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `PactValidation_repairRunId_key`(`repairRunId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RepairVerification` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `status` ENUM('VERIFIED', 'PARTIALLY_VERIFIED', 'FAILED', 'NOT_VALIDATED') NOT NULL DEFAULT 'NOT_VALIDATED',
    `score` INTEGER NOT NULL DEFAULT 0,
    `summary` TEXT NOT NULL,
    `requiredChecks` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `RepairVerification_repairRunId_key`(`repairRunId`),
    INDEX `RepairVerification_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RepairImpactResult` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `originalImpactId` VARCHAR(191) NOT NULL,
    `status` ENUM('RESOLVED', 'AFFECTED', 'UNKNOWN') NOT NULL DEFAULT 'UNKNOWN',
    `affectedBefore` BOOLEAN NOT NULL DEFAULT true,
    `affectedAfter` BOOLEAN NOT NULL DEFAULT false,
    `summary` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `RepairImpactResult_repairRunId_key`(`repairRunId`),
    INDEX `RepairImpactResult_originalImpactId_idx`(`originalImpactId`),
    INDEX `RepairImpactResult_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ValidationAuditLog` (
    `id` VARCHAR(191) NOT NULL,
    `repairRunId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `projectId` VARCHAR(191) NULL,
    `consumerId` VARCHAR(191) NULL,
    `repairProposalId` VARCHAR(191) NULL,
    `action` ENUM('VALIDATION_STARTED', 'WORKSPACE_CREATED', 'PATCH_APPLIED', 'PATCH_REJECTED', 'BASELINE_STARTED', 'BASELINE_COMPLETED', 'TYPECHECK_STARTED', 'TYPECHECK_COMPLETED', 'LINT_STARTED', 'LINT_COMPLETED', 'TEST_STARTED', 'TEST_COMPLETED', 'BUILD_STARTED', 'BUILD_COMPLETED', 'CONTRACT_TEST_STARTED', 'CONTRACT_TEST_COMPLETED', 'PACT_TEST_STARTED', 'PACT_TEST_COMPLETED', 'POST_SCAN_STARTED', 'POST_SCAN_COMPLETED', 'VALIDATION_COMPLETED', 'VALIDATION_FAILED', 'VALIDATION_CANCELLED', 'CLEANUP_COMPLETED', 'CLEANUP_FAILED') NOT NULL,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ValidationAuditLog_repairRunId_idx`(`repairRunId`),
    INDEX `ValidationAuditLog_userId_idx`(`userId`),
    INDEX `ValidationAuditLog_projectId_idx`(`projectId`),
    INDEX `ValidationAuditLog_consumerId_idx`(`consumerId`),
    INDEX `ValidationAuditLog_repairProposalId_idx`(`repairProposalId`),
    INDEX `ValidationAuditLog_action_idx`(`action`),
    INDEX `ValidationAuditLog_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `RepairRun` ADD CONSTRAINT `RepairRun_repairProposalId_fkey` FOREIGN KEY (`repairProposalId`) REFERENCES `RepairProposal`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RepairRun` ADD CONSTRAINT `RepairRun_consumerId_fkey` FOREIGN KEY (`consumerId`) REFERENCES `Consumer`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RepairRun` ADD CONSTRAINT `RepairRun_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ValidationRun` ADD CONSTRAINT `ValidationRun_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ValidationResult` ADD CONSTRAINT `ValidationResult_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ValidationArtifact` ADD CONSTRAINT `ValidationArtifact_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ValidationArtifact` ADD CONSTRAINT `ValidationArtifact_validationRunId_fkey` FOREIGN KEY (`validationRunId`) REFERENCES `ValidationRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PatchApplication` ADD CONSTRAINT `PatchApplication_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PatchApplication` ADD CONSTRAINT `PatchApplication_repairProposalId_fkey` FOREIGN KEY (`repairProposalId`) REFERENCES `RepairProposal`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BaselineValidation` ADD CONSTRAINT `BaselineValidation_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PactValidation` ADD CONSTRAINT `PactValidation_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RepairVerification` ADD CONSTRAINT `RepairVerification_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RepairImpactResult` ADD CONSTRAINT `RepairImpactResult_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ValidationAuditLog` ADD CONSTRAINT `ValidationAuditLog_repairRunId_fkey` FOREIGN KEY (`repairRunId`) REFERENCES `RepairRun`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ValidationAuditLog` ADD CONSTRAINT `ValidationAuditLog_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ValidationAuditLog` ADD CONSTRAINT `ValidationAuditLog_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ValidationAuditLog` ADD CONSTRAINT `ValidationAuditLog_consumerId_fkey` FOREIGN KEY (`consumerId`) REFERENCES `Consumer`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ValidationAuditLog` ADD CONSTRAINT `ValidationAuditLog_repairProposalId_fkey` FOREIGN KEY (`repairProposalId`) REFERENCES `RepairProposal`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
