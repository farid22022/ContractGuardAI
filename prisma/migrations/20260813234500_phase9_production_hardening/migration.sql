CREATE TABLE `PasswordResetToken` (
  `id` VARCHAR(191) NOT NULL,
  `userId` VARCHAR(191) NOT NULL,
  `tokenHash` CHAR(64) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `usedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `PasswordResetToken_tokenHash_key`(`tokenHash`),
  INDEX `PasswordResetToken_userId_idx`(`userId`),
  INDEX `PasswordResetToken_expiresAt_idx`(`expiresAt`),
  INDEX `PasswordResetToken_usedAt_idx`(`usedAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `GitHubConnection`
  ADD COLUMN `encryptedAccessToken` TEXT NULL,
  ADD COLUMN `accessTokenDigest` CHAR(64) NULL,
  ADD COLUMN `tokenExpiresAt` DATETIME(3) NULL;

CREATE INDEX `GitHubConnection_accessTokenDigest_idx` ON `GitHubConnection`(`accessTokenDigest`);
CREATE INDEX `GitHubAnalysis_project_status_created_idx` ON `GitHubAnalysis`(`projectId`, `status`, `createdAt`);

ALTER TABLE `PasswordResetToken`
  ADD CONSTRAINT `PasswordResetToken_userId_fkey`
  FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
