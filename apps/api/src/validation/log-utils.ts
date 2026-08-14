const truncationMarker = '\n[LOG TRUNCATED]\n';

export function sanitizeLog(value: string, maxBytes: number) {
  return truncateLog(redactSecrets(value), maxBytes);
}

export function summarizeCommand(stage: string, status: string, exitCode: number | null) {
  if (status === 'SKIPPED') {
    return `${stage} skipped.`;
  }
  if (status === 'TIMEOUT') {
    return `${stage} timed out.`;
  }
  if (status === 'PASSED') {
    return `${stage} passed.`;
  }
  return `${stage} failed${exitCode === null ? '' : ` with exit code ${exitCode}`}.`;
}

function truncateLog(value: string, maxBytes: number) {
  if (Buffer.byteLength(value, 'utf8') <= maxBytes) {
    return value;
  }

  const keep = Math.max(1000, Math.floor((maxBytes - Buffer.byteLength(truncationMarker, 'utf8')) / 2));
  return `${value.slice(0, keep)}${truncationMarker}${value.slice(-keep)}`;
}

function redactSecrets(value: string) {
  return value
    .replace(/(authorization:\s*bearer\s+)[^\s]+/gi, '$1[REDACTED]')
    .replace(/(api[_-]?key\s*[=:]\s*)[^\s'"`]+/gi, '$1[REDACTED]')
    .replace(/(token\s*[=:]\s*)[^\s'"`]+/gi, '$1[REDACTED]')
    .replace(/(password\s*[=:]\s*)[^\s'"`]+/gi, '$1[REDACTED]')
    .replace(/(secret\s*[=:]\s*)[^\s'"`]+/gi, '$1[REDACTED]')
    .replace(/-----BEGIN [^-]+PRIVATE KEY-----[\s\S]*?-----END [^-]+PRIVATE KEY-----/g, '[REDACTED PRIVATE KEY]')
    .replace(/sk-[A-Za-z0-9_-]{20,}/g, 'sk-[REDACTED]');
}
