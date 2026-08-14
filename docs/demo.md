# Demo Guide

## Demo Account

- Email: `demo@contractguard.local`
- Password: `demo-password`

The seed account is for local demonstration only.

## Demo Files

- Provider v1: `fixtures/demo/provider/openapi-v1.yaml`
- Provider v2: `fixtures/demo/provider/openapi-v2.yaml`
- Consumer: `fixtures/demo/consumer`

## Demo Story

The provider changes the customer profile response:

```diff
- email
+ primaryEmail
```

The consumer still reads:

```ts
const email = user.email;
```

ContractGuard detects the breaking change, finds the affected consumer line, creates an AI repair proposal, validates it, and prepares a GitHub draft PR after approval.

## Live Demo Steps

1. Start the app with `pnpm dev`.
2. Log in with the demo account.
3. Open the seeded project or create a new project.
4. Upload the v1 OpenAPI file.
5. Upload the v2 OpenAPI file.
6. Compare versions and show the breaking change.
7. Add or open the demo consumer.
8. Scan `fixtures/demo/consumer`.
9. Open the impact in `Profile.tsx`.
10. Run AI analysis.
11. Show the explanation, patch, and generated test.
12. Approve the repair.
13. Run validation.
14. Create a draft PR in mock GitHub mode.
15. Export the analysis report as Markdown.

## Backup Demo

If Ollama, Docker, or GitHub is unavailable:

- Use mock GitHub mode.
- Use mock Docker mode for validation.
- Use the stored seeded data.
- Show screenshots or exported Markdown/JSON analysis reports.
