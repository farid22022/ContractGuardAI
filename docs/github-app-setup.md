# GitHub App Setup

Use a GitHub App for ContractGuard. Do not use a personal access token for production automation.

## Create the App

1. Open GitHub developer settings.
2. Create a new GitHub App.
3. Set the app name, for example `ContractGuard AI`.
4. Set the homepage URL to the ContractGuard frontend URL.
5. Set the callback URL to:

```text
http://localhost:4000/api/github/callback
```

6. Set the webhook URL to:

```text
https://your-public-domain.example/api/github/webhook
```

For local webhook testing, use a secure tunnel such as ngrok or Cloudflare Tunnel. Do not commit tunnel credentials.

## Permissions

Use minimum repository permissions:

- Contents: read and write
- Pull requests: read and write
- Metadata: read
- Checks: read
- Commit statuses: read

Do not request administration, organization administration, Actions write, deployments write, or security administration for the MVP.

## Events

Subscribe to:

- Installation
- Installation repositories
- Pull request
- Push
- Check run
- Check suite

## Private Key

Generate a private key for the GitHub App. Store it in `.env` only.

Never:

- commit the private key
- send it to the frontend
- store it in the database
- log it

## Environment

Add the GitHub App values to `.env`:

```bash
GITHUB_APP_ID=""
GITHUB_APP_NAME="contractguard-ai"
GITHUB_CLIENT_ID=""
GITHUB_CLIENT_SECRET=""
GITHUB_PRIVATE_KEY=""
GITHUB_WEBHOOK_SECRET=""
GITHUB_CALLBACK_URL="http://localhost:4000/api/github/callback"
GITHUB_API_URL="https://api.github.com"
GITHUB_API_VERSION="2022-11-28"
GITHUB_WEBHOOK_AUTO_ANALYZE=1
MAX_GITHUB_PATCH_FILES=3
```

If the private key is stored on one line, replace newlines with `\n`. The backend converts them back before signing the app JWT.

## Install the App

1. Sign in to ContractGuard.
2. Open `/github` or `/settings/integrations/github`.
3. Click `Connect GitHub`.
4. Install the GitHub App on the user account or organization.
5. Select only the repositories ContractGuard should access.
6. Return through `/api/github/callback`.
7. Connect an authorized repository to a ContractGuard project.

## Draft PR Flow

After Phase 5 marks a repair as `VERIFIED`, open the repair run detail page and choose `Create Draft PR`.

ContractGuard will:

- verify GitHub connection
- verify repository configuration
- verify the base branch
- verify the validated patch hash
- verify the current file still matches the validated source
- create a `contractguard/repair/...` branch
- create one atomic commit
- open a draft PR

ContractGuard will not merge the PR.
