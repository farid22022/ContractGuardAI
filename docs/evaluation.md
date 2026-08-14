# Evaluation

Phase 10 separates deterministic correctness from AI usefulness.

## Research Questions

- RQ1: How accurately does deterministic OpenAPI comparison identify breaking changes?
- RQ2: How accurately does static JavaScript/TypeScript scanning identify affected consumer code?
- RQ3: How useful are local AI explanations and repair proposals for developers?
- RQ4: How often do validated repair proposals pass build, tests, contract checks, and optional Pact checks?

## Dataset

Controlled scenarios live in:

```text
fixtures/evaluation/phase10-scenarios.json
```

The dataset contains 30 scenarios across breaking, non-breaking, false-positive, false-negative, scanner, and AI-repair categories.

## Metrics

- Breaking-change precision and recall
- False positive count
- False negative count
- Scanner affected-file accuracy
- AI explanation correctness
- AI repair correctness
- Patch validity
- Repair success rate
- Validation success rate
- Average OpenAPI comparison time
- Average consumer scan time
- Average AI inference time
- Average Docker validation time

Do not invent benchmark values. Record real numbers from the target machine.

## Local Evaluation Command

```bash
pnpm evaluate
```

This validates the dataset and writes:

```text
docs/generated/phase10-evaluation-results.md
```

## Human Evaluation Rubric

Score each AI proposal from 0 to 2:

- 0: Incorrect or unsafe
- 1: Partially correct, needs significant human work
- 2: Correct, focused, and reviewable

Review:

- What changed
- Why it is breaking
- Which consumer is affected
- Which file/line is affected
- Whether the repair is scoped and safe
- Whether the generated test targets the contract change
