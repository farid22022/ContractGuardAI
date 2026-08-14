# Testing Guide

## Commands

```bash
pnpm lint
pnpm test
pnpm build
pnpm security:scan
pnpm evaluate
pnpm release:audit
```

## Automated Coverage

The API E2E runner covers:

- Authentication, session, and password reset
- Project, provider, consumer, contract, finding ownership
- OpenAPI validation and comparison
- Breaking and non-breaking change classification
- Consumer scanner and ZIP traversal protection
- Local AI mock success and failure modes
- Repair approval and rejection
- Docker validation mock flow
- GitHub connection, repository sync, analysis, draft PR, webhook signature, and webhook dedupe
- Health, metrics, notifications, activity trail, and exportable analysis report

The web test suite covers:

- Authentication form rendering and submission behavior

## Manual Acceptance Test

1. Log in as `demo@contractguard.local`.
2. Create or open a demo project.
3. Register a provider and consumer.
4. Upload `fixtures/demo/provider/openapi-v1.yaml`.
5. Upload `fixtures/demo/provider/openapi-v2.yaml`.
6. Compare versions.
7. Confirm removed `email` is marked breaking.
8. Scan `fixtures/demo/consumer`.
9. Confirm `src/components/Profile.tsx` is affected.
10. Run AI analysis.
11. Review the repair proposal.
12. Approve the proposal.
13. Run validation.
14. Confirm validation result is recorded.
15. Create a draft PR in mock GitHub mode.
16. Export the analysis report as Markdown.

## Security Test Checklist

- Authentication bypass
- Authorization bypass and IDOR
- SQL injection
- XSS in user fields, OpenAPI descriptions, AI output, errors, and file content
- CSRF-sensitive mutation flow
- SSRF through repository URLs or API URLs
- Path traversal in local paths, ZIP files, repository paths, and patch paths
- Command injection in repository names, branch names, package scripts, and validation commands
- Upload abuse and large archive handling
- Rate-limit bypass
- Token exposure and log redaction

## Failure Injection

- Stop MySQL and check `/api/health/ready`.
- Stop Ollama and check that contract diff and scanning still work while AI status reports unavailable.
- Stop Docker and check validation fails gracefully.
- Disconnect GitHub and check local analysis remains available.
