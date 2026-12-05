# Test report

## Local results

- `pnpm lint`: passed (ESLint).
- `pnpm typecheck`: passed across shared, API, MCP, and web packages.
- `pnpm test`: passed; shared intent tests 2/2 and reservation state-machine
  test 1/1. PostgreSQL concurrency test was skipped because
  `PADOSI_RUN_DB_TESTS` was not enabled.
- `pnpm build`: passed for shared, API, MCP agent, and Next web app.
- Development smoke: web `/` and API `/api/docs` returned HTTP 200. API
  `/api/health` returned HTTP 503 because PostgreSQL is not running locally.
  Nest dependency injection initialized successfully with the compiled
  development runner.

The database migration, demo seed, database integration test, and full demo have
not been run locally. CI is configured to run the migration and concurrency test
against PostGIS.
