# Deployment Guide

ContractGuard AI v1.0.0 supports local and self-hosted deployment. It does not include automatic production deployment.

## Environment

Required production values:

- `DATABASE_URL`
- `JWT_SECRET`
- `ENCRYPTION_KEY`
- `FRONTEND_URL`
- `NEXT_PUBLIC_API_URL`
- `OLLAMA_BASE_URL`
- `OLLAMA_MODEL`
- GitHub App values if GitHub integration is enabled

Use long random values for `JWT_SECRET` and `ENCRYPTION_KEY`.

## Build

```bash
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm build
```

The web app uses Next.js standalone output for self-hosting.

## Docker Compose

`docker-compose.production.yml` provides a production-oriented shape:

- MySQL
- API
- Web
- Ollama
- Internal network for database and Ollama
- Public network for web/API traffic

Before production use, replace all placeholders, configure persistent volumes, configure TLS at the reverse proxy, and confirm backups.

## Health Checks

- Liveness: `/api/health`
- Readiness: `/api/health/ready`
- Authenticated system health: `/api/health/system`
- Authenticated metrics: `/api/metrics`

## Backup

See `docs/backup-and-recovery.md`.

## Production Notes

- Do not run with mock Docker or mock GitHub in production.
- Do not expose MySQL publicly.
- Keep Ollama on an internal network where possible.
- Use HTTPS so secure cookies are active.
- Rotate GitHub App credentials if exposed.
- Run `pnpm release:audit` before release.
