# Implementation log

## Padosi 2.0 start

- Created `padosi-v2` from commit `16ab595`; existing Java app and SQL are now
  preserved under `legacy/` and in Git history.
- Environment: Node 26.14.0, npm 11.21.3, pnpm 10.34.9, Git 2.56.1; Docker,
  PostgreSQL CLI/server, and configured LiveKit/model/STT/TTS credentials were
  not detected.
- Official NestJS performance docs recommend `NodeAdapter` from Nest 12.3
  because it benchmarked ahead of Express/Fastify; use it for this API.
- Official MCP TypeScript v2 uses split `@modelcontextprotocol/server` and
  `@modelcontextprotocol/client` packages; use the v2 package line.
- Nest/Next/MCP apps compile. API HTTP smoke test returned OpenAPI HTTP 200 and
  the expected database-unavailable HTTP 503; no local database workflows ran.
