# Progress

## Completed in this milestone

- Preserved the Java console prototype and its history; created the `padosi-v2`
  branch from the pushed checkpoint and moved legacy files under `legacy/`.
- Recorded the local environment, legacy audit, architecture, and limitations.
- Built a pnpm monorepo with Next.js, NestJS, shared schemas, an MCP v2 server,
  PostGIS Compose configuration, and a versioned SQL migration.
- Implemented Argon2id registration/login, revocable HTTP-only sessions,
  verified society membership/admin verification, society-scoped listings and
  requests, deterministic text matching, and confirmation-gated publication.
- Implemented reservation preparation with user-bound confirmation tokens,
  idempotency, row locking, half-open GiST exclusion constraints, and the
  REQUESTED → COMPLETED lifecycle.
- Added a demo seed, OpenAPI, browser speech/text fallback, CI, and a real
  PostgreSQL concurrency test for Docker-capable CI.
- Production build, ESLint, TypeScript checks, and unit tests pass locally.
- Development smoke verifies the web page and OpenAPI return HTTP 200; Nest
  dependency injection initializes with the compiled API runner. Health
  accurately reports unavailable because this machine has no PostgreSQL server.

## Not yet complete

- Database migration, demo seeding, and overlapping-reservation test have not
  run locally because Docker/PostgreSQL are absent.
- LiveKit voice, production STT/TTS/LLM, full MCP tool coverage, reset/email
  verification, society creation/invites, cancellation/rejection/disputes,
  reviews, messaging, moderation, analytics, Playwright, and deployment.
