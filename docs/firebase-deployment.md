# Firebase Frontend Deployment

ContractGuard AI uses Next.js App Router with middleware and protected app pages, so deploy the frontend with Firebase App Hosting rather than static-only Firebase Hosting.

## Project

- Firebase project: `contractguardai-kucse`
- App Hosting backend ID: `contractguard-web`
- App root: `apps/web`

## Required Firebase Project State

Firebase App Hosting requires the Firebase project to use the Blaze pay-as-you-go plan. Upgrade here:

```text
https://console.firebase.google.com/project/contractguardai-kucse/usage/details
```

## Required API URL

Before deploying, update `apps/web/apphosting.yaml`:

```yaml
- variable: NEXT_PUBLIC_API_URL
  value: https://your-public-contractguard-api-domain.example/api
```

Do not use `http://localhost:4000/api` for Firebase, because a hosted browser cannot reach your local machine.

## Deploy

After the project is on Blaze and the API URL is public:

```bash
pnpm firebase:deploy
```

The deployed frontend will be available from the Firebase App Hosting backend URL shown by the Firebase CLI and console.
