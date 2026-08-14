const secretPatterns: Array<[RegExp, string]> = [
  [/(gh[pousr]_[A-Za-z0-9_]{20,})/g, '[REDACTED_GITHUB_TOKEN]'],
  [/(github_pat_[A-Za-z0-9_]{20,})/g, '[REDACTED_GITHUB_TOKEN]'],
  [/(sk-[A-Za-z0-9_-]{20,})/g, '[REDACTED_API_KEY]'],
  [/(-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----)/g, '[REDACTED_PRIVATE_KEY]'],
  [/((?:password|passwd|pwd|secret|token|api[_-]?key|database_url)\s*[=:]\s*)[^\s'"`]+/gi, '$1[REDACTED]'],
  [/(mysql:\/\/[^:\s]+:)([^@\s]+)(@)/gi, '$1[REDACTED]$3']
];

export function redactSecrets(value: string) {
  return secretPatterns.reduce((current, [pattern, replacement]) => current.replace(pattern, replacement), value);
}

export function sanitizeForLog<T>(value: T): T {
  if (typeof value === 'string') {
    return redactSecrets(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForLog(item)) as T;
  }
  if (!value || typeof value !== 'object') {
    return value;
  }

  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (/password|secret|token|authorization|cookie|privatekey|databaseurl/i.test(key)) {
      result[key] = '[REDACTED]';
      continue;
    }
    result[key] = sanitizeForLog(item);
  }
  return result as T;
}
