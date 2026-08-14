# Scanner

ContractGuard AI Phase 3 adds a read-only JavaScript and TypeScript scanner for consumer projects.

## Architecture

The backend scanner lives in `apps/api/src/scanner`:

- `discovery` verifies local roots, walks source files, skips ignored folders, and records skipped or failed files.
- `archive` extracts ZIP uploads into an isolated temporary folder and rejects traversal paths.
- `parser` uses the TypeScript Compiler API for `.js`, `.jsx`, `.ts`, and `.tsx`.
- `analysis` detects imports, API clients, endpoint calls, request properties, response properties, optional access, destructuring, element access, enum comparisons, and simple wrapper functions.
- `matching` compares detected usages with breaking contract changes.
- `storage` persists scans, files, API usages, and consumer impacts.

## Supported Clients

- `fetch()`
- `axios()`
- `axios.get/post/put/patch/delete`
- `axios.create()` clients such as `api.get(...)`
- Common client names such as `api`, `apiClient`, `client`, `http`, `httpClient`, and `request`
- Simple wrapper functions such as `getUser()` that return `response.data`

## Safety

The scanner never executes consumer code. It does not run installs, builds, tests, package scripts, Node entrypoints, or shell commands. ZIP uploads are extracted with path traversal checks and cleaned up after scanning.

Set `SCANNER_ALLOWED_ROOTS` to restrict local scanning roots, for example:

```bash
SCANNER_ALLOWED_ROOTS=E:\projectE\ContractGuardAI\fixtures\consumers
```

If `SCANNER_ALLOWED_ROOTS` is not set, local development scans can read the explicitly configured consumer path.

## Confidence

- `HIGH`: exact method/path match with a direct AST relationship.
- `MEDIUM`: exact method/path match with broader request or parameter impact.
- `LOW`: dynamic endpoint or heuristic client detection.

All impact messages use “potentially affected” language because static analysis cannot prove every runtime path.

## Limitations

The scanner uses deterministic local AST analysis. It does not perform full TypeScript type checking, execute code, infer semantic renames, inspect Python/Java/etc., clone GitHub repositories, create patches, or call AI models.
