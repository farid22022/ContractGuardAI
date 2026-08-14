# Final Report

## Title

ContractGuard AI: A local-first agentic developer platform for API contract impact analysis and safe repair workflow.

## Abstract

ContractGuard AI detects OpenAPI breaking changes before they propagate to dependent applications. It traces affected JavaScript/TypeScript consumer code, uses a local Ollama coding agent to explain the impact and propose a repair, validates approved repairs in an isolated Docker workflow, and creates a controlled GitHub draft pull request for human review.

## Objective

The objective is to combine deterministic software analysis with bounded AI assistance so that developers can find, understand, validate, and review API contract repairs without allowing AI to make unchecked production changes.

## System Contributions

- Deterministic OpenAPI comparison engine
- Static JS/TS consumer scanner
- Local AI impact and repair workflow
- Safe patch validation policy
- Docker validation pipeline
- GitHub draft PR automation
- Audit trail, health checks, metrics, and exportable reports

## Final Workflow

```text
Login -> Project -> Provider -> Consumer -> OpenAPI v1/v2 -> Contract diff -> Impact scan -> AI proposal -> Validation -> Approval -> Draft PR
```

## Evaluation Plan

Use `fixtures/evaluation/phase10-scenarios.json` for controlled test cases. Record deterministic classification, scanner impact accuracy, AI proposal quality, repair success, validation success, and performance measurements.

## Security Position

ContractGuard treats AI output as untrusted data. AI does not execute commands, write files, create commits, push branches, merge PRs, or deploy code. Deterministic validation and developer approval remain mandatory.

## Conclusion

ContractGuard AI is not just an OpenAPI diff tool. It is a local-first agentic developer workflow that connects contract changes to consumer impact, proposes repairs, validates them safely, and hands control back to developers through GitHub review.
