import { Module } from '@nestjs/common';
import { SecretScannerService } from '../common/security/secret-scanner.service';
import { EncryptionService } from './encryption.service';

@Module({
  providers: [EncryptionService, SecretScannerService],
  exports: [EncryptionService, SecretScannerService]
})
export class SecurityModule {}
