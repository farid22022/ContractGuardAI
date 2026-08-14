-- CreateTable
CREATE TABLE `Contract` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` TEXT NULL,
    `providerId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Contract_providerId_idx`(`providerId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ContractVersion` (
    `id` VARCHAR(191) NOT NULL,
    `contractId` VARCHAR(191) NOT NULL,
    `versionLabel` VARCHAR(120) NOT NULL,
    `specification` LONGTEXT NOT NULL,
    `normalizedSpecification` LONGTEXT NOT NULL,
    `specificationFormat` ENUM('JSON', 'YAML') NOT NULL,
    `openapiVersion` VARCHAR(20) NOT NULL,
    `contentHash` CHAR(64) NOT NULL,
    `source` ENUM('UPLOAD', 'LOCAL', 'GITHUB') NOT NULL DEFAULT 'UPLOAD',
    `commitSha` VARCHAR(100) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ContractVersion_contractId_versionLabel_key`(`contractId`, `versionLabel`),
    UNIQUE INDEX `ContractVersion_contractId_contentHash_key`(`contractId`, `contentHash`),
    INDEX `ContractVersion_contractId_idx`(`contractId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ContractChange` (
    `id` VARCHAR(191) NOT NULL,
    `contractId` VARCHAR(191) NOT NULL,
    `oldVersionId` VARCHAR(191) NOT NULL,
    `newVersionId` VARCHAR(191) NOT NULL,
    `comparisonId` CHAR(64) NOT NULL,
    `fingerprint` CHAR(64) NOT NULL,
    `changeType` ENUM('ENDPOINT_ADDED', 'ENDPOINT_REMOVED', 'METHOD_ADDED', 'METHOD_REMOVED', 'PARAMETER_ADDED', 'PARAMETER_REMOVED', 'REQUIRED_PARAMETER_ADDED', 'PARAMETER_TYPE_CHANGED', 'PARAMETER_NULLABILITY_CHANGED', 'PARAMETER_ENUM_VALUE_ADDED', 'PARAMETER_ENUM_VALUE_REMOVED', 'REQUEST_PROPERTY_ADDED', 'REQUEST_PROPERTY_REMOVED', 'REQUEST_PROPERTY_TYPE_CHANGED', 'REQUIRED_REQUEST_PROPERTY_ADDED', 'REQUIRED_REQUEST_PROPERTY_REMOVED', 'REQUEST_PROPERTY_NULLABILITY_CHANGED', 'REQUEST_ENUM_VALUE_ADDED', 'REQUEST_ENUM_VALUE_REMOVED', 'REQUEST_CONTENT_TYPE_CHANGED', 'RESPONSE_ADDED', 'RESPONSE_REMOVED', 'RESPONSE_PROPERTY_ADDED', 'RESPONSE_PROPERTY_REMOVED', 'RESPONSE_PROPERTY_TYPE_CHANGED', 'RESPONSE_PROPERTY_NULLABILITY_CHANGED', 'RESPONSE_PROPERTY_REQUIRED_CHANGED', 'RESPONSE_ENUM_VALUE_ADDED', 'RESPONSE_ENUM_VALUE_REMOVED', 'RESPONSE_CONTENT_TYPE_CHANGED', 'SCHEMA_PROPERTY_ADDED', 'SCHEMA_PROPERTY_REMOVED', 'SCHEMA_PROPERTY_TYPE_CHANGED', 'SCHEMA_REQUIRED_PROPERTY_ADDED', 'SCHEMA_REQUIRED_PROPERTY_REMOVED', 'SCHEMA_ENUM_VALUE_ADDED', 'SCHEMA_ENUM_VALUE_REMOVED', 'SCHEMA_NULLABILITY_CHANGED', 'SECURITY_REQUIREMENT_ADDED', 'SECURITY_REQUIREMENT_REMOVED', 'SERVER_CHANGED', 'OPERATION_ID_CHANGED', 'TAGS_CHANGED') NOT NULL,
    `category` ENUM('ENDPOINT', 'PARAMETER', 'REQUEST_BODY', 'RESPONSE', 'SCHEMA', 'SECURITY', 'PROPERTY', 'ENUM', 'SERVER') NOT NULL,
    `severity` ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO') NOT NULL,
    `breaking` BOOLEAN NOT NULL,
    `path` VARCHAR(500) NULL,
    `method` VARCHAR(20) NULL,
    `location` JSON NULL,
    `oldValue` JSON NULL,
    `newValue` JSON NULL,
    `summary` VARCHAR(500) NOT NULL,
    `description` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ContractChange_pair_fingerprint_key`(`contractId`, `oldVersionId`, `newVersionId`, `fingerprint`),
    INDEX `ContractChange_pair_idx`(`contractId`, `oldVersionId`, `newVersionId`),
    INDEX `ContractChange_comparison_idx`(`comparisonId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Finding` (
    `id` VARCHAR(191) NOT NULL,
    `projectId` VARCHAR(191) NOT NULL,
    `contractChangeId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NOT NULL,
    `severity` ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO') NOT NULL,
    `status` ENUM('OPEN', 'RESOLVED', 'IGNORED') NOT NULL DEFAULT 'OPEN',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Finding_contractChangeId_key`(`contractChangeId`),
    INDEX `Finding_projectId_idx`(`projectId`),
    INDEX `Finding_status_idx`(`status`),
    INDEX `Finding_severity_idx`(`severity`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Contract` ADD CONSTRAINT `Contract_providerId_fkey` FOREIGN KEY (`providerId`) REFERENCES `ApiProvider`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ContractVersion` ADD CONSTRAINT `ContractVersion_contractId_fkey` FOREIGN KEY (`contractId`) REFERENCES `Contract`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ContractChange` ADD CONSTRAINT `ContractChange_contractId_fkey` FOREIGN KEY (`contractId`) REFERENCES `Contract`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ContractChange` ADD CONSTRAINT `ContractChange_oldVersionId_fkey` FOREIGN KEY (`oldVersionId`) REFERENCES `ContractVersion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ContractChange` ADD CONSTRAINT `ContractChange_newVersionId_fkey` FOREIGN KEY (`newVersionId`) REFERENCES `ContractVersion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Finding` ADD CONSTRAINT `Finding_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Finding` ADD CONSTRAINT `Finding_contractChangeId_fkey` FOREIGN KEY (`contractChangeId`) REFERENCES `ContractChange`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
