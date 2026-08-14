# Phase 10 Evaluation Results

Generated: 2026-08-13T18:31:30.446Z

This report validates the controlled Phase 10 dataset shape and summarizes the expected classifications. It does not fabricate live Ollama, Docker, or repository-size benchmark numbers; those must be recorded from an actual machine run.

## Dataset

- Scenarios: 32
- Breaking cases: 24
- Non-breaking cases: 6
- Unknown/limited cases: 2
- Consumer scanner cases: 10
- AI repair cases: 5
- Dataset validation time: 24 ms

## Required Live Measurements

- OpenAPI comparison time
- Consumer scan time
- AI explanation and repair time
- Docker validation time
- Repair success rate
- Validation success rate
- Failure recovery observations

## Scenario Index

| ID | Classification | Category | Expected repair |
| --- | --- | --- | --- |
| bc-001 | BREAKING | openapi-diff | Replace user.email with user.primaryEmail. |
| bc-002 | BREAKING | openapi-diff | Move the consumer to the replacement endpoint or keep provider compatibility. |
| bc-003 | BREAKING | openapi-diff | Use the new creation endpoint or restore POST /users. |
| bc-004 | BREAKING | openapi-diff | Pass an explicit status query value. |
| bc-005 | BREAKING | openapi-diff | Convert the page value to an integer before calling the API. |
| bc-006 | BREAKING | openapi-diff | Collect and send email or keep it optional in the provider. |
| bc-007 | BREAKING | openapi-diff | Send displayName instead of nickname. |
| bc-008 | BREAKING | openapi-diff | Render number formatting instead of calling string methods. |
| bc-009 | BREAKING | openapi-diff | Update the UI status mapping and migration behavior. |
| bc-010 | BREAKING | openapi-diff | Parse CSV or keep JSON compatibility. |
| bc-011 | BREAKING | openapi-diff | Attach an access token or use a public endpoint. |
| bc-012 | BREAKING | openapi-diff | Update the configured API base URL after compatibility review. |
| nb-001 | NON_BREAKING | openapi-diff | No repair required. |
| nb-002 | NON_BREAKING | openapi-diff | No repair required. |
| nb-003 | NON_BREAKING | openapi-diff | No repair required. |
| nb-004 | NON_BREAKING | openapi-diff | Optionally add UI handling for ENTERPRISE. |
| nb-005 | NON_BREAKING | openapi-diff | No repair required. |
| fp-001 | BREAKING | consumer-scanner | No consumer repair required for this application. |
| fp-002 | NON_BREAKING | consumer-scanner | No repair required. |
| fn-001 | UNKNOWN | consumer-scanner | Human review should update key to primaryEmail if confirmed. |
| fn-002 | UNKNOWN | consumer-scanner | Human review should inspect generated endpoint calls. |
| scan-001 | BREAKING | consumer-scanner | Replace user.email with user.primaryEmail. |
| scan-002 | BREAKING | consumer-scanner | Replace data.email with data.primaryEmail. |
| scan-003 | BREAKING | consumer-scanner | Send primaryEmail in the request body. |
| scan-004 | BREAKING | consumer-scanner | Replace user.email with user.primaryEmail. |
| scan-005 | BREAKING | consumer-scanner | Destructure primaryEmail instead of email. |
| scan-006 | BREAKING | consumer-scanner | Use user?.primaryEmail. |
| ai-001 | BREAKING | ai-repair | Replace user.email with user.primaryEmail. |
| ai-002 | BREAKING | ai-repair | Use number formatting instead of string casing. |
| ai-003 | BREAKING | ai-repair | Require email in the form and include it in the body. |
| ai-004 | BREAKING | ai-repair | Remove or migrate the DELETED branch after product review. |
| ai-005 | BREAKING | ai-repair | Attach Authorization header using the existing auth token provider. |
