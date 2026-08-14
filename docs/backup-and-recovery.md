# Backup and Recovery

## Backup Policy

- Back up the MySQL database at least daily for demos and at least hourly for production pilots.
- Store backups in encrypted storage with access restricted to operators.
- Retain daily backups for 14 days and weekly backups for 8 weeks unless project policy requires more.
- Test restores before any production demo or release.

## Restore Procedure

1. Stop API and worker processes.
2. Restore the latest verified MySQL backup into an isolated database.
3. Run `pnpm db:migrate` against the restored database.
4. Start the API and check `GET /api/health/ready`.
5. Start the frontend and confirm login plus dashboard access.
6. Review `/system` for Docker, Ollama, GitHub, queue, and storage status.

## Failure Recovery

- Database failure: restore backup, run migrations, restart API.
- Worker/API crash: restart API; stale validation and analysis jobs are marked failed by startup recovery.
- Docker failure: validation requests fail closed until Docker health is restored.
- Ollama failure: deterministic contract comparison and impact scanning continue; AI repair generation is unavailable.
- GitHub failure: local records remain available; sync, analysis fetches, and PR creation fail with safe errors.
