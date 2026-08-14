import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

const algorithm = 'aes-256-gcm';

@Injectable()
export class EncryptionService {
  constructor(private readonly config: ConfigService) {}

  encrypt(value: string | null | undefined) {
    if (!value) {
      return null;
    }
    const iv = randomBytes(12);
    const cipher = createCipheriv(algorithm, this.key(), iv);
    const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [
      'v1',
      iv.toString('base64url'),
      tag.toString('base64url'),
      encrypted.toString('base64url')
    ].join(':');
  }

  decrypt(value: string | null | undefined) {
    if (!value) {
      return null;
    }
    const [version, iv, tag, encrypted] = value.split(':');
    if (version !== 'v1' || !iv || !tag || !encrypted) {
      throw new Error('Unsupported encrypted secret format.');
    }
    const decipher = createDecipheriv(algorithm, this.key(), Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(encrypted, 'base64url')),
      decipher.final()
    ]).toString('utf8');
  }

  digest(value: string | null | undefined) {
    if (!value) {
      return null;
    }
    return createHash('sha256').update(value).digest('hex');
  }

  private key() {
    const configured = this.config.get<string>('ENCRYPTION_KEY') ?? this.config.get<string>('GITHUB_TOKEN_ENCRYPTION_KEY');
    if (!configured && process.env.NODE_ENV === 'production') {
      throw new Error('ENCRYPTION_KEY is required in production.');
    }
    return createHash('sha256').update(configured ?? 'dev-only-contractguard-encryption-key').digest();
  }
}
