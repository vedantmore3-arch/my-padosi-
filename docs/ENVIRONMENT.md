# Environment

Observed locally on 2026-12-05:

| Capability | Result |
| --- | --- |
| Node.js | 26.14.0 |
| npm | 11.21.3 |
| pnpm | 10.34.9 (installed for this workspace) |
| Git | 2.56.1.windows.1 |
| Docker / Compose | Not installed |
| PostgreSQL / `psql` | Not detected |
| PostGIS | Not detected; supplied by the Compose image |
| Ports 3000, 3001, 4000, 5432, 5433, 8000 | No listeners detected during preflight |
| LiveKit, LLM, STT, TTS credentials | Not configured |

This machine cannot run database-backed integration tests until Docker or a
PostgreSQL/PostGIS server is available. The application must report database
unavailability instead of treating local demo fixtures as live data.

Copy `.env.example` to `.env` for development. It contains placeholders and
local-only Compose credentials, not production secrets.
