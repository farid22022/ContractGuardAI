import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const skippedDirectories = new Set([
  '.git',
  '.next',
  '.pnpm-store',
  '.turbo',
  'coverage',
  'dist',
  'node_modules',
  '.contractguard-workspaces'
]);
const skippedFiles = new Set([
  '.env',
  'dev.log',
  'dev.err.log',
  'dev-server.log',
  'dev-server.err.log',
  'prisma/dev.db',
  'prisma/test.db'
]);
const patterns = [
  { name: 'GitHub token', regex: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g },
  { name: 'OpenAI API key', regex: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { name: 'AWS access key', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'Private key block', regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  {
    name: 'Old local database password',
    regex: new RegExp(
      `ContractGuard${String.fromCharCode(64)}123|ContractGuard${String.fromCharCode(37)}40123`,
      'g'
    )
  }
];

const findings = [];

await scanDirectory(root);

if (findings.length > 0) {
  console.error('Secret scan failed.');
  for (const finding of findings) {
    console.error(`- ${finding.file}: ${finding.name}`);
  }
  process.exitCode = 1;
} else {
  console.log('Secret scan passed. No real token/key patterns were found in repository files.');
}

async function scanDirectory(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    const relative = normalize(path.relative(root, absolute));
    if (entry.isDirectory()) {
      if (!skippedDirectories.has(entry.name)) {
        await scanDirectory(absolute);
      }
      continue;
    }
    if (!entry.isFile() || shouldSkipFile(relative)) {
      continue;
    }
    const fileStat = await stat(absolute);
    if (fileStat.size > 1024 * 1024) {
      continue;
    }
    const content = await readFile(absolute, 'utf8').catch(() => '');
    for (const pattern of patterns) {
      pattern.regex.lastIndex = 0;
      if (pattern.regex.test(content)) {
        findings.push({ file: relative, name: pattern.name });
      }
    }
  }
}

function shouldSkipFile(relativePath) {
  if (skippedFiles.has(relativePath)) {
    return true;
  }
  return relativePath.endsWith('.db')
    || relativePath.endsWith('.log')
    || relativePath.endsWith('.tsbuildinfo')
    || relativePath.includes('/.env.');
}

function normalize(value) {
  return value.replaceAll(path.sep, '/');
}
