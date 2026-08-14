# Security Policy

## Supported Scope

ContractGuard AI v1.0.0 supports:

- REST/OpenAPI 3.0 and 3.1 contracts
- JavaScript and TypeScript consumers
- Local Ollama models
- Docker-based validation
- GitHub App style repository workflows

The project intentionally does not support automatic production deployment, automatic PR merging, cloud AI dependency, GraphQL, gRPC, Python consumers, Java consumers, or C# consumers in v1.0.0.

## Security Model

ContractGuard separates deterministic controls from AI assistance:

```text
Deterministic analysis -> AI proposal -> deterministic validation -> developer approval -> draft PR
```

AI output is treated as untrusted. It is stored as text, validated before use, and never executed directly.

## Implemented Controls

- Passwords are hashed with bcrypt.
- Session tokens are stored in HTTP-only cookies.
- GitHub access tokens are encrypted at rest and token digests are not returned to the frontend.
- All protected resources are scoped through backend ownership checks.
- API input uses DTO validation, upload limits, path checks, and pagination caps.
- GitHub webhooks require signature verification and delivery deduplication.
- Patch proposals are limited by file count, line count, file scope, path policy, and source context.
- Secret-like content is rejected from proposed patches and redacted from logs.
- Docker validation uses isolated workspaces, resource limits, no default network, and non-root validator images.
- Health checks, request IDs, structured logging, job caps, startup recovery, and graceful component degradation are implemented.

## Reporting Security Issues

This is a local university/portfolio project. Do not disclose a suspected issue publicly before the maintainer has reviewed it.

When reporting, include:

- A short issue summary
- Steps to reproduce
- Expected and actual behavior
- Affected endpoint, page, or workflow
- Whether secrets, source code, repositories, or user data are exposed

## Final Review Checklist

- Authentication bypass
- Authorization bypass and IDOR
- Path traversal
- File upload abuse
- Command injection
- XSS from user, OpenAPI, file, error, or AI output
- SSRF through URLs or repository inputs
- Rate-limit bypass
- Token and secret exposure
- Docker sandbox escape assumptions
- Prompt injection in code, comments, OpenAPI descriptions, and AI inputs
