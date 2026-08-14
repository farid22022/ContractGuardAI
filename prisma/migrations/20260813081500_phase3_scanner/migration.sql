-- CreateTable
CREATE TABLE `Scan` (
    `id` VARCHAR(191) NOT NULL,
    `consumerId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'RUNNING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `sourceType` ENUM('LOCAL', 'ZIP') NOT NULL,
    `rootPath` VARCHAR(1000) NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `durationMs` INTEGER NULL,
    `filesScanned` INTEGER NOT NULL DEFAULT 0,
    `filesSkipped` INTEGER NOT NULL DEFAULT 0,
    `usagesFound` INTEGER NOT NULL DEFAULT 0,
    `impactsFound` INTEGER NOT NULL DEFAULT 0,
    `errorMessage` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Scan_consumerId_idx`(`consumerId`),
    INDEX `Scan_status_idx`(`status`),
    INDEX `Scan_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ScanFile` (
    `id` VARCHAR(191) NOT NULL,
    `scanId` VARCHAR(191) NOT NULL,
    `filePath` VARCHAR(1000) NOT NULL,
    `language` ENUM('JAVASCRIPT', 'TYPESCRIPT', 'JSX', 'TSX') NOT NULL,
    `size` INTEGER NOT NULL,
    `status` ENUM('SCANNED', 'SKIPPED', 'FAILED') NOT NULL,
    `errorMessage` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ScanFile_scanId_idx`(`scanId`),
    INDEX `ScanFile_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ApiUsage` (
    `id` VARCHAR(191) NOT NULL,
    `scanId` VARCHAR(191) NOT NULL,
    `consumerId` VARCHAR(191) NOT NULL,
    `filePath` VARCHAR(1000) NOT NULL,
    `lineNumber` INTEGER NOT NULL,
    `columnNumber` INTEGER NOT NULL,
    `symbol` VARCHAR(255) NULL,
    `usageType` ENUM('ENDPOINT_CALL', 'RESPONSE_PROPERTY', 'REQUEST_PROPERTY', 'TYPE_REFERENCE', 'ENUM_REFERENCE', 'API_CLIENT', 'UNKNOWN') NOT NULL,
    `endpoint` VARCHAR(500) NULL,
    `httpMethod` VARCHAR(20) NULL,
    `propertyPath` VARCHAR(500) NULL,
    `accessType` ENUM('DIRECT', 'OPTIONAL', 'ELEMENT', 'DESTRUCTURED', 'DYNAMIC') NULL,
    `dynamicAccess` BOOLEAN NOT NULL DEFAULT false,
    `confidence` ENUM('HIGH', 'MEDIUM', 'LOW') NOT NULL DEFAULT 'MEDIUM',
    `snippet` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ApiUsage_scanId_idx`(`scanId`),
    INDEX `ApiUsage_consumerId_idx`(`consumerId`),
    INDEX `ApiUsage_endpoint_idx`(`httpMethod`, `endpoint`),
    INDEX `ApiUsage_property_idx`(`propertyPath`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ConsumerImpact` (
    `id` VARCHAR(191) NOT NULL,
    `consumerId` VARCHAR(191) NOT NULL,
    `contractChangeId` VARCHAR(191) NOT NULL,
    `scanId` VARCHAR(191) NOT NULL,
    `filePath` VARCHAR(1000) NOT NULL,
    `lineNumber` INTEGER NOT NULL,
    `columnNumber` INTEGER NOT NULL,
    `symbol` VARCHAR(255) NULL,
    `usageType` ENUM('ENDPOINT_CALL', 'RESPONSE_PROPERTY', 'REQUEST_PROPERTY', 'TYPE_REFERENCE', 'ENUM_REFERENCE', 'API_CLIENT', 'UNKNOWN') NOT NULL,
    `propertyPath` VARCHAR(500) NULL,
    `endpoint` VARCHAR(500) NULL,
    `httpMethod` VARCHAR(20) NULL,
    `confidence` ENUM('HIGH', 'MEDIUM', 'LOW') NOT NULL,
    `status` ENUM('OPEN', 'REVIEWED', 'FALSE_POSITIVE') NOT NULL DEFAULT 'OPEN',
    `message` VARCHAR(1000) NOT NULL,
    `snippet` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ConsumerImpact_consumerId_idx`(`consumerId`),
    INDEX `ConsumerImpact_contractChangeId_idx`(`contractChangeId`),
    INDEX `ConsumerImpact_scanId_idx`(`scanId`),
    INDEX `ConsumerImpact_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Scan` ADD CONSTRAINT `Scan_consumerId_fkey` FOREIGN KEY (`consumerId`) REFERENCES `Consumer`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ScanFile` ADD CONSTRAINT `ScanFile_scanId_fkey` FOREIGN KEY (`scanId`) REFERENCES `Scan`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ApiUsage` ADD CONSTRAINT `ApiUsage_scanId_fkey` FOREIGN KEY (`scanId`) REFERENCES `Scan`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ApiUsage` ADD CONSTRAINT `ApiUsage_consumerId_fkey` FOREIGN KEY (`consumerId`) REFERENCES `Consumer`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ConsumerImpact` ADD CONSTRAINT `ConsumerImpact_consumerId_fkey` FOREIGN KEY (`consumerId`) REFERENCES `Consumer`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ConsumerImpact` ADD CONSTRAINT `ConsumerImpact_contractChangeId_fkey` FOREIGN KEY (`contractChangeId`) REFERENCES `ContractChange`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ConsumerImpact` ADD CONSTRAINT `ConsumerImpact_scanId_fkey` FOREIGN KEY (`scanId`) REFERENCES `Scan`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
