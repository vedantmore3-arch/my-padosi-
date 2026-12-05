# Architecture

Padosi 2.0 is a pnpm TypeScript monorepo:

- `apps/web`: Next.js resident interface.
- `apps/api`: NestJS modular REST API, OpenAPI, Drizzle ORM.
- `apps/agent`: MCP TypeScript v2 server; tools call authenticated API routes,
  never direct SQL.
- `packages/shared`: runtime validation and shared domain types.
- PostgreSQL/PostGIS: migrations, society-scoped data, and spatial matching.

The current NestJS docs recommend the Node HTTP adapter starting in Nest 12.3;
the API opts into `@nestjs/platform-node` instead of silently relying on the
Express default. MCP v2 is published as the split `@modelcontextprotocol/server`
and `@modelcontextprotocol/client` packages.

The initial delivery prioritizes verified identity, society isolation, listings,
requests, and reservation correctness. Live voice, advanced admin, and
self-improvement remain out of scope until the core is testable.
