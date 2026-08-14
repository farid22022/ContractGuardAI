# Final Presentation Outline

## Slide 1: Title

ContractGuard AI: Local-first agentic API contract impact analysis and repair.

## Slide 2: Problem

Breaking API changes often reach consumers late and are hard to trace manually.

## Slide 3: Existing Gap

OpenAPI diff tools show contract changes, but usually do not connect them to exact consumer code, repair proposals, validation, and PR workflow.

## Slide 4: Solution

ContractGuard detects breaking changes, finds affected JS/TS code, proposes a repair with local AI, validates it in Docker, and creates a draft PR after approval.

## Slide 5: Architecture

Show deterministic core, local AI agent, validation sandbox, and GitHub workflow.

## Slide 6: Contract Detection

OpenAPI version comparison and breaking-change rules.

## Slide 7: Consumer Impact

Scanner identifies file, line, endpoint, property, and confidence.

## Slide 8: Agentic AI

Observe, reason, plan, propose patch, propose test. AI does not execute or merge.

## Slide 9: Validation

Patch policy, isolated workspace, typecheck, tests, build, contract checks, Pact, post-scan.

## Slide 10: GitHub Workflow

Verified repair branch, atomic commit, draft PR, webhook and check status tracking.

## Slide 11: Security

Ownership checks, token encryption, webhook signatures, secret redaction, rate limits, path safety, sandbox controls.

## Slide 12: Results

Show evaluation dataset size, E2E status, build status, and any live benchmark numbers measured on the demo machine.

## Slide 13: Limitations

REST/OpenAPI and JS/TS only, dynamic code limitations, local model performance variance.

## Slide 14: Future Work

More languages, GraphQL/gRPC, richer evaluation, hosted demo, PR update loop.

## Slide 15: Conclusion

AI proposes, system validates, developer approves, GitHub PR enables human review.
