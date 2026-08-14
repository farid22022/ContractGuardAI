# Docker Validation

ContractGuard uses Docker as the execution boundary for Phase 5 validation.

## Validator Image

The validator image is defined at `docker/validator/Dockerfile` and uses pinned `node:20.19.0-bookworm-slim`.

Build it with:

```bash
docker build -t contractguard-validator:node20 -f docker/validator/Dockerfile .
```

## Isolation

The validation container:

- Runs as the `node` user.
- Uses `VALIDATION_MEMORY_LIMIT`, `VALIDATION_CPU_LIMIT`, and `VALIDATION_PIDS_LIMIT`.
- Mounts only the temporary repair workspace.
- Does not mount `/var/run/docker.sock`.
- Does not use `privileged: true`.
- Is labeled with `contractguard=true` and `repairRunId=<id>` for cleanup.

## Network

Network is disabled by default. `VALIDATION_ALLOW_INSTALL_NETWORK=true` can allow dependency installation network access for local development, but validation commands still use the controlled command allowlist.

## Cleanup

The orchestrator removes containers and temporary workspaces in `finally` cleanup. Startup recovery marks interrupted runs failed and removes stale ContractGuard-labeled containers.
