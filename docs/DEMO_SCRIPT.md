# Demo

Once the database-backed workflows and demo seed are complete:

1. Start PostgreSQL/PostGIS and run the documented migrations.
2. Run `pnpm demo:seed`; fixtures must be visibly marked as demo-only.
3. Sign in as two separate seeded residents.
4. Search the society inventory for a scientific calculator.
5. Request it with explicit confirmation; accept it from the second account.
6. Attempt a conflicting reservation and verify the database rejects it.
7. Walk through pickup, return, and review.
8. Ask about badminton and verify the agent asks before publishing a request.

Do not present this script as working until each step passes against the real
database.
