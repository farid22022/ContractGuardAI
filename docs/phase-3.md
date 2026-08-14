# Phase 3

Phase 3 implements JavaScript/TypeScript Consumer Code Scanner & Impact Analysis.

## Features

- Local consumer project scans
- ZIP source archive scans
- JS, JSX, TS, and TSX parsing
- File discovery with ignored build/dependency folders
- Large-file and malformed-file handling
- API usage detection
- Endpoint normalization and OpenAPI path-template matching
- Response property usage detection
- Request property detection where statically visible
- Consumer impact persistence and review status
- JSON scan report download
- Consumer scan UI, scan detail UI, impact detail UI, and finding/contract-change integration

## Database Models

- `Scan`
- `ScanFile`
- `ApiUsage`
- `ConsumerImpact`

New enums track scan status, file status, source type, usage type, property access type, confidence, and impact status.

## API Endpoints

- `POST /api/consumers/:consumerId/scans`
- `POST /api/consumers/:consumerId/scans/archive`
- `GET /api/consumers/:consumerId/scans`
- `GET /api/scans/:scanId`
- `GET /api/scans/:scanId/report`
- `GET /api/impacts/:impactId`
- `PATCH /api/impacts/:impactId/status`
- `GET /api/contract-changes/:changeId/impacts`
- `GET /api/consumers/:consumerId/impacts`

## Demo Fixture

The seed consumer `Customer Frontend` points to:

```text
fixtures/consumers/basic-nextjs
```

It calls:

```ts
const user = await getUser(id);
console.log(user.email);
```

When the `Customer API Contract` changes `GET /users/{id}` by removing `email`, the scanner links that breaking contract change to the actual source file and line.

## Not Implemented

Phase 3 does not implement AI repair, Ollama/Qwen, Pact, Docker validation, GitHub OAuth, GitHub scanning, PR creation, or automatic consumer source modification.
