# Padosi 2.0

Padosi helps verified neighbours discover and safely exchange items and services.
This branch starts a TypeScript monorepo alongside the preserved Java prototype.

## Local setup

Requirements: Node.js 24+, pnpm 10+, and Docker with Compose.

1. Copy `.env.example` to `.env` and adjust local settings.
2. Start PostgreSQL/PostGIS: `docker compose up -d`
3. Install dependencies: `pnpm install`
4. Apply migrations: `pnpm db:migrate`
5. Seed the clearly marked local demo: `pnpm demo:seed`
6. Start the API and web app: `pnpm dev`

The web app uses `http://localhost:3000`; the API uses `http://localhost:3001`.
LiveKit is not integrated in this branch; the available speech/text option is a
clearly labelled browser fallback. No external model or paid API calls are made.
The MCP server is a separate stdio process for an MCP host:
`pnpm --filter @padosi/agent dev`. Set `PADOSI_SESSION_TOKEN` to a verified
resident session before using its live inventory search tool.

## Current status

See [PROGRESS.md](./PROGRESS.md), [docs/ENVIRONMENT.md](./docs/ENVIRONMENT.md),
and [docs/KNOWN_LIMITATIONS.md](./docs/KNOWN_LIMITATIONS.md). This is an
in-progress MVP branch, not a production-ready service.
