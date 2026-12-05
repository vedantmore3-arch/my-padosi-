# Known limitations

- This branch is an MVP build in progress; the legacy Java console remains
  available in the existing Git history.
- Local Docker/PostgreSQL are absent, so migrations, geospatial queries, and
  reservation concurrency cannot yet be run here.
- No LiveKit, STT, TTS, or LLM credentials are configured. Browser speech is a
  fallback only, not a voice-AI integration.
- The MCP server currently exposes a small, read-only inventory search and
  listing-draft toolset; it is not yet attached to a LiveKit session or exposed
  over authenticated remote HTTP transport.
- Production-grade email verification/password reset, moderation, payments,
  messaging, analytics, and deployment are not implemented yet.
