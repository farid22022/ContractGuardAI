import { Injectable } from '@nestjs/common';

export type SecretFinding = {
  type: string;
  message: string;
};

const secretDetectors: Array<{ type: string; pattern: RegExp }> = [
  { type: 'GITHUB_TOKEN', pattern: /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/ },
  { type: 'PRIVATE_KEY', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { type: 'DATABASE_URL', pattern: /\b(?:mysql|postgres(?:ql)?):\/\/[^:\s]+:[^@\s]+@/i },
  { type: 'JWT_SECRET', pattern: /\bJWT_SECRET\s*=\s*[^\s'"`]{16,}/i },
  { type: 'API_KEY', pattern: /\b(?:api[_-]?key|secret|token)\s*[=:]\s*[A-Za-z0-9_\-]{20,}/i }
];

@Injectable()
export class SecretScannerService {
  scan(value: string | null | undefined): SecretFinding[] {
    if (!value) {
      return [];
    }
    return secretDetectors
      .filter((detector) => detector.pattern.test(value))
      .map((detector) => ({
        type: detector.type,
        message: `${detector.type} pattern detected.`
      }));
  }

  hasSecrets(value: string | null | undefined) {
    return this.scan(value).length > 0;
  }
}
