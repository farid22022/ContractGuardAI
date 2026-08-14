# Local AI Agent

Phase 4 adds a local-only repair proposal workflow powered by Ollama. The AI layer explains deterministic impacts and proposes repairs, but it does not replace contract comparison or source scanning.

## Configuration

```bash
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen2.5-coder:3b
OLLAMA_TEMPERATURE=0.1
AI_REQUEST_TIMEOUT_MS=120000
AI_MAX_AGENT_STEPS=5
AI_MAX_CONTEXT_CHARS=30000
AI_MAX_PATCH_FILES=3
AI_MAX_PATCH_LINES=100
```

The default model is `qwen2.5-coder:3b`. To prepare a local machine:

```bash
ollama pull qwen2.5-coder:3b
```

The app never runs this command automatically.

## Architecture

The backend flow is intentionally layered:

```text
Phase 2 OpenAPI Diff -> Contract facts
Phase 3 TypeScript Scanner -> Consumer impact facts
Phase 4 Local Agent -> Explanation, repair plan, patch proposal, test proposal
```

`GET /api/ai/status` checks whether Ollama is reachable and whether the configured model is installed. If Ollama is unavailable, Phase 2 contract comparison and Phase 3 consumer scanning continue to work.

The agent never decides whether `email` was removed or where `user.email` is used. The deterministic analyzers supply those facts; the local model receives them as bounded context.

## Workflow

1. A `ConsumerImpact` is created by deterministic scanning.
2. The developer clicks Analyze with Local AI.
3. The API creates an `AiRun` and bounded `AgentTask` records.
4. The agent collects only relevant context: contract change, consumer metadata, impact location, affected snippet, profile data, limited nearby imports, and nearby tests.
5. The agent runs four bounded tasks: impact analysis, repair planning, patch proposal, and test proposal.
6. AI JSON is validated. Invalid JSON gets one correction retry.
7. Unified diffs are validated for safe relative paths, affected-file scope, context match, file count, and changed-line limits.
8. A `RepairProposal` and optional `TestProposal` records are stored.
9. The developer approves or rejects the proposal.

Approval means the developer accepts the proposed repair for validation. The AI still does not apply the patch, run commands, commit, push, create a pull request, or merge code. Deterministic services handle patch application in a copied workspace, Docker validation, and draft PR creation after a repair is verified.

Stale proposals are detected from the original source hash before approval and validation.

## Prompt Boundary

The system prompt tells the model to treat source code, comments, strings, OpenAPI descriptions, examples, and repository files as untrusted data. Project data is inserted inside marked data sections such as `<CONTRACT_DATA>` and `<CONSUMER_CODE>`.

The backend does not log full prompts or full source code by default.

## Output Schemas

Impact analysis:

```json
{
  "summary": "string",
  "explanation": "string",
  "evidence": ["string"],
  "runtimeImpact": "string",
  "confidence": "HIGH | MEDIUM | LOW"
}
```

Repair plan:

```json
{
  "strategy": "string",
  "steps": ["string"],
  "affectedFiles": ["string"],
  "risks": ["string"],
  "confidence": "HIGH | MEDIUM | LOW"
}
```

Patch proposal:

```json
{
  "summary": "string",
  "files": [{ "path": "string", "diff": "string" }],
  "confidence": "HIGH | MEDIUM | LOW",
  "risk": "LOW | MEDIUM | HIGH"
}
```

Test proposal:

```json
{
  "framework": "string",
  "tests": [{ "filePath": "string", "testCode": "string", "reason": "string" }]
}
```

## Security

- No external AI APIs are used.
- The AI never executes commands.
- The AI never writes files.
- The AI never searches the source tree for usages.
- The AI never replaces deterministic contract or code analysis.
- Patch paths must be relative and inside the consumer root.
- `.env`, key, credential, secret, `.git`, and `node_modules` paths are rejected.
- Patch proposals are rendered as text, never raw HTML.
- AI confidence is stored separately from static analysis confidence.

## Testing

Tests use `AI_MOCK_OLLAMA=1` and fixtures from `fixtures/ai`. They do not require a running Ollama instance.

Useful mock modes:

- `AI_MOCK_OLLAMA_MODE=invalid-json`
- `AI_MOCK_OLLAMA_MODE=malicious-path`
- `AI_MOCK_OLLAMA_MODE=oversized-patch`
- `AI_MOCK_OLLAMA_MODE=unavailable`
- `AI_MOCK_OLLAMA_MODE=model-missing`

## Limitations

The AI layer proposes text only. Patch application, isolated workspaces, build/test execution, Pact validation, Docker validation, GitHub pull requests, and merge protection remain deterministic or human-controlled workflows outside the model.
