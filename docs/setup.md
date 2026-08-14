# Setup

## Requirements

- Node.js 22 or newer
- pnpm 10 or newer
- MySQL 8 or compatible
- Docker Desktop for real validation
- Ollama for real local AI

PowerShell may block `pnpm.ps1` on some Windows machines. If that happens, use `pnpm.cmd`.

## Environment

Create `.env` from `.env.example`:

```bash
cp .env.example .env
```

Set these required values:

```bash
DATABASE_URL="mysql://contractguard:<url-encoded-password>@127.0.0.1:3306/contractguard"
JWT_SECRET="replace-with-a-long-random-secret"
ENCRYPTION_KEY="replace-with-32-bytes-or-longer-random-secret"
FRONTEND_URL="http://localhost:3000"
NEXT_PUBLIC_API_URL="http://localhost:4000/api"
```

If your database password contains `@`, encode it as `%40` in `DATABASE_URL`.

## Install

```bash
pnpm install
pnpm db:migrate
pnpm db:seed
```

## Run

```bash
pnpm dev
```

Ports:

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:4000`
- API: `http://localhost:4000/api`

Health:

```bash
curl http://localhost:4000/api/health
```

## Demo Account

- Email: `demo@contractguard.local`
- Password: `demo-password`

This account is for local development and demo only.

## Ollama

Install Ollama, start it, and pull the default local coding model:

```bash
ollama pull qwen2.5-coder:3b
```

The app does not download models automatically.

## Docker Validator

Build the validator image if you want real validation:

```bash
docker build -t contractguard-validator:node20 docker/validator
```

For local tests, the API uses mock Docker through environment flags.

## GitHub

Local demos can use `GITHUB_MOCK=1`. Live GitHub mode requires:

- GitHub App ID
- Private key
- Client ID and secret
- Webhook secret
- Public webhook route

See `docs/github-app-setup.md`.

## Demo Scenario

Use:

- `fixtures/demo/provider/openapi-v1.yaml`
- `fixtures/demo/provider/openapi-v2.yaml`
- `fixtures/demo/consumer`

Expected story: `email` is removed from the API response and replaced by `primaryEmail`; the consumer still reads `user.email`.

## Verification

```bash
pnpm security:scan
pnpm evaluate
pnpm lint
pnpm test
pnpm build
```

Or run the full release audit:

```bash
pnpm release:audit
```
