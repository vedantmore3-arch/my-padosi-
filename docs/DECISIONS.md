# Decisions

- **Nest adapter:** Use `NodeAdapter`. Official Nest documentation recommends
  it from v12.3 and reports higher throughput in its simple benchmark than
  Express or Fastify. The app does not depend on Express-only middleware.
- **MCP SDK:** Use official TypeScript SDK v2 split packages. The official SDK
  docs identify v2 as the stable line; the npm package `@modelcontextprotocol/sdk`
  is the maintained v1 line.
- **Voice fallback:** No provider credentials are configured, so development
  must use clearly labelled browser speech/text fallback and must not claim
  production STT, TTS, or LLM behavior.
- **Data safety:** The legacy SQL script is destructive and is not run by the
  new migration workflow.
