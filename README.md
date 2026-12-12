# Event Ticket Booking

An assessment project for an event booking API and web application. The API workspace is in `api/` and the React workspace is in `web/`.

## Local setup

Use Node.js 24 and npm 11. From the repository root, run:

```sh
node --version
npm --version
npm ci
npm run typecheck
npm run build
npm run test:smoke
```

Start `npm run dev:api` and `npm run dev:web` in separate terminals. Open http://127.0.0.1:5173. The frontend dev server proxies `/api` to port 3000. The current scaffold starts without a database.

## Checks

- `npm run typecheck` checks both workspaces.
- `npm run build` builds both workspaces.
- `npm run test:smoke` runs the database-free setup checks.
- `npm test` verifies the PostgreSQL connection and runs the full suite. Missing or invalid test database configuration stops the run.

### Local PostgreSQL for integration tests

Start a local PostgreSQL server. This project has been tested with PostgreSQL 17. Connect as a local PostgreSQL administrator:

```sh
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres
```

If PowerShell cannot find `psql`, use SQL Shell (psql) from the PostgreSQL installation or call `psql.exe` from its `bin` directory. Change the port if your local server uses a different one.

For a fresh local setup, run these commands in psql. Set different passwords when prompted. The development database is reserved for the application once persistence is added.

```sql
CREATE ROLE event_tickets_dev LOGIN;
\password event_tickets_dev
CREATE DATABASE event_tickets_dev OWNER event_tickets_dev;
REVOKE CONNECT ON DATABASE event_tickets_dev FROM PUBLIC;
GRANT CONNECT ON DATABASE event_tickets_dev TO event_tickets_dev;

CREATE ROLE event_tickets_test LOGIN;
\password event_tickets_test
CREATE DATABASE event_tickets_test OWNER event_tickets_test;
REVOKE CONNECT ON DATABASE event_tickets_test FROM PUBLIC;
GRANT CONNECT ON DATABASE event_tickets_test TO event_tickets_test;
```

Copy `.env.example` to `.env.test.local` in the repository root. Replace `replace-me` with the test role's password, using URL encoding for any characters that have special meaning in a connection URL. Then run `npm test` from the repository root.

The integration suite checks the local database name and role before running tests. No migrations or seed are needed for the current connection check. Use `npm run test:smoke` when you only want the database-free checks.

## My AI Usage

I used OpenAI Codex to discuss requirements, compare the proposed stack and transaction strategies, and scaffold the project and test configuration. The discussion helped me review the business rules and technical choices before the scaffold was written. Original assessment conversations belong in `prompts/`.
